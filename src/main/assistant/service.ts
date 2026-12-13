import { EventEmitter } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { app, utilityProcess } from 'electron';
import type {
  AssistantAccessMode,
  AssistantAgent,
  AssistantAttachment,
  AssistantEvent,
  AssistantModelFetchInput,
  AssistantModelRef,
  AssistantQuestionAnswer,
  AssistantRemoteModel,
  AssistantRuntimeStatus,
  AssistantSessionSnapshot,
  AssistantSessionSummary,
  AssistantSettingsUpdate,
  AssistantSettingsView,
  AssistantSkill
} from '../../shared/assistant';
import { AppError, errorMessage } from '../errors';
import type { SettingsService } from '../settings';
import type { Workspace } from '../workspace';
import { fetchAssistantRemoteModels } from './catalog';
import { buildOpenCodeRuntime } from './config';
import type {
  HostMessage,
  HostRequestInput
} from './protocol';

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

interface AssistantServiceEvents {
  event: [AssistantEvent];
}

function cleanEnvironment(base: NodeJS.ProcessEnv, home: string): NodeJS.ProcessEnv {
  const env = { ...base };
  const keepOpenCode = new Set([
    'OPENCODE_NODE_PTY_PATH',
    'OPENCODE_PARCEL_WATCHER_PATH',
    'OPENCODE_PTY_BIN',
    'OPENCODE_PHOTON_WASM_PATH',
    'OPENCODE_LIBC'
  ]);
  for (const key of Object.keys(env)) {
    if (
      /(^|_)(API_KEY|TOKEN|SECRET|SECRET_KEY|ACCESS_KEY)$/i.test(key) ||
      (/^OPENCODE_/.test(key) && !keepOpenCode.has(key)) ||
      key === 'OPENCODE'
    ) {
      delete env[key];
    }
  }
  env.WORLDER_ASSISTANT_HOME = home;
  return env;
}

function currentStatus(
  state: AssistantRuntimeStatus['state'],
  worldRoot: string | null,
  error: string | null = null
): AssistantRuntimeStatus {
  return { state, worldRoot, error, sdkVersion: '2.3.2' };
}

export class AssistantService extends EventEmitter<AssistantServiceEvents> {
  private child: Electron.UtilityProcess | null = null;
  private status: AssistantRuntimeStatus = currentStatus('idle', null);
  private hostRoot: string | null = null;
  private hostRun = 0;
  private requestSeq = 0;
  private pending = new Map<string, PendingRequest>();
  private startPromise: Promise<void> | null = null;
  private startRoot: string | null = null;
  private stopPromise: Promise<void> | null = null;

  constructor(
    private readonly workspace: Workspace,
    private readonly settings: SettingsService,
    private readonly hostPath: string
  ) {
    super();
  }

  settingsView(): AssistantSettingsView {
    return this.settings.assistantSettings();
  }

  async updateSettings(input: AssistantSettingsUpdate): Promise<AssistantSettingsView> {
    const view = this.settings.updateAssistantSettings(input);
    if (this.workspace.world.isOpen && (this.child || this.status.state === 'ready')) {
      await this.restart();
    }
    return view;
  }

  async setDefaultModel(model: AssistantModelRef | null): Promise<AssistantSettingsView> {
    return this.settings.setAssistantDefaultModel(model);
  }

  async setAccessMode(mode: AssistantAccessMode): Promise<AssistantSettingsView> {
    const view = this.settings.setAssistantAccessMode(mode);
    if (this.child && this.status.state === 'ready') {
      await this.sendToHost('setAccessMode', { mode }).catch(() => undefined);
    }
    return view;
  }

  async getStatus(): Promise<AssistantRuntimeStatus> {
    const root = this.worldRoot();
    if (!root) {
      await this.stopHost('idle');
      return this.status;
    }
    if (!this.child || this.hostRoot !== root || this.status.state !== 'ready') {
      await this.ensureHost().catch(() => undefined);
    }
    return this.status;
  }

  async listSessions(): Promise<AssistantSessionSummary[]> {
    return this.request<AssistantSessionSummary[]>('listSessions');
  }

  async refreshModels(): Promise<void> {
    await this.request('models', {
      model: this.settings.assistantRuntimeSettings().defaultModel
    });
  }

  async listAgents(): Promise<AssistantAgent[]> {
    return this.request<AssistantAgent[]>('agents');
  }

  async listSkills(): Promise<AssistantSkill[]> {
    return this.request<AssistantSkill[]>('skills');
  }

