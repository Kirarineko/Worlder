import {
  isAssistantProviderProtocol,
  normalizeAssistantModelEfforts
} from '../../shared/assistant';
import type {
  AssistantModelFetchInput,
  AssistantProviderProtocol,
  AssistantRemoteModel
} from '../../shared/assistant';

function recordValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function listValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function effortValues(value: unknown): string[] {
  const result: string[] = [];
  for (const item of listValue(value)) {
    if (typeof item === 'string') {
      result.push(item);
      continue;
    }
    const record = recordValue(item);
    if (!record) {
      continue;
    }
    const effort =
      stringValue(record.effort) ||
      stringValue(record.efforts) ||
      stringValue(record.level) ||
      stringValue(record.value);
    if (effort) {
      result.push(effort);
    }
  }
  return normalizeAssistantModelEfforts(result);
}

function nestedValue(value: unknown, path: string[]): unknown {
  let current: unknown = value;
  for (const key of path) {
    const record = recordValue(current);
    if (!record) {
      return undefined;
    }
    current = record[key];
  }
  return current;
}

export function extractRemoteModelEfforts(record: unknown): string[] {
  const model = recordValue(record);
  if (!model) {
    return [];
  }
  const candidates = [
    nestedValue(model, ['reasoning', 'supported_efforts']),
    nestedValue(model, ['reasoning', 'efforts']),
    nestedValue(model, ['reasoning', 'levels']),
    nestedValue(model, ['capabilities', 'reasoning', 'effort']),
    nestedValue(model, ['capabilities', 'reasoning', 'efforts']),
    nestedValue(model, ['thinking', 'levels']),
    nestedValue(model, ['thinking', 'efforts']),
    model.supported_reasoning_levels,
    model.supported_efforts,
    model.thinking_levels
  ];
  for (const candidate of candidates) {
    const efforts = effortValues(candidate);
    if (efforts.length > 0) {
      return efforts;
    }
  }
  for (const option of listValue(model.reasoning_options)) {
    const item = recordValue(option);
    if (!item || stringValue(item.type) !== 'effort') {
      continue;
    }
    const efforts = effortValues(item.values ?? item.efforts);
    if (efforts.length > 0) {
      return efforts;
    }
  }
  return [];
}

function remoteModel(
  idValue: unknown,
  nameValue: unknown,
  effortsValue: unknown
): AssistantRemoteModel | null {
  const id = stringValue(idValue);
  if (!id) {
    return null;
  }
  const name = stringValue(nameValue) || id;
  return {
    id,
    name,
    efforts: effortValues(effortsValue)
  };
}

export function parseOpenAiModelList(payload: unknown): AssistantRemoteModel[] {
  const root = recordValue(payload);
  const items = Array.isArray(payload)
    ? payload
    : listValue(root?.data ?? root?.models);
  const result: AssistantRemoteModel[] = [];
  for (const item of items) {
    const record = recordValue(item);
    if (!record) {
      continue;
    }
    const model = remoteModel(
      record.id ?? record.model ?? record.name,
      record.display_name ?? record.displayName ?? record.name,
      extractRemoteModelEfforts(record)
    );
    if (model) {
      result.push(model);
    }
  }
  return mergeRemoteModels(result);
}

export function parseAnthropicModelList(payload: unknown): AssistantRemoteModel[] {
  const root = recordValue(payload);
  const result: AssistantRemoteModel[] = [];
  for (const item of listValue(root?.data)) {
    const record = recordValue(item);
    if (!record) {
      continue;
    }
    const model = remoteModel(
      record.id,
      record.display_name ?? record.displayName ?? record.name,
      extractRemoteModelEfforts(record)
    );
    if (model) {
      result.push(model);
    }
  }
  return mergeRemoteModels(result);
}

