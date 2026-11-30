import { assistantToolKind } from './tool-view';

export type AssistantProviderKind =
  | 'deepseek'
  | 'moonshot'
  | 'alibaba'
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'openai-compatible'
  | 'ollama'
  | 'lmstudio'
  | 'manual';

export type AssistantProviderProtocol =
  | 'openai-chat'
  | 'openai-responses'
  | 'anthropic'
  | 'gemini';

export type AssistantKeyStorage = 'os' | 'plain';

export interface AssistantProtocolPreset {
  id: AssistantProviderProtocol;
  label: string;
  description: string;
}

export const ASSISTANT_PROVIDER_PROTOCOLS: AssistantProtocolPreset[] = [
  {
    id: 'openai-chat',
    label: 'OpenAI Chat',
    description: 'OpenAI Chat Completions 兼容协议'
  },
  {
    id: 'openai-responses',
    label: 'OpenAI Response',
    description: 'OpenAI Responses 协议'
  },
  {
    id: 'anthropic',
    label: 'Anthropic',
    description: 'Anthropic Messages 协议'
  },
  {
    id: 'gemini',
    label: 'Gemini',
    description: 'Google Gemini 协议'
  }
];

export interface AssistantProviderPreset {
  kind: AssistantProviderKind;
  label: string;
  description: string;
  baseUrl: string;
  needsKey: boolean;
}

export const ASSISTANT_PROVIDER_PRESETS: Record<
  AssistantProviderKind,
  AssistantProviderPreset
> = {
  deepseek: {
    kind: 'deepseek',
    label: 'DeepSeek',
    description: 'DeepSeek 官方接口',
    baseUrl: 'https://api.deepseek.com/v1',
    needsKey: true
  },
  moonshot: {
    kind: 'moonshot',
    label: 'Moonshot',
    description: 'Moonshot 官方接口',
    baseUrl: 'https://api.moonshot.cn/v1',
    needsKey: true
  },
  alibaba: {
    kind: 'alibaba',
    label: '阿里云百炼',
    description: '阿里云百炼接口',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    needsKey: true
  },
  openai: {
    kind: 'openai',
    label: 'OpenAI',
    description: 'OpenAI 官方接口',
    baseUrl: 'https://api.openai.com/v1',
    needsKey: true
  },
  anthropic: {
    kind: 'anthropic',
    label: 'Anthropic',
    description: 'Anthropic 官方接口',
    baseUrl: 'https://api.anthropic.com/v1',
    needsKey: true
  },
  google: {
    kind: 'google',
    label: 'Gemini',
    description: 'Google Gemini 接口',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    needsKey: true
  },
  'openai-compatible': {
    kind: 'openai-compatible',
    label: 'OpenAI 兼容',
    description: 'OpenAI Chat 兼容接口',
    baseUrl: '',
    needsKey: true
  },
  ollama: {
    kind: 'ollama',
    label: 'Ollama',
    description: '本地 Ollama 接口',
    baseUrl: 'http://127.0.0.1:11434/v1',
    needsKey: false
  },
  lmstudio: {
    kind: 'lmstudio',
    label: 'LM Studio',
    description: '本地 LM Studio 接口',
    baseUrl: 'http://127.0.0.1:1234/v1',
    needsKey: false
  },
  manual: {
    kind: 'manual',
    label: '手动设置',
    description: '手动填写 ID 和模型',
    baseUrl: '',
    needsKey: false
  }
};

const PROVIDER_KINDS = Object.keys(ASSISTANT_PROVIDER_PRESETS) as AssistantProviderKind[];

export function isAssistantProviderKind(value: unknown): value is AssistantProviderKind {
  return typeof value === 'string' && (PROVIDER_KINDS as string[]).includes(value);
}

export function isAssistantProviderProtocol(
  value: unknown
): value is AssistantProviderProtocol {
  return (
    typeof value === 'string' &&
    ASSISTANT_PROVIDER_PROTOCOLS.some((protocol) => protocol.id === value)
  );
}