  async fetchRemoteModels(
    input: AssistantModelFetchInput
  ): Promise<AssistantRemoteModel[]> {
    const providerId = input.providerId?.trim();
    const stored = providerId
      ? this.settings
          .assistantRuntimeSettings()
          .providers.find((provider) => provider.id === providerId)
      : undefined;
    const providedKey = input.apiKey?.trim() ?? '';
    if (!providedKey && stored && input.baseUrl.trim()) {
      let sameOrigin = false;
      try {
        sameOrigin =
          new URL(stored.baseUrl).origin === new URL(input.baseUrl).origin;
      } catch {
        sameOrigin = false;
      }
      if (!sameOrigin) {
        throw new AppError(
          'INVALID_ARGUMENT',
          'Base URL 已修改, 请重新输入 API Key 后再获取模型列表'
        );
      }
    }
    const apiKey = providedKey || stored?.resolvedApiKey || '';
    return fetchAssistantRemoteModels({
      protocol: input.protocol,
      baseUrl: input.baseUrl,
      apiKey
    });
  }

  async createSession(
    model: AssistantModelRef | null,
    agent: string | null = null
  ): Promise<AssistantSessionSummary> {
    return this.request<AssistantSessionSummary>('createSession', { model, agent });
  }

  async getSession(sessionID: string): Promise<AssistantSessionSnapshot> {
    return this.request<AssistantSessionSnapshot>('getSession', { sessionID });
  }

  async deleteSession(sessionID: string): Promise<void> {
    await this.request('deleteSession', { sessionID });
  }

  async renameSession(
    sessionID: string,
    title: string
  ): Promise<AssistantSessionSummary> {
    return this.request<AssistantSessionSummary>('renameSession', {
      sessionID,
      title
    });
  }

  async forkSession(sessionID: string): Promise<AssistantSessionSummary> {
    return this.request<AssistantSessionSummary>('forkSession', { sessionID });
  }

  async setSessionPinned(sessionID: string, pinned: boolean): Promise<void> {
    await this.request('pinSession', { sessionID, pinned });
  }

  async switchAgent(sessionID: string, agent: string): Promise<void> {
    await this.request('switchAgent', { sessionID, agent });
  }

  async prompt(
    sessionID: string,
    text: string,
    files: AssistantAttachment[] = [],
    skills: string[] = []
  ): Promise<void> {
    await this.request('prompt', { sessionID, text, files, skills });
  }

  async interrupt(sessionID: string): Promise<void> {
    await this.request('interrupt', { sessionID });
  }

  async compactContext(sessionID: string): Promise<void> {
    await this.request('compact', { sessionID });
  }

  async switchModel(sessionID: string, model: AssistantModelRef): Promise<void> {
    await this.request('switchModel', { sessionID, model });
  }

  async revert(sessionID: string, messageID: string): Promise<void> {
    await this.request('revert', { sessionID, messageID });
  }

  async replyPermission(
    sessionID: string,
    requestID: string,
    decision: 'once' | 'always' | 'reject'
  ): Promise<void> {
    await this.request('replyPermission', { sessionID, requestID, decision });
  }

  async replyQuestion(
    sessionID: string,
    questionID: string,
    answer: AssistantQuestionAnswer
  ): Promise<void> {
    await this.request('replyQuestion', { sessionID, questionID, answer });
  }

  async cancelQuestion(sessionID: string, questionID: string): Promise<void> {
    await this.request('cancelQuestion', { sessionID, questionID });
  }

  async restart(): Promise<AssistantRuntimeStatus> {
    await this.stopHost('stopped');
    const root = this.worldRoot();
    if (root) {
      try {
        await this.ensureHost();
      } catch (error) {
        this.setStatus(currentStatus('error', root, errorMessage(error)));
      }
    }
    return this.status;
  }

  async stop(): Promise<void> {
    await this.stopHost('idle');
  }

  dispose(): void {
    this.hostRun += 1;
    this.startPromise = null;
    this.startRoot = null;
    const child = this.child;
    this.child = null;
    this.hostRoot = null;
    this.rejectPending(new Error('助手运行时已停止'));
    if (child) {
      try {
        child.postMessage({
          id: this.nextRequestID(),
          type: 'shutdown'
        });
      } catch {
        // The process may already be gone.
      }
      child.kill();
    }
    this.setStatus(currentStatus('idle', null));
  }

  private worldRoot(): string | null {
    return this.workspace.world.isOpen ? this.workspace.world.root : null;
  }

  private setStatus(status: AssistantRuntimeStatus): void {
    this.status = status;
    this.emit('event', { type: 'status', status });
  }

  private nextRequestID(): string {
    this.requestSeq += 1;
    return `req_${this.requestSeq}`;
  }

