import { mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OpenCode as OpenCodeNamespace } from '@opencode/sdk';
import type { OpenCodeEvent } from '@opencode/sdk';
import type {
  AssistantAccessMode,
  AssistantAgent,
  AssistantAttachment,
  AssistantEvent,
  AssistantMessage,
  AssistantModelInfo,
  AssistantModelRef,
  AssistantPermissionRequest,
  AssistantQuestion,
  AssistantQuestionField,
  AssistantQuestionOption,
  AssistantSessionSummary,
  AssistantSkill,
  AssistantToolPart
} from '../../shared/assistant';
import { discoverAgentsFiles } from './instructions';
import { shouldSurfaceHostLogError } from './log-filter';
import { collectMessageHistory } from './message-history';
import { createPermissionPlugin } from './permission-plugin';
import { accessModeRules, permissionDecisionNotice } from './permissions';
import { createWorlderPromptPlugin, withWorlderAgentConfig } from './prompt-plugin';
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
type SdkForm = Awaited<ReturnType<OpenCodeHost['sessions']['form']['list']>>[number];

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
let accessMode: AssistantAccessMode = 'standard';
let eventController: AbortController | null = null;
const sessionModes = new Map<string, AssistantAccessMode>();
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

async function applyAccessMode(sessionID: string): Promise<void> {
  if (sessionModes.get(sessionID) === accessMode) {
    return;
  }
  const host = requireHost();
  await host.sessions.update({
    sessionID,
    permissions: accessModeRules(accessMode)
  });
  sessionModes.set(sessionID, accessMode);
}

type PermissionSource = Pick<
  SdkPermission,
  'id' | 'sessionID' | 'action' | 'resources' | 'save' | 'message' | 'metadata'
>;

function normalizePermission(permission: PermissionSource): AssistantPermissionRequest {
  return {
    id: permission.id,
    sessionID: permission.sessionID,
    action: permission.action,
    resources: [...permission.resources],
    scope: permission.save ? [...permission.save] : [],
    message: permission.message ?? '',
    metadata:
      permission.metadata && typeof permission.metadata === 'object'
        ? { ...permission.metadata }
        : null
  };
}

function normalizeQuestionOption(value: unknown): AssistantQuestionOption | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const option = value as Record<string, unknown>;
  const optionValue = typeof option.value === 'string' ? option.value : '';
  const label = typeof option.label === 'string' ? option.label : optionValue;
  if (!optionValue) {
    return null;
  }
  return {
    value: optionValue,
    label,
    description: typeof option.description === 'string' ? option.description : ''
  };
}

function normalizeQuestionField(value: unknown): AssistantQuestionField | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const field = value as Record<string, unknown>;
  const key = typeof field.key === 'string' ? field.key.trim() : '';
  if (!key || field.hidden === true) {
    return null;
  }
  const options = Array.isArray(field.options)
    ? field.options
        .map(normalizeQuestionOption)
        .filter((option): option is AssistantQuestionOption => Boolean(option))
    : [];
  return {
    key,
    title: typeof field.title === 'string' ? field.title : '',
    description: typeof field.description === 'string' ? field.description : '',
    options,
    multiple: field.type === 'multiselect',
    custom: field.custom === true
  };
}

function normalizeQuestion(form: SdkForm | unknown): AssistantQuestion | null {
  if (!form || typeof form !== 'object' || Array.isArray(form)) {
    return null;
  }
  const record = form as Record<string, unknown>;
  const metadata =
    record.metadata && typeof record.metadata === 'object' && !Array.isArray(record.metadata)
      ? ({ ...(record.metadata as Record<string, unknown>) } as Record<string, unknown>)
      : null;
  if (metadata?.kind !== 'question') {
    return null;
  }
  const id = typeof record.id === 'string' ? record.id : '';
  const sessionID = typeof record.sessionID === 'string' ? record.sessionID : '';
  if (!id || !sessionID) {
    return null;
  }
  const fields = Array.isArray(record.fields)
    ? record.fields
        .map(normalizeQuestionField)
        .filter((field): field is AssistantQuestionField => Boolean(field))
    : [];
  if (fields.length === 0) {
    return null;
  }
  return {
    id,
    sessionID,
    title: typeof record.title === 'string' ? record.title : '',
    metadata,
    fields
  };
}