export function defaultAssistantProtocol(
  kind: AssistantProviderKind
): AssistantProviderProtocol {
  if (kind === 'anthropic') {
    return 'anthropic';
  }
  if (kind === 'google') {
    return 'gemini';
  }
  return 'openai-chat';
}

export function normalizeAssistantProtocol(
  kind: AssistantProviderKind,
  protocol: unknown
): AssistantProviderProtocol {
  return isAssistantProviderProtocol(protocol)
    ? protocol
    : defaultAssistantProtocol(kind);
}

export function assistantProtocolLabel(protocol: AssistantProviderProtocol): string {
  return (
    ASSISTANT_PROVIDER_PROTOCOLS.find((item) => item.id === protocol)?.label ?? protocol
  );
}

export function assistantProviderPreset(kind: AssistantProviderKind): AssistantProviderPreset {
  return ASSISTANT_PROVIDER_PRESETS[kind];
}

export function assistantRuntimeProviderId(kind: AssistantProviderKind): string {
  if (kind === 'deepseek' || kind === 'openai' || kind === 'anthropic') {
    return kind;
  }
  if (kind === 'google') {
    return 'google';
  }
  return `worlder-${kind}`;
}

export function assistantDefaultProviderId(kind: AssistantProviderKind): string {
  return kind === 'manual' ? 'provider' : `worlder-${kind}`;
}

const RESERVED_PROVIDER_IDS = new Set([
  'new',
  'opencode',
  'deepseek',
  'openai',
  'anthropic',
  'google',
  'google-vertex',
  'gemini',
  'openrouter',
  'mistral',
  'azure',
  'amazon-bedrock',
  'github-copilot',
  'xai',
  'groq',
  'cerebras',
  'cohere',
  'minimax',
  'moonshot',
  'alibaba',
  'dashscope',
  'ollama',
  'lmstudio',
  'openai-compatible'
]);

export function isAssistantProviderIdReserved(value: string): boolean {
  return RESERVED_PROVIDER_IDS.has(value.trim().toLowerCase());
}

export function normalizeAssistantProviderId(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 64) : '';
}

export function isAssistantProviderIdValid(value: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value);
}

export function uniqueAssistantProviderId(
  base: string,
  used: Iterable<string>
): string {
  const values = new Set(used);
  const normalized = normalizeAssistantProviderId(base) || 'provider';
  if (!values.has(normalized)) {
    return normalized;
  }
  let index = 2;
  while (values.has(`${normalized}-${index}`)) {
    index += 1;
  }
  return `${normalized}-${index}`;
}

export const ASSISTANT_DEFAULT_EFFORTS = [
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max'
] as const;

export function normalizeAssistantModelEfforts(value: unknown): string[] {
  const items = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[\n,]/)
      : [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    if (typeof item !== 'string') {
      continue;
    }
    const effort = item.trim().slice(0, 40);
    if (!effort || effort.includes('#') || effort === 'default' || seen.has(effort)) {
      continue;
    }
    seen.add(effort);
    result.push(effort);
    if (result.length >= 24) {
      break;
    }
  }
  return result;
}

export interface AssistantModelEntry {
  id: string;
  enabled: boolean;
  efforts: string[];
  contextLimit?: number;
}

export function normalizeAssistantModelContextLimit(
  value: unknown
): number | null {
  const raw =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value.trim())
        : Number.NaN;
  if (!Number.isFinite(raw) || raw <= 0) {
    return null;
  }
  return Math.min(100_000_000, Math.floor(raw));
}

export function normalizeAssistantModelEntries(value: unknown): AssistantModelEntry[] {
  const items = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[\n,]/)
      : [];
  const seen = new Set<string>();
  const result: AssistantModelEntry[] = [];
  for (const item of items) {
    const record =
      item && typeof item === 'object' && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : null;
    const rawId =
      typeof item === 'string'
        ? item
        : typeof record?.id === 'string'
          ? record.id
          : '';
    const id = rawId.trim().slice(0, 160);
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    const contextLimit = normalizeAssistantModelContextLimit(record?.contextLimit);
    result.push({
      id,
      enabled: record ? record.enabled !== false : true,
      efforts: normalizeAssistantModelEfforts(record?.efforts),
      ...(contextLimit !== null ? { contextLimit } : {})
    });
    if (result.length >= 200) {
      break;
    }
  }
  return result;
}