  private rejectPending(error: Error): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }

  private async ensureHost(): Promise<void> {
    const root = this.worldRoot();
    if (!root) {
      throw new AppError('NO_WORLD', '尚未打开世界');
    }
    if (this.startPromise && this.startRoot === root) {
      return this.startPromise;
    }
    if (this.child && this.hostRoot === root && this.status.state === 'ready') {
      return;
    }
    const stopped = this.stopHost('stopped');
    const run = this.hostRun;
    this.startRoot = root;
    this.startPromise = stopped
      .then(() => this.startHost(root, run))
      .catch((error) => {
        if (this.hostRun === run) {
          this.setStatus(currentStatus('error', root, errorMessage(error)));
        }
        throw error;
      })
      .finally(() => {
        if (this.hostRun === run) {
          this.startPromise = null;
          this.startRoot = null;
        }
      });
    return this.startPromise;
  }

  private assertHostRun(root: string, run: number): void {
    if (this.hostRun !== run || this.worldRoot() !== root) {
      throw new AppError('ASSISTANT_STOPPED', '助手启动已取消');
    }
  }

  private async startHost(root: string, run: number): Promise<void> {
    this.assertHostRun(root, run);
    const base = join(app.getPath('userData'), 'assistant');
    const home = join(base, 'opencode');
    const databasePath = join(base, 'sessions.db');
    await mkdir(dirname(databasePath), { recursive: true });
    this.assertHostRun(root, run);
    const runtime = buildOpenCodeRuntime(this.settings.assistantRuntimeSettings());
    this.setStatus(currentStatus('starting', root));
    const child = utilityProcess.fork(this.hostPath, [], {
      env: cleanEnvironment(process.env, home),
      serviceName: 'Worlder Assistant',
      stdio: 'pipe'
    });
    this.child = child;
    this.hostRoot = root;
    child.stdout?.on('data', (chunk) => {
      const text = String(chunk).trim();
      if (text) {
        console.log(`[assistant] ${text}`);
      }
    });
    child.stderr?.on('data', (chunk) => {
      const text = String(chunk).trim();
      if (text) {
        console.error(`[assistant] ${text}`);
      }
    });
    child.on('message', (message) => {
      if (this.child === child && this.hostRun === run) {
        this.handleMessage(message as HostMessage);
      }
    });
    child.on('exit', (code) => {
      if (this.child !== child || this.hostRun !== run) {
        return;
      }
      this.child = null;
      this.hostRoot = null;
      this.rejectPending(new Error(`助手运行时已退出 (${code ?? 'unknown'})`));
      this.setStatus(currentStatus('error', root, `助手运行时已退出 (${code ?? 'unknown'})`));
    });
    try {
      await this.sendToHost('init', {
        payload: {
          worldRoot: root,
          databasePath,
          config: runtime.config,
          defaultModel: this.settings.assistantRuntimeSettings().defaultModel,
          providerIDs: runtime.providerIDs,
          allowedModels: runtime.allowedModels,
          accessMode: this.settings.assistantRuntimeSettings().accessMode
        }
      });
      this.assertHostRun(root, run);
    } catch (error) {
      if (this.child === child) {
        this.child = null;
        this.hostRoot = null;
        child.kill();
      }
      throw error;
    }
  }

  private stopHost(state: 'idle' | 'stopped'): Promise<void> {
    this.hostRun += 1;
    this.startPromise = null;
    this.startRoot = null;
    const child = this.child;
    const root = this.worldRoot();
    this.child = null;
    this.hostRoot = null;
    this.rejectPending(new Error('助手运行时已停止'));
    if (child) {
      const id = this.nextRequestID();
      const exited = new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          child.kill();
          resolve();
        }, 600);
        child.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
      });
      try {
        child.postMessage({ id, type: 'shutdown' });
      } catch {
        child.kill();
      }
      this.stopPromise = exited.finally(() => {
        this.stopPromise = null;
      });
    }
    this.setStatus(currentStatus(state, root));
    return this.stopPromise ?? Promise.resolve();
  }

  private async request<T = void>(
    type: Exclude<HostRequestInput['type'], 'init' | 'shutdown'>,
    payload: Record<string, unknown> = {}
  ): Promise<T> {
    await this.ensureHost();
    const result = await this.sendToHost(type, payload);
    return result as T;
  }

  private sendToHost<T = void>(
    type: HostRequestInput['type'],
    payload: Record<string, unknown>
  ): Promise<T> {
    const child = this.child;
    if (!child) {
      return Promise.reject(new AppError('ASSISTANT_STOPPED', '助手运行时尚未启动'));
    }
    const id = this.nextRequestID();
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new AppError('ASSISTANT_TIMEOUT', '助手请求超时'));
      }, type === 'init' ? 90_000 : 60_000);
      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
        timer
      });
      try {
        child.postMessage({ id, type, ...payload });
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private handleMessage(message: HostMessage): void {
    if (!message || typeof message !== 'object') {
      return;
    }
    if (message.kind === 'response') {
      const pending = this.pending.get(message.id);
      if (!pending) {
        return;
      }
      clearTimeout(pending.timer);
      this.pending.delete(message.id);
      if (message.ok) {
        pending.resolve(message.result);
      } else {
        pending.reject(new AppError('ASSISTANT_ERROR', message.error));
      }
      return;
    }
    if (message.kind === 'event') {
      if (message.event.type === 'status') {
        this.status = message.event.status;
      }
      this.emit('event', message.event);
    }
  }
}