function normalizeSession(session: SdkSession): AssistantSessionSummary {
  const metadata =
    session.metadata && typeof session.metadata === 'object'
      ? (session.metadata as Record<string, unknown>)
      : null;
  return {
    id: session.id,
    title: session.title?.trim() ?? '',
    createdAt: session.time.created,
    updatedAt: session.time.updated,
    model: session.model
      ? {
          providerID: session.model.providerID,
          modelID: session.model.id,
          ...(session.model.variant ? { variant: session.model.variant } : {})
        }
      : null,
    agent: session.agent ?? null,
    pinned: metadata?.worlderPinned === true,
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

function base64ByteLength(value: string): number | null {
  if (!value) {
    return null;
  }
  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  return Math.floor((value.length * 3) / 4) - padding;
}

function userAttachmentsFromSdk(files: unknown): AssistantAttachment[] {
  if (!Array.isArray(files)) {
    return [];
  }
  const result: AssistantAttachment[] = [];
  for (const item of files) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const file = item as Record<string, unknown>;
    const source =
      file.source && typeof file.source === 'object'
        ? (file.source as Record<string, unknown>)
        : {};
    const uri =
      source.type === 'uri' && typeof source.uri === 'string' ? source.uri : '';
    let path = '';
    if (uri.startsWith('file:')) {
      try {
        path = fileURLToPath(uri);
      } catch {
        path = '';
      }
    }
    const name =
      typeof file.name === 'string' && file.name
        ? file.name
        : path
          ? basename(path)
          : uri;
    if (!name) {
      continue;
    }
    const mime = typeof file.mime === 'string' ? file.mime : '';
    const data = typeof file.data === 'string' ? file.data : '';
    const size = base64ByteLength(data);
    const preview =
      mime.startsWith('image/') && data && data.length <= 40_000_000
        ? `data:${mime};base64,${data}`
        : '';
    result.push({
      uri,
      name,
      ...(path ? { path } : {}),
      ...(mime ? { mime } : {}),
      ...(size !== null ? { size } : {}),
      ...(preview ? { preview } : {})
    });
    if (result.length >= 20) {
      break;
    }
  }
  return result;
}

function userAttachmentsFromRequest(
  files: AssistantAttachment[] | undefined
): AssistantAttachment[] {
  return (files ?? [])
    .filter((file) => file.uri || file.path)
    .slice(0, 20)
    .map((file) => ({
      uri: file.uri,
      name: file.name,
      ...(file.path ? { path: file.path } : {}),
      ...(file.mime ? { mime: file.mime } : {}),
      ...(typeof file.size === 'number' ? { size: file.size } : {}),
      ...(file.preview ? { preview: file.preview } : {})
    }));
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
    const attachments = userAttachmentsFromSdk(message.files);
    return {
      id: message.id,
      role: 'user',
      text: message.text,
      reasoning: '',
      tools: [],
      ...(attachments.length > 0 ? { attachments } : {}),
      createdAt: message.time.created,
      completedAt: null,
      model: null,
      finish: null,
      error: null
    };
  }
  if (message.type === 'compaction') {
    return {
      id: message.id,
      role: 'compaction',
      text:
        message.status === 'running'
          ? '正在压缩上下文...'
          : message.status === 'failed'
            ? '上下文压缩失败'
            : message.reason === 'auto'
              ? '上下文已在此处自动压缩'
              : '上下文已在此处压缩',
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
      ? {
          providerID: message.model.providerID,
          modelID: message.model.id,
          ...(message.model.variant ? { variant: message.model.variant } : {})
        }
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

function finiteTokenCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, value)
    : 0;
}

function contextTokensFromUsage(usage: unknown): number {
  if (!usage || typeof usage !== 'object') {
    return 0;
  }
  const record = usage as Record<string, unknown>;
  const cache =
    record.cache && typeof record.cache === 'object'
      ? (record.cache as Record<string, unknown>)
      : {};
  return Math.floor(
    finiteTokenCount(record.input) +
      finiteTokenCount(cache.read) +
      finiteTokenCount(cache.write)
  );
}

function lastContextUsage(
  messages: SdkMessage[],
  boundary?: string
): unknown {
  let end = messages.length;
  if (boundary) {
    const boundaryIndex = messages.findIndex((message) => message.id === boundary);
    if (boundaryIndex === -1) {
      return null;
    }
    end = boundaryIndex;
  }
  let compactionIndex = -1;
  for (let index = 0; index < end; index += 1) {
    const message = messages[index];
    if (message?.type === 'compaction' && message.status === 'completed') {
      compactionIndex = index;
    }
  }
  for (let index = end - 1; index > compactionIndex; index -= 1) {
    const message = messages[index];
    if (message?.type === 'assistant' && message.tokens) {
      return message.tokens;
    }
  }
  return null;
}

function contextTokensFromMessages(
  messages: SdkMessage[],
  boundary?: string
): number {
  return contextTokensFromUsage(lastContextUsage(messages, boundary));
}

async function loadSessionMessages(sessionID: string): Promise<SdkMessage[]> {
  const host = requireHost();
  return collectMessageHistory((input) =>
    host.message.list({
      sessionID,
      ...input
    })
  );
}

function applyRevertBoundary(
  messages: SdkMessage[],
  boundary?: string
): SdkMessage[] {
  if (!boundary) {
    return messages;
  }
  const index = messages.findIndex((message) => message.id === boundary);
  return index === -1 ? messages : messages.slice(0, index);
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
    outputLimit: model.limit?.output ?? null,
    variants: (model.variants ?? []).map((variant) => variant.id)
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
  const requestedModel = requested
    ? models.find(
        (model) =>
          model.providerID === requested.providerID &&
          model.modelID === requested.modelID
      )
    : undefined;
  const requestedVariant =
    requestedModel && requested?.variant && requestedModel.variants.includes(requested.variant)
      ? requested.variant
      : undefined;
  const selected = requestedModel
    ? {
        providerID: requestedModel.providerID,
        modelID: requestedModel.modelID,
        ...(requestedVariant ? { variant: requestedVariant } : {})
      }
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
    const [info, context, history, permissions, forms] = await Promise.all([
      host.sessions.get({ sessionID }),
      host.sessions.context({ sessionID }),
      loadSessionMessages(sessionID),
      host.permission.list({ sessionID }).catch(() => []),
      host.sessions.form.list({ sessionID }).catch(() => [])
    ]);
    const session = normalizeSession(info);
    sendEvent({
      type: 'session',
      sessionID,
      session,
      messages: normalizeMessages(
        applyRevertBoundary(history, info.revert?.messageID)
      ),
      questions: forms
        .map(normalizeQuestion)
        .filter((question): question is AssistantQuestion => Boolean(question)),
      contextTokens: contextTokensFromMessages(context, info.revert?.messageID)
    });
    for (const permission of permissions) {
      sendEvent({ type: 'permission', request: normalizePermission(permission) });
    }
  } catch (error) {
    sendEvent({ type: 'error', sessionID, message: messageOf(error) });
  }
}