export function enabledAssistantModelIds(
  models: AssistantModelEntry[]
): string[] {
  return models.filter((model) => model.enabled && model.id.trim()).map((model) => model.id);
}

export interface AssistantModelRef {
  providerID: string;
  modelID: string;
  variant?: string;
}

export interface AssistantModelInfo extends AssistantModelRef {
  providerName: string;
  name: string;
  contextLimit: number | null;
  outputLimit: number | null;
  variants: string[];
}

export interface AssistantRemoteModel {
  id: string;
  name: string;
  efforts: string[];
}

export interface AssistantModelFetchInput {
  protocol: AssistantProviderProtocol;
  baseUrl: string;
  providerId?: string;
  apiKey?: string | null;
}

export type AssistantToolStatus = 'streaming' | 'running' | 'completed' | 'error';

export interface AssistantToolPart {
  id: string;
  name: string;
  status: AssistantToolStatus;
  input: unknown;
  inputText: string;
  output: string;
  error: string;
  startedAt: number | null;
  completedAt: number | null;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'compaction';
  text: string;
  reasoning: string;
  tools: AssistantToolPart[];
  attachments?: AssistantAttachment[];
  createdAt: number;
  completedAt: number | null;
  model: AssistantModelRef | null;
  finish: string | null;
  error: string | null;
}

export type AssistantAccessMode = 'standard' | 'full';

export function isAssistantAccessMode(value: unknown): value is AssistantAccessMode {
  return value === 'standard' || value === 'full';
}

export interface AssistantPermissionRequest {
  id: string;
  sessionID: string;
  action: string;
  resources: string[];
  scope: string[];
  message: string;
  metadata: Record<string, unknown> | null;
}

export interface AssistantSessionSummary {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  model: AssistantModelRef | null;
  agent: string | null;
  pinned: boolean;
  busy: boolean;
}

export interface AssistantAgent {
  id: string;
  name: string;
  description: string;
  mode: 'primary' | 'subagent' | 'all';
}

export interface AssistantSkill {
  id: string;
  name: string;
  description: string;
}

export interface AssistantAttachment {
  uri: string;
  name: string;
  path?: string;
  mime?: string;
  size?: number;
  preview?: string;
}

export function isAssistantImageAttachment(
  attachment: AssistantAttachment
): boolean {
  if (attachment.mime?.startsWith('image/')) {
    return true;
  }
  if (attachment.preview?.startsWith('data:image/')) {
    return true;
  }
  return /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i.test(
    attachment.path ?? attachment.name
  );
}

export function assistantFileNameParts(name: string): {
  base: string;
  extension: string;
} {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) {
    return { base: name, extension: '' };
  }
  return { base: name.slice(0, dot), extension: name.slice(dot) };
}