export function parseGeminiModelList(payload: unknown): AssistantRemoteModel[] {
  const root = recordValue(payload);
  const result: AssistantRemoteModel[] = [];
  for (const item of listValue(root?.models)) {
    const record = recordValue(item);
    if (!record) {
      continue;
    }
    const methods = listValue(record.supportedGenerationMethods);
    if (methods.length > 0 && !methods.includes('generateContent')) {
      continue;
    }
    const rawName = stringValue(record.name);
    const model = remoteModel(
      rawName.replace(/^models\//, ''),
      record.displayName ?? record.display_name ?? rawName.replace(/^models\//, ''),
      extractRemoteModelEfforts(record)
    );
    if (model) {
      result.push(model);
    }
  }
  return mergeRemoteModels(result);
}

export function mergeRemoteModels(models: AssistantRemoteModel[]): AssistantRemoteModel[] {
  const merged = new Map<string, AssistantRemoteModel>();
  for (const model of models) {
    const id = model.id.trim();
    if (!id) {
      continue;
    }
    const existing = merged.get(id);
    if (!existing) {
      merged.set(id, {
        id,
        name: model.name.trim() || id,
        efforts: normalizeAssistantModelEfforts(model.efforts)
      });
      continue;
    }
    existing.efforts = normalizeAssistantModelEfforts([
      ...existing.efforts,
      ...model.efforts
    ]);
  }
  return [...merged.values()].sort((left, right) =>
    left.name.localeCompare(right.name) || left.id.localeCompare(right.id)
  );
}

function baseUrl(value: string): URL {
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error('Base URL 必须以 http:// 或 https:// 开头');
  }
  const url = new URL(trimmed);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Base URL 只支持 HTTP 或 HTTPS');
  }
  url.hash = '';
  url.search = '';
  let path = url.pathname.replace(/\/+$/, '');
  for (const suffix of ['/chat/completions', '/responses', '/messages', '/models']) {
    if (path.toLowerCase().endsWith(suffix)) {
      path = path.slice(0, -suffix.length);
      break;
    }
  }
  url.pathname = path || '/';
  return url;
}

function modelsUrl(
  protocol: AssistantProviderProtocol,
  rawBaseUrl: string
): URL {
  const url = baseUrl(rawBaseUrl);
  let path = url.pathname.replace(/\/+$/, '');
  if (protocol === 'anthropic') {
    if (url.hostname === 'api.anthropic.com' && (!path || path === '/')) {
      path = '/v1';
    }
    url.pathname = `${path}/models`;
    url.searchParams.set('limit', '1000');
    return url;
  }
  if (protocol === 'gemini') {
    if (
      url.hostname === 'generativelanguage.googleapis.com' &&
      (!path || path === '/')
    ) {
      path = '/v1beta';
    }
    url.pathname = `${path}/models`;
    url.searchParams.set('pageSize', '1000');
    return url;
  }
  url.pathname = `${path}/models`;
  return url;
}

function errorDetail(text: string): string {
  if (!text.trim()) {
    return '';
  }
  try {
    const parsed = JSON.parse(text) as Record<string, unknown>;
    const error = recordValue(parsed.error);
    const message = stringValue(error?.message) || stringValue(parsed.message);
    if (message) {
      return message.slice(0, 300);
    }
  } catch {
    return text.trim().slice(0, 300);
  }
  return text.trim().slice(0, 300);
}

export async function fetchAssistantRemoteModels(
  input: AssistantModelFetchInput
): Promise<AssistantRemoteModel[]> {
  if (!isAssistantProviderProtocol(input.protocol)) {
    throw new Error('协议无效');
  }
  if (!input.baseUrl.trim()) {
    throw new Error('请填写 Base URL');
  }
  const url = modelsUrl(input.protocol, input.baseUrl);
  const apiKey = input.apiKey?.trim() ?? '';
  const headers: Record<string, string> = {
    accept: 'application/json'
  };
  if (input.protocol === 'anthropic') {
    headers['anthropic-version'] = '2023-06-01';
    if (apiKey) {
      headers['x-api-key'] = apiKey;
      headers.authorization = `Bearer ${apiKey}`;
    }
  } else if (input.protocol === 'gemini') {
    if (apiKey) {
      headers['x-goog-api-key'] = apiKey;
    }
  } else if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal
    });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error('获取模型列表超时');
    }
    throw new Error(`获取模型列表失败: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    clearTimeout(timer);
  }
  const text = await response.text();
  if (!response.ok) {
    const detail = errorDetail(text);
    throw new Error(
      `获取模型列表失败 (HTTP ${response.status})${detail ? `: ${detail}` : ''}`
    );
  }
  let payload: unknown;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    throw new Error('模型列表不是有效的 JSON');
  }
  const models =
    input.protocol === 'anthropic'
      ? parseAnthropicModelList(payload)
      : input.protocol === 'gemini'
        ? parseGeminiModelList(payload)
        : parseOpenAiModelList(payload);
  if (models.length === 0) {
    throw new Error('没有获取到模型');
  }
  return models;
}