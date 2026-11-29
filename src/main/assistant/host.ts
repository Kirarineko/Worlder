import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { OpenCode as OpenCodeNamespace } from '@opencode/sdk';
import type { OpenCodeEvent } from '@opencode/sdk';
import type {
  AssistantEvent,
  AssistantMessage,
  AssistantModelInfo,
  AssistantModelRef,
  AssistantPermissionRequest,
  AssistantSessionSummary,
  AssistantToolPart
} from '../../shared/assistant';
import type {
  HostInitPayload,
  HostMessage,
  HostRequest,
  HostResponse
} from './protocol';

type OpenCodeHost = OpenCodeNamespace.Interface;
type SdkSession = Awaited<
  ReturnType<OpenCodeHost['sessions']['list']>
>['data'][number];
type SdkMessage = Awaited<
  ReturnType<OpenCodeHost['sessions']['context']>
>[number];
type SdkPermission = Awaited<
  ReturnType<OpenCodeHost['permission']['list']>
>[number];
type SdkModel = Awaited<ReturnType<OpenCodeHost['model']['list']>>['data'][number];

interface UtilityParentPort {
  postMessage(message: HostMessage): void;
  on(event: 'message', listener: (event: { data: unknown }) => void): void;
}

const parentPort = (process as unknown as { parentPort?: UtilityParentPort }).parentPort;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function sanitizeEnvironment(): void {
  const keepOpenCode = new Set([
    'OPENCODE_NODE_PTY_PATH',
    'OPENCODE_PARCEL_WATCHER_PATH',
    'OPENCODE_PTY_BIN',
    'OPENCODE_PHOTON_WASM_PATH',
    'OPENCODE_LIBC'
  ]);
  for (const key of Object.keys(process.env)) {
    if (
      /(^|_)(API_KEY|TOKEN|SECRET|SECRET_KEY|ACCESS_KEY)$/i.test(key) ||
      (/^OPENCODE_/.test(key) && !keepOpenCode.has(key)) ||
      key === 'OPENCODE'
    ) {
      delete process.env[key];
    }
  }
}

function configureDirectories(): void {
  const home = process.env.WORLDER_ASSISTANT_HOME;
  if (!home) {
    return;
  }
  process.env.XDG_CONFIG_HOME = join(home, 'config');
  process.env.XDG_DATA_HOME = join(home, 'data');
  process.env.XDG_CACHE_HOME = join(home, 'cache');
  process.env.XDG_STATE_HOME = join(home, 'state');
  process.env.OPENCODE_CONFIG_DIR = join(home, 'config', 'opencode');
  process.env.OPENCODE_TEST_HOME = home;
  process.env.OPENCODE_DISABLE_FREE_MODELS = '1';
  for (const directory of [
    join(home, 'config', 'opencode'),
    join(home, 'data', 'opencode'),
    join(home, 'cache', 'opencode'),
    join(home, 'state', 'opencode')
  ]) {
    mkdirSync(directory, { recursive: true });
  }
}

sanitizeEnvironment();
configureDirectories();

let openCode: OpenCodeHost | null = null;
let worldRoot = '';
let allowedModelKeys = new Set<string>();
let rootSessionIDs = new Set<string>();
let eventController: AbortController | null = null;
const snapshotTimers = new Map<string, NodeJS.Timeout>();
let sessionsTimer: NodeJS.Timeout | null = null;

function sendEvent(event: AssistantEvent): void {
  parentPort?.postMessage({ kind: 'event', event });
}

function requireHost(): OpenCodeHost {
  if (!openCode) {
    throw new Error('助手运行时尚未启动');
  }
  return openCode;
}

function normalizePermission(permission: SdkPermission): AssistantPermissionRequest {
  return {
    id: permission.id,
    sessionID: permission.sessionID,
    action: permission.action,
    resources: [...permission.resources],
    message: permission.message ?? '',
    metadata:
      permission.metadata && typeof permission.metadata === 'object'
        ? { ...permission.metadata }
        : null
  };
}