function scheduleQuestionSync(sessionID: string): void {
  for (const delay of [150, 600]) {
    setTimeout(() => {
      const host = openCode;
      if (!host) {
        return;
      }
      void host.sessions.form
        .list({ sessionID })
        .then((forms) => {
          for (const form of forms) {
            const question = normalizeQuestion(form);
            if (question) {
              sendEvent({ type: 'question', question });
            }
          }
        })
        .catch(() => undefined);
    }, delay);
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
      if (
        data.name === 'question' ||
        (data.input &&
          typeof data.input === 'object' &&
          'questions' in data.input)
      ) {
        scheduleQuestionSync(sessionID);
      }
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
    case 'session.step.ended': {
      sendEvent({
        type: 'context',
        sessionID,
        tokens: contextTokensFromUsage(data.tokens)
      });
      return;
    }
    case 'session.compaction.started': {
      sendEvent({ type: 'compaction', sessionID, state: 'started' });
      return;
    }
    case 'session.compaction.ended': {
      sendEvent({ type: 'compaction', sessionID, state: 'ended' });
      scheduleSnapshot(sessionID, 20);
      return;
    }
    case 'session.compaction.failed': {
      const error =
        data.error && typeof data.error === 'object'
          ? String((data.error as Record<string, unknown>).message ?? '')
          : '';
      sendEvent({
        type: 'compaction',
        sessionID,
        state: 'failed',
        error: error || '上下文压缩失败'
      });
      scheduleSnapshot(sessionID, 20);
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
    case 'session.agent.selected': {
      scheduleSnapshot(sessionID, 20);
      scheduleSessionsRefresh();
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
      request: normalizePermission(data)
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
  if (event.type === 'form.created') {
    const question = normalizeQuestion(event.data.form);
    if (question && rootSessionIDs.has(question.sessionID)) {
      sendEvent({ type: 'question', question });
    }
    return;
  }
  if (event.type === 'form.replied' || event.type === 'form.cancelled') {
    sendEvent({
      type: 'question-resolved',
      sessionID: event.data.sessionID,
      questionID: event.data.id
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
  accessMode = payload.accessMode === 'full' ? 'full' : 'standard';
  sessionModes.clear();
  allowedModelKeys = new Set(
    (payload.allowedModels ?? []).map(
      (model) => `${model.providerID}/${model.modelID}`
    )
  );
  const agentsFiles = await discoverAgentsFiles(worldRoot);
  const permissionPlugin = createPermissionPlugin(() => accessMode);
  const agents = withWorlderAgentConfig(payload.config.agents);
  openCode = await sdk.OpenCode.create({
    database: { path: payload.databasePath },
    plugins: [permissionPlugin, createWorlderPromptPlugin()],
    config: {
      project: false,
      content: JSON.stringify({
        ...payload.config,
        agents,
        ...(agentsFiles.length > 0 ? { instructions: agentsFiles } : {})
      })
    },
    instructions: { claude: false },
    log: {
      level: 'warn',
      emit: (entry) => {
        if (entry.level !== 'error') {
          return;
        }
        if (!shouldSurfaceHostLogError(entry.message)) {
          console.warn(`[assistant] ${entry.message}`);
          return;
        }
        sendEvent({ type: 'error', message: entry.message });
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
    case 'setAccessMode': {
      accessMode = request.mode === 'full' ? 'full' : 'standard';
      return null;
    }
    case 'models': {
      await refreshModels(request.model);
      return null;
    }
    case 'agents': {
      const result = await host.agent.list({ location: { directory: worldRoot } });
      return result.data
        .filter(
          (agent) =>
            !agent.hidden && (agent.mode === 'primary' || agent.mode === 'all')
        )
        .map(
          (agent): AssistantAgent => ({
            id: agent.id,
            name: agent.name,
            description: agent.description ?? '',
            mode: agent.mode
          })
        );
    }
    case 'skills': {
      const result = await host.skill.list({ location: { directory: worldRoot } });
      return result.data.map(
        (skill): AssistantSkill => ({
          id: skill.id,
          name: skill.name,
          description: skill.description ?? ''
        })
      );
    }
    case 'createSession': {
      const info = await host.sessions.create({
        location: { directory: worldRoot },
        agent: request.agent ?? undefined,
        model: request.model
          ? {
              providerID: request.model.providerID,
              id: request.model.modelID,
              ...(request.model.variant ? { variant: request.model.variant } : {})
            }
          : undefined,
        permissions: accessModeRules(accessMode)
      });
      rootSessionIDs.add(info.id);
      sessionModes.set(info.id, accessMode);
      await refreshSessions();
      return normalizeSession(info);
    }
    case 'getSession': {
      const [info, context, history, permissions, forms] = await Promise.all([
        host.sessions.get({ sessionID: request.sessionID }),
        host.sessions.context({ sessionID: request.sessionID }),
        loadSessionMessages(request.sessionID),
        host.permission.list({ sessionID: request.sessionID }).catch(() => []),
        host.sessions.form.list({ sessionID: request.sessionID }).catch(() => [])
      ]);
      const session = normalizeSession(info);
      return {
        session,
        messages: normalizeMessages(
          applyRevertBoundary(history, info.revert?.messageID)
        ),
        permissions: permissions.map(normalizePermission),
        questions: forms
          .map(normalizeQuestion)
          .filter((question): question is AssistantQuestion => Boolean(question)),
        busy: (info.time.busy ?? 0) > (info.time.idle ?? 0),
        contextTokens: contextTokensFromMessages(context, info.revert?.messageID)
      };
    }
    case 'deleteSession': {
      await host.sessions.remove({ sessionID: request.sessionID });
      rootSessionIDs.delete(request.sessionID);
      sessionModes.delete(request.sessionID);
      await refreshSessions();
      return null;
    }
    case 'renameSession': {
      const title = request.title.trim().slice(0, 120);
      if (!title) {
        throw new Error('会话标题不能为空');
      }
      await host.sessions.update({ sessionID: request.sessionID, title });
      await refreshSessions();
      return normalizeSession(await host.sessions.get({ sessionID: request.sessionID }));
    }
    case 'forkSession': {
      const source = await host.sessions.get({ sessionID: request.sessionID });
      const forked = await host.sessions.fork({ sessionID: request.sessionID });
      if (source.title?.trim()) {
        await host.sessions.update({
          sessionID: forked.id,
          title: `${source.title.trim()} (分支)`
        });
      }
      rootSessionIDs.add(forked.id);
      sessionModes.delete(forked.id);
      await refreshSessions();
      return normalizeSession(await host.sessions.get({ sessionID: forked.id }));
    }
    case 'pinSession': {
      const info = await host.sessions.get({ sessionID: request.sessionID });
      const metadata =
        info.metadata && typeof info.metadata === 'object'
          ? { ...info.metadata }
          : {};
      await host.sessions.update({
        sessionID: request.sessionID,
        metadata: { ...metadata, worlderPinned: request.pinned }
      });
      await refreshSessions();
      return null;
    }
    case 'switchAgent': {
      await host.sessions.switchAgent({
        sessionID: request.sessionID,
        agent: request.agent
      });
      await refreshSessions();
      return null;
    }
    case 'prompt': {
      const text = request.text.trim();
      const files = (request.files ?? [])
        .filter((file) => file.uri.trim())
        .map((file) => ({ uri: file.uri, name: file.name }));
      const displayAttachments = userAttachmentsFromRequest(request.files);
      const skills = (request.skills ?? [])
        .filter((skill) => skill.trim())
        .map((id) => ({ id }));
      if (!text && files.length === 0 && skills.length === 0) {
        throw new Error('消息不能为空');
      }
      await applyAccessMode(request.sessionID);
      try {
        await ensureSessionTitle(
          request.sessionID,
          text || files[0]?.name || skills[0]?.id || ''
        );
      } catch {
        // Title generation is optional.
      }
      const inbox = await host.sessions.prompt({
        sessionID: request.sessionID,
        text,
        ...(files.length > 0 ? { files } : {}),
        ...(skills.length > 0 ? { skills } : {})
      });
      const displayText = [
        text,
        ...skills.map((skill) => `[Skill] ${skill.id}`)
      ]
        .filter(Boolean)
        .join('\n');
      sendEvent({
        type: 'user',
        sessionID: request.sessionID,
        message: {
          id: inbox.id,
          role: 'user',
          text: displayText,
          reasoning: '',
          tools: [],
          ...(displayAttachments.length > 0
            ? { attachments: displayAttachments }
            : {}),
          createdAt: inbox.time.created,
          completedAt: null,
          model: null,
          finish: null,
          error: null
        }
      });
      sendEvent({ type: 'busy', sessionID: request.sessionID, busy: true });
      scheduleSnapshot(request.sessionID, 60);
      scheduleSessionsRefresh();
      return null;
    }
    case 'interrupt': {
      await host.sessions.interrupt({ sessionID: request.sessionID });
      return null;
    }
    case 'compact': {
      await host.sessions.compact({ sessionID: request.sessionID });
      return null;
    }
    case 'switchModel': {
      await host.sessions.switchModel({
        sessionID: request.sessionID,
        model: {
          providerID: request.model.providerID,
          id: request.model.modelID,
          ...(request.model.variant ? { variant: request.model.variant } : {})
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
      const permission = await host.permission
        .get({ sessionID: request.sessionID, requestID: request.requestID })
        .catch(() => null);
      if (permission) {
        await host.sessions
          .synthetic({
            sessionID: permission.sessionID,
            text: permissionDecisionNotice(permission, request.decision),
            description: '权限决定',
            resume: false
          })
          .catch(() => undefined);
      }
      await host.permission.reply({
        sessionID: request.sessionID,
        requestID: request.requestID,
        decision: request.decision,
        ...(request.decision === 'reject'
          ? { message: '用户拒绝了本次权限请求' }
          : {})
      });
      return null;
    }
    case 'replyQuestion': {
      await host.sessions.form.reply({
        sessionID: request.sessionID,
        formID: request.questionID,
        answer: request.answer
      });
      return null;
    }
    case 'cancelQuestion': {
      await host.sessions.form.cancel({
        sessionID: request.sessionID,
        formID: request.questionID,
        message: '用户跳过了这个问题'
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