export function assistantAttachmentLocalPath(
  attachment: AssistantAttachment
): string | null {
  if (attachment.path) {
    return attachment.path;
  }
  if (!attachment.uri.startsWith('file:')) {
    return null;
  }
  let pathname = attachment.uri.slice('file:'.length);
  try {
    pathname = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (/^\/{2,3}[a-zA-Z]:[\\/]/.test(pathname)) {
    return pathname.replace(/^\/+/, '').replace(/\//g, '\\');
  }
  if (pathname.startsWith('//')) {
    return `\\\\${pathname.slice(2).replace(/\//g, '\\')}`;
  }
  return pathname;
}

export interface AssistantQuestionOption {
  value: string;
  label: string;
  description: string;
}

export interface AssistantQuestionField {
  key: string;
  title: string;
  description: string;
  options: AssistantQuestionOption[];
  multiple: boolean;
  custom: boolean;
}

export interface AssistantQuestion {
  id: string;
  sessionID: string;
  title: string;
  metadata: Record<string, unknown> | null;
  fields: AssistantQuestionField[];
}

export type AssistantQuestionAnswer = Record<string, string | string[]>;

export interface AssistantSessionSnapshot {
  session: AssistantSessionSummary;
  messages: AssistantMessage[];
  permissions: AssistantPermissionRequest[];
  questions: AssistantQuestion[];
  busy: boolean;
  contextTokens: number;
}

export type AssistantRuntimeState = 'idle' | 'starting' | 'ready' | 'error' | 'stopped';

export interface AssistantRuntimeStatus {
  state: AssistantRuntimeState;
  error: string | null;
  worldRoot: string | null;
  sdkVersion: string;
}

export interface AssistantProviderView {
  id: string;
  kind: AssistantProviderKind;
  protocol: AssistantProviderProtocol;
  name: string;
  baseUrl: string;
  models: AssistantModelEntry[];
  hasApiKey: boolean;
}

export interface AssistantSettingsView {
  providers: AssistantProviderView[];
  defaultModel: AssistantModelRef | null;
  accessMode: AssistantAccessMode;
  keyStorage: AssistantKeyStorage;
}

export interface AssistantProviderInput {
  id: string;
  previousId?: string;
  kind: AssistantProviderKind;
  protocol: AssistantProviderProtocol;
  name: string;
  baseUrl: string;
  models: AssistantModelEntry[];
  apiKey?: string | null;
}

export interface AssistantSettingsUpdate {
  providers: AssistantProviderInput[];
  defaultModel: AssistantModelRef | null;
}

export type AssistantEvent =
  | { type: 'status'; status: AssistantRuntimeStatus }
  | {
      type: 'models';
      models: AssistantModelInfo[];
      defaultModel: AssistantModelRef | null;
    }
  | { type: 'sessions'; sessions: AssistantSessionSummary[] }
  | {
      type: 'session';
      sessionID: string;
      session: AssistantSessionSummary;
      messages: AssistantMessage[];
      questions: AssistantQuestion[];
      contextTokens: number;
    }
  | { type: 'context'; sessionID: string; tokens: number }
  | {
      type: 'compaction';
      sessionID: string;
      state: 'started' | 'ended' | 'failed';
      error?: string;
    }
  | { type: 'user'; sessionID: string; message: AssistantMessage }
  | {
      type: 'delta';
      sessionID: string;
      messageID: string;
      kind: 'text' | 'reasoning';
      delta: string;
      createdAt: number;
    }
  | { type: 'tool'; sessionID: string; messageID: string; tool: AssistantToolPart }
  | {
      type: 'busy';
      sessionID: string;
      busy: boolean;
      error?: string;
    }
  | { type: 'permission'; request: AssistantPermissionRequest }
  | { type: 'permission-replied'; sessionID: string; requestID: string }
  | { type: 'question'; question: AssistantQuestion }
  | { type: 'question-resolved'; sessionID: string; questionID: string }
  | { type: 'session-title'; sessionID: string; title: string }
  | { type: 'error'; sessionID?: string; message: string };

export function sameAssistantModel(
  left: AssistantModelRef | null | undefined,
  right: AssistantModelRef | null | undefined
): boolean {
  return Boolean(
    left &&
      right &&
      left.providerID === right.providerID &&
      left.modelID === right.modelID
  );
}

export function sameAssistantSelection(
  left: AssistantModelRef | null | undefined,
  right: AssistantModelRef | null | undefined
): boolean {
  return (
    sameAssistantModel(left, right) &&
    (left?.variant?.trim() ?? '') === (right?.variant?.trim() ?? '')
  );
}

export function assistantModelKey(model: AssistantModelRef | null | undefined): string {
  return model ? `${model.providerID}/${model.modelID}` : '';
}

export function assistantProviderLabel(providerID: string): string {
  if (providerID.startsWith('worlder-')) {
    const kind = providerID.slice('worlder-'.length);
    return isAssistantProviderKind(kind) ? ASSISTANT_PROVIDER_PRESETS[kind].label : providerID;
  }
  return isAssistantProviderKind(providerID)
    ? ASSISTANT_PROVIDER_PRESETS[providerID].label
    : providerID;
}

export function assistantSessionLabel(session: AssistantSessionSummary | null): string {
  if (!session) {
    return '新对话';
  }
  return session.title.trim() || '新对话';
}

export function assistantSessionDate(value: number): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(
    2,
    '0'
  )}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function assistantToolSummary(tool: AssistantToolPart): string {
  const input = recordOf(tool.input);
  if (!input) {
    return tool.inputText.trim().slice(0, 120);
  }
  const kind = assistantToolKind(tool.name);
  if (kind === 'glob' || kind === 'grep') {
    return typeof input.pattern === 'string'
      ? input.pattern.trim().slice(0, 160)
      : '';
  }
  const candidates = [
    input.command,
    input.description,
    input.filePath,
    input.file_path,
    input.path,
    input.pattern,
    input.query,
    input.url,
    input.name
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim().slice(0, 160);
    }
  }
  return '';
}