function normalizeSession(session: SdkSession): AssistantSessionSummary {
  return {
    id: session.id,
    title: session.title?.trim() ?? '',
    createdAt: session.time.created,
    updatedAt: session.time.updated,
    model: session.model
      ? {
          providerID: session.model.providerID,
          modelID: session.model.id
        }
      : null,
    busy: (session.time.busy ?? 0) > (session.time.idle ?? 0)
  };
}

function contentToText(content: unknown): string {
  if (!Array.isArray(content)) {
    return '';
  }
  return content
    .map((part) => {
      if (!part || typeof part !== 'object') {
        return '';
      }
      const item = part as Record<string, unknown>;
      if (item.type === 'text' && typeof item.text === 'string') {
        return item.text;
      }
      if (item.type === 'file') {
        const name = typeof item.name === 'string' ? item.name : '';
        const uri = typeof item.uri === 'string' ? item.uri : '';
        const mime = typeof item.mime === 'string' ? item.mime : '';
        return `[${name || uri}]${mime ? ` (${mime})` : ''}`;
      }
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

function normalizeTool(part: Record<string, unknown>): AssistantToolPart {
  const state =
    part.state && typeof part.state === 'object'
      ? (part.state as Record<string, unknown>)
      : {};
  const status = state.status;
  const time =
    part.time && typeof part.time === 'object'
      ? (part.time as Record<string, unknown>)
      : {};
  const input = status === 'streaming' ? null : state.input ?? null;
  const inputText =
    status === 'streaming' && typeof state.input === 'string' ? state.input : '';
  const error =
    status === 'error' && state.error && typeof state.error === 'object'
      ? String((state.error as Record<string, unknown>).message ?? '')
      : '';
  return {
    id: String(part.id ?? ''),
    name: String(part.name ?? 'tool'),
    status:
      status === 'running' || status === 'completed' || status === 'error'
        ? status
        : 'streaming',
    input,
    inputText,
    output: status === 'completed' ? contentToText(state.content) : '',
    error,
    startedAt: typeof time.created === 'number' ? time.created : null,
    completedAt: typeof time.completed === 'number' ? time.completed : null
  };
}

function normalizeMessage(message: SdkMessage): AssistantMessage | null {
  if (message.type === 'user') {
    return {
      id: message.id,
      role: 'user',
      text: message.text,
      reasoning: '',
      tools: [],
      createdAt: message.time.created,
      completedAt: null,
      model: null,
      finish: null,
      error: null
    };
  }
  if (message.type !== 'assistant') {
    return null;
  }
  let text = '';
  let reasoning = '';
  const tools: AssistantToolPart[] = [];
  for (const part of message.content) {
    if (part.type === 'text') {
      text += part.text;
    } else if (part.type === 'reasoning') {
      reasoning += part.text;
    } else if (part.type === 'tool') {
      tools.push(normalizeTool(part as unknown as Record<string, unknown>));
    }
  }
  return {
    id: message.id,
    role: 'assistant',
    text,
    reasoning,
    tools,
    createdAt: message.time.created,
    completedAt: message.time.completed ?? null,
    model: message.model
      ? { providerID: message.model.providerID, modelID: message.model.id }
      : null,
    finish: message.finish ?? null,
    error: message.error?.message ?? null
  };
}

function normalizeMessages(messages: SdkMessage[]): AssistantMessage[] {
  const result: AssistantMessage[] = [];
  for (const message of messages) {
    const normalized = normalizeMessage(message);
    if (normalized) {
      result.push(normalized);
    }
  }
  const idle = messages.findLast((message) => message.type === 'idle');
  if (
    idle?.type === 'idle' &&
    idle.error &&
    !result.some((message) => message.error === idle.error?.message)
  ) {
    result.push({
      id: `idle:${idle.id}`,
      role: 'system',
      text: idle.error.message,
      reasoning: '',
      tools: [],
      createdAt: idle.time.created,
      completedAt: null,
      model: null,
      finish: null,
      error: idle.error.message
    });
  }
  return result;
}

function modelInfo(
  model: SdkModel,
  providerNames: Map<string, string>
): AssistantModelInfo {
  return {
    providerID: model.providerID,
    modelID: model.modelID,
    providerName: providerNames.get(model.providerID) ?? model.providerID,
    name: model.name || model.modelID,
    contextLimit: model.limit?.context ?? null,
    outputLimit: model.limit?.output ?? null
  };
}

async function refreshModels(
  requested: AssistantModelRef | null
): Promise<AssistantModelRef | null> {
  const host = requireHost();
  const [providerResult, modelResult] = await Promise.all([
    host.provider.list({ location: { directory: worldRoot } }),
    host.model.list({ location: { directory: worldRoot } })
  ]);
  const providerNames = new Map(
    providerResult.data.map((provider) => [provider.id, provider.name])
  );
  const seen = new Set<string>();
  const models: AssistantModelInfo[] = [];
  for (const model of modelResult.data) {
    const key = `${model.providerID}/${model.modelID}`;
    if (!allowedModelKeys.has(key) || !model.enabled) {
      continue;
    }
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    models.push(modelInfo(model, providerNames));
    if (models.length >= 500) {
      break;
    }
  }
  models.sort(
    (left, right) =>
      left.providerName.localeCompare(right.providerName) || left.name.localeCompare(right.name)
  );
  const selected =
    requested &&
    models.some(
      (model) =>
        model.providerID === requested.providerID && model.modelID === requested.modelID
    )
      ? requested
      : models[0]
        ? { providerID: models[0].providerID, modelID: models[0].modelID }
        : null;
  sendEvent({ type: 'models', models, defaultModel: selected });
  return selected;
}

async function refreshSessions(): Promise<AssistantSessionSummary[]> {
  const host = requireHost();
  const result = await host.sessions.list({
    directory: worldRoot,
    parentID: null,
    archived: false,
    order: 'desc',
    limit: 100
  });
  const now = Date.now();
  const removed = new Set<string>();
  for (const session of result.data) {
    if (
      session.title?.trim() ||
      (session.time.busy ?? 0) > (session.time.idle ?? 0) ||
      now - session.time.updated < 5000
    ) {
      continue;
    }
    try {
      const context = await host.sessions.context({ sessionID: session.id });
      if (
        !context.some(
          (message) => message.type === 'user' || message.type === 'assistant'
        )
      ) {
        await host.sessions.remove({ sessionID: session.id });
        removed.add(session.id);
      }
    } catch {
      // Leave the session in place if it cannot be inspected.
    }
  }
  const sessions = result.data
    .filter((session) => !removed.has(session.id))
    .map(normalizeSession);
  rootSessionIDs = new Set(sessions.map((session) => session.id));
  sendEvent({ type: 'sessions', sessions });
  return sessions;
}

function scheduleSessionsRefresh(): void {
  if (sessionsTimer) {
    clearTimeout(sessionsTimer);
  }
  sessionsTimer = setTimeout(() => {
    sessionsTimer = null;
    void refreshSessions().catch(() => undefined);
  }, 200);
}

async function sendSnapshot(sessionID: string): Promise<void> {
  const host = requireHost();
  try {
    const [info, context, permissions] = await Promise.all([
      host.sessions.get({ sessionID }),
      host.sessions.context({ sessionID }),
      host.permission.list({ sessionID }).catch(() => [])
    ]);
    const session = normalizeSession(info);
    sendEvent({
      type: 'session',
      sessionID,
      session,
      messages: normalizeMessages(context)
    });
    for (const permission of permissions) {
      sendEvent({ type: 'permission', request: normalizePermission(permission) });
    }
  } catch (error) {
    sendEvent({ type: 'error', sessionID, message: messageOf(error) });
  }
}

function scheduleSnapshot(sessionID: string, delay = 120): void {
  const current = snapshotTimers.get(sessionID);
  if (current) {
    clearTimeout(current);
  }
  snapshotTimers.set(
    sessionID,
    setTimeout(() => {
      snapshotTimers.delete(sessionID);
      void sendSnapshot(sessionID);
    }, delay)
  );
}

function handleSessionEvent(event: OpenCodeEvent): void {
  const data = event.data as Record<string, unknown>;
  const sessionID = typeof data.sessionID === 'string' ? data.sessionID : '';
  if (!sessionID || !rootSessionIDs.has(sessionID)) {
    return;
  }
  switch (event.type) {
    case 'session.text.delta': {
      if (typeof data.assistantMessageID !== 'string' || typeof data.delta !== 'string') {
        return;
      }
      sendEvent({
        type: 'delta',
        sessionID,
        messageID: data.assistantMessageID,
        kind: 'text',
        delta: data.delta,
        createdAt: event.created
      });
      return;
    }
    case 'session.reasoning.delta': {
      if (typeof data.assistantMessageID !== 'string' || typeof data.delta !== 'string') {
        return;
      }
      sendEvent({
        type: 'delta',
        sessionID,
        messageID: data.assistantMessageID,
        kind: 'reasoning',
        delta: data.delta,
        createdAt: event.created
      });
      return;
    }
    case 'session.tool.input.started': {
      if (typeof data.assistantMessageID !== 'string' || typeof data.id !== 'string') {
        return;
      }
      sendEvent({
        type: 'tool',
        sessionID,
        messageID: data.assistantMessageID,
        tool: {
          id: data.id,
          name: typeof data.name === 'string' ? data.name : 'tool',
          status: 'streaming',
          input: null,
          inputText: '',
          output: '',
          error: '',
          startedAt: event.created,
          completedAt: null
        }
      });
      return;
    }
    case 'session.tool.input.ended': {
      if (typeof data.assistantMessageID !== 'string' || typeof data.id !== 'string') {
        return;
      }
      sendEvent({
        type: 'tool',
        sessionID,
        messageID: data.assistantMessageID,
        tool: {
          id: data.id,
          name: '',
          status: 'streaming',
          input: null,
          inputText: typeof data.text === 'string' ? data.text : '',
          output: '',
          error: '',
          startedAt: null,
          completedAt: null
        }
      });
      return;
    }
    case 'session.tool.called': {
      if (typeof data.assistantMessageID !== 'string' || typeof data.id !== 'string') {
        return;
      }
      sendEvent({
        type: 'tool',
        sessionID,
        messageID: data.assistantMessageID,
        tool: {
          id: data.id,
          name: '',
          status: 'running',
          input: data.input ?? null,
          inputText: '',
          output: '',
          error: '',
          startedAt: event.created,
          completedAt: null
        }
      });
      return;
    }
    case 'session.tool.success': {
      if (typeof data.assistantMessageID !== 'string' || typeof data.id !== 'string') {
        return;
      }
      sendEvent({
        type: 'tool',
        sessionID,
        messageID: data.assistantMessageID,
        tool: {
          id: data.id,
          name: '',
          status: 'completed',
          input: null,
          inputText: '',
          output: contentToText(data.content),
          error: '',
          startedAt: null,
          completedAt: event.created
        }
      });
      return;
    }
    case 'session.tool.failed': {
      if (typeof data.assistantMessageID !== 'string' || typeof data.id !== 'string') {
        return;
      }
      const error =
        data.error && typeof data.error === 'object'
          ? String((data.error as Record<string, unknown>).message ?? '')
          : '工具调用失败';
      sendEvent({
        type: 'tool',
        sessionID,
        messageID: data.assistantMessageID,
        tool: {
          id: data.id,
          name: '',
          status: 'error',
          input: null,
          inputText: '',
          output: contentToText(data.content),
          error,
          startedAt: null,
          completedAt: event.created
        }
      });
      return;
    }
    case 'session.execution.started': {
      sendEvent({ type: 'busy', sessionID, busy: true });
      return;
    }
    case 'session.execution.succeeded':
    case 'session.execution.interrupted': {
      sendEvent({ type: 'busy', sessionID, busy: false });
      scheduleSnapshot(sessionID, 40);
      scheduleSessionsRefresh();
      return;
    }
    case 'session.execution.failed': {
      const error =
        data.error && typeof data.error === 'object'
          ? String((data.error as Record<string, unknown>).message ?? '')
          : '';
      sendEvent({ type: 'busy', sessionID, busy: false, error });
      scheduleSnapshot(sessionID, 40);
      scheduleSessionsRefresh();
      return;
    }
    case 'session.idle': {
      const error =
        data.error && typeof data.error === 'object'
          ? String((data.error as Record<string, unknown>).message ?? '')
          : '';
      sendEvent({ type: 'busy', sessionID, busy: false, error });
      scheduleSnapshot(sessionID, 20);
      scheduleSessionsRefresh();
      return;
    }
    case 'session.inbox.delivered': {
      scheduleSnapshot(sessionID, 80);
      return;
    }
    case 'session.revert.staged':
    case 'session.revert.cleared':
    case 'session.revert.committed': {
      scheduleSnapshot(sessionID, 20);
      scheduleSessionsRefresh();
      return;
    }
    case 'session.renamed': {
      const title = typeof data.title === 'string' ? data.title : '';
      if (title) {
        sendEvent({ type: 'session-title', sessionID, title });
        scheduleSessionsRefresh();
      }
      return;
    }
    default:
      return;
  }
}

function handleEvent(event: OpenCodeEvent): void {
  if (event.type === 'permission.asked') {
    const data = event.data;
    sendEvent({
      type: 'permission',
      request: {
        id: data.id,
        sessionID: data.sessionID,
        action: data.action,
        resources: [...data.resources],
        message: data.message ?? '',
        metadata:
          data.metadata && typeof data.metadata === 'object' ? { ...data.metadata } : null
      }
    });
    return;
  }
  if (event.type === 'permission.replied') {
    sendEvent({
      type: 'permission-replied',
      sessionID: event.data.sessionID,
      requestID: event.data.requestID
    });
    return;
  }
  if (event.type === 'session.created') {
    if (!event.data.parentID) {
      rootSessionIDs.add(event.data.sessionID);
      scheduleSessionsRefresh();
    }
    return;
  }
  if (event.type === 'session.deleted') {
    rootSessionIDs.delete(event.data.sessionID);
    scheduleSessionsRefresh();
    return;
  }
  if (event.type.startsWith('session.')) {
    handleSessionEvent(event);
  }
}

function startEventLoop(): void {
  const host = requireHost();
  eventController = new AbortController();
  const controller = eventController;
  void (async () => {
    try {
      for await (const event of host.events.subscribe({
        signal: controller.signal
      })) {
        handleEvent(event);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        sendEvent({ type: 'error', message: messageOf(error) });
      }
    }
  })();
}

async function initialize(payload: HostInitPayload): Promise<AssistantModelRef | null> {
  const sdk = await import('@opencode/sdk');
  worldRoot = payload.worldRoot;
  allowedModelKeys = new Set(
    (payload.allowedModels ?? []).map(
      (model) => `${model.providerID}/${model.modelID}`
    )
  );
  openCode = await sdk.OpenCode.create({
    database: { path: payload.databasePath },
    config: {
      project: false,
      content: JSON.stringify(payload.config)
    },
    instructions: { claude: false },
    log: {
      level: 'warn',
      emit: (entry) => {
        if (entry.level === 'error') {
          sendEvent({ type: 'error', message: entry.message });
        }
      }
    }
  });
  startEventLoop();
  const defaultModel = await refreshModels(payload.defaultModel);
  await refreshSessions();
  sendEvent({
    type: 'status',
    status: {
      state: 'ready',
      error: null,
      worldRoot,
      sdkVersion: '2.3.2'
    }
  });
  return defaultModel;
}

async function ensureSessionTitle(sessionID: string, text: string): Promise<void> {
  const host = requireHost();
  const info = await host.sessions.get({ sessionID });
  if (info.title?.trim()) {
    return;
  }
  const title = text.split(/\r?\n/)[0]?.trim().slice(0, 60) ?? '';
  if (!title) {
    return;
  }
  await host.sessions.update({ sessionID, title });
  sendEvent({ type: 'session-title', sessionID, title });
}

async function handleRequest(request: HostRequest): Promise<unknown> {
  if (request.type === 'init') {
    return initialize(request.payload);
  }
  if (request.type === 'shutdown') {
    eventController?.abort();
    eventController = null;
    for (const timer of snapshotTimers.values()) {
      clearTimeout(timer);
    }
    snapshotTimers.clear();
    if (sessionsTimer) {
      clearTimeout(sessionsTimer);
      sessionsTimer = null;
    }
    const current = openCode;
    openCode = null;
    await current?.close().catch(() => undefined);
    return null;
  }
  const host = requireHost();
  switch (request.type) {
    case 'listSessions': {
      return refreshSessions();
    }
    case 'models': {
      await refreshModels(request.model);
      return null;
    }
    case 'createSession': {
      const info = await host.sessions.create({
        location: { directory: worldRoot },
        model: request.model
          ? { providerID: request.model.providerID, id: request.model.modelID }
          : undefined
      });
      rootSessionIDs.add(info.id);
      await refreshSessions();
      return normalizeSession(info);
    }
    case 'getSession': {
      const [info, context, permissions] = await Promise.all([
        host.sessions.get({ sessionID: request.sessionID }),
        host.sessions.context({ sessionID: request.sessionID }),
        host.permission.list({ sessionID: request.sessionID }).catch(() => [])
      ]);
      const session = normalizeSession(info);
      return {
        session,
        messages: normalizeMessages(context),
        permissions: permissions.map(normalizePermission),
        busy: (info.time.busy ?? 0) > (info.time.idle ?? 0)
      };
    }
    case 'deleteSession': {
      await host.sessions.remove({ sessionID: request.sessionID });
      rootSessionIDs.delete(request.sessionID);
      await refreshSessions();
      return null;
    }
    case 'prompt': {
      const text = request.text.trim();
      if (!text) {
        throw new Error('消息不能为空');
      }
      const inbox = await host.sessions.prompt({ sessionID: request.sessionID, text });
      sendEvent({
        type: 'user',
        sessionID: request.sessionID,
        message: {
          id: inbox.id,
          role: 'user',
          text: inbox.payload.text,
          reasoning: '',
          tools: [],
          createdAt: inbox.time.created,
          completedAt: null,
          model: null,
          finish: null,
          error: null
        }
      });
      sendEvent({ type: 'busy', sessionID: request.sessionID, busy: true });
      try {
        await ensureSessionTitle(request.sessionID, text);
      } catch {
        // Title generation is optional.
      }
      scheduleSnapshot(request.sessionID, 60);
      scheduleSessionsRefresh();
      return null;
    }
    case 'interrupt': {
      await host.sessions.interrupt({ sessionID: request.sessionID });
      return null;
    }
    case 'switchModel': {
      await host.sessions.switchModel({
        sessionID: request.sessionID,
        model: {
          providerID: request.model.providerID,
          id: request.model.modelID
        }
      });
      await refreshSessions();
      return null;
    }
    case 'revert': {
      await host.sessions.interrupt({ sessionID: request.sessionID }).catch(() => undefined);
      await host.sessions.revert.stage({
        sessionID: request.sessionID,
        messageID: request.messageID,
        files: false
      });
      await host.sessions.revert.commit({ sessionID: request.sessionID });
      sendEvent({ type: 'busy', sessionID: request.sessionID, busy: false });
      await sendSnapshot(request.sessionID);
      await refreshSessions();
      return null;
    }
    case 'replyPermission': {
      await host.permission.reply({
        sessionID: request.sessionID,
        requestID: request.requestID,
        decision: request.decision
      });
      return null;
    }
    default:
      throw new Error('未知的助手请求');
  }
}

function post(message: HostMessage): void {
  parentPort?.postMessage(message);
}

function reply(response: HostResponse): void {
  post(response);
}

async function dispatch(request: HostRequest): Promise<void> {
  try {
    const result = await handleRequest(request);
    reply({ kind: 'response', id: request.id, ok: true, result: result ?? null });
    if (request.type === 'shutdown') {
      setTimeout(() => process.exit(0), 0);
    }
  } catch (error) {
    reply({
      kind: 'response',
      id: request.id,
      ok: false,
      error: messageOf(error)
    });
  }
}

if (!parentPort) {
  throw new Error('助手进程缺少 parentPort');
}

parentPort.on('message', (message) => {
  const request = message.data as HostRequest;
  if (!request || typeof request !== 'object' || typeof request.id !== 'string') {
    return;
  }
  void dispatch(request);
});