export function assistantToolInputText(tool: AssistantToolPart): string {
  if (tool.input && typeof tool.input === 'object') {
    try {
      return JSON.stringify(tool.input, null, 2);
    } catch {
      return tool.inputText;
    }
  }
  return tool.inputText;
}

export function appendAssistantDelta(
  messages: AssistantMessage[],
  event: Extract<AssistantEvent, { type: 'delta' }>
): AssistantMessage[] {
  const index = messages.findIndex((message) => message.id === event.messageID);
  if (index === -1) {
    const placeholder: AssistantMessage = {
      id: event.messageID,
      role: 'assistant',
      text: event.kind === 'text' ? event.delta : '',
      reasoning: event.kind === 'reasoning' ? event.delta : '',
      tools: [],
      createdAt: event.createdAt,
      completedAt: null,
      model: null,
      finish: null,
      error: null
    };
    return [...messages, placeholder];
  }
  const next = messages.slice();
  const current = next[index] as AssistantMessage;
  next[index] =
    event.kind === 'text'
      ? { ...current, text: current.text + event.delta }
      : { ...current, reasoning: current.reasoning + event.delta };
  return next;
}

export function applyAssistantTool(
  messages: AssistantMessage[],
  event: Extract<AssistantEvent, { type: 'tool' }>
): AssistantMessage[] {
  const index = messages.findIndex((message) => message.id === event.messageID);
  if (index === -1) {
    const placeholder: AssistantMessage = {
      id: event.messageID,
      role: 'assistant',
      text: '',
      reasoning: '',
      tools: [event.tool],
      createdAt: event.tool.startedAt ?? Date.now(),
      completedAt: null,
      model: null,
      finish: null,
      error: null
    };
    return [...messages, placeholder];
  }
  const next = messages.slice();
  const current = next[index] as AssistantMessage;
  const toolIndex = current.tools.findIndex((tool) => tool.id === event.tool.id);
  const tools =
    toolIndex === -1
      ? [...current.tools, event.tool]
      : current.tools.map((tool, itemIndex) => {
          if (itemIndex !== toolIndex) {
            return tool;
          }
          return {
            ...tool,
            status: event.tool.status,
            name: event.tool.name || tool.name,
            input: event.tool.input ?? tool.input,
            inputText: event.tool.inputText || tool.inputText,
            output: event.tool.output || tool.output,
            error: event.tool.error || tool.error,
            startedAt: event.tool.startedAt ?? tool.startedAt,
            completedAt: event.tool.completedAt ?? tool.completedAt
          };
        });
  next[index] = { ...current, tools };
  return next;
}

export function appendAssistantUserMessage(
  messages: AssistantMessage[],
  message: AssistantMessage
): AssistantMessage[] {
  if (messages.some((item) => item.id === message.id)) {
    return messages;
  }
  return [...messages, message];
}