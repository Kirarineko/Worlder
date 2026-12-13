import { parseDocument } from 'yaml';

export interface FrontmatterField {
  key: string;
  value: unknown;
}

export interface FrontmatterInfo {
  exists: boolean;
  raw: string;
  prefix: string;
  body: string;
  lineOffset: number;
  data: Record<string, unknown> | null;
  fields: FrontmatterField[];
  error: string | null;
}

const EMPTY: FrontmatterInfo = {
  exists: false,
  raw: '',
  prefix: '',
  body: '',
  lineOffset: 0,
  data: null,
  fields: [],
  error: null
};

function withBody(prefix: string, body: string): Pick<FrontmatterInfo, 'prefix' | 'body' | 'lineOffset'> {
  return {
    prefix,
    body,
    lineOffset: prefix.length === 0 ? 0 : prefix.split(/\r?\n/).length - 1
  };
}

export function parseFrontmatter(content: string): FrontmatterInfo {
  const start = content.startsWith('\uFEFF') ? 1 : 0;
  const firstLine = /^---[ \t]*\r?\n/.exec(content.slice(start));
  if (!firstLine) {
    return { ...EMPTY, body: content };
  }

  const rawStart = start + firstLine[0].length;
  const rest = content.slice(rawStart);
  const closing = /^(?:---|\.\.\.)[ \t\r]*$/m.exec(rest);
  if (!closing) {
    return {
      ...EMPTY,
      exists: true,
      raw: rest,
      ...withBody('', content),
      error: 'YAML 属性块没有结束标记'
    };
  }

  const raw = rest.slice(0, closing.index);
  const rawEnd = rawStart + closing.index + closing[0].length;
  const body = content.slice(rawEnd).replace(/^\r?\n(?:\r?\n)?/, '');
  const prefix = content.slice(0, content.length - body.length);
  const bodyInfo = withBody(prefix, body);
  const doc = parseDocument(raw);
  if (doc.errors.length > 0) {
    return {
      exists: true,
      raw,
      ...bodyInfo,
      data: null,
      fields: [],
      error: doc.errors[0]?.message ?? 'YAML 解析失败'
    };
  }

  const data = doc.toJS() as unknown;
  if (data !== null && (typeof data !== 'object' || Array.isArray(data))) {
    return {
      exists: true,
      raw,
      ...bodyInfo,
      data: null,
      fields: [],
      error: 'YAML 属性必须是键值对'
    };
  }

  const record = (data ?? {}) as Record<string, unknown>;
  const fields = Object.entries(record).map(([key, value]) => ({ key, value }));
  return {
    exists: true,
    raw,
    ...bodyInfo,
    data: record,
    fields,
    error: null
  };
}

export function setFrontmatterField(
  content: string,
  key: string,
  value: unknown
): string {
  const info = parseFrontmatter(content);
  if (!info.exists || info.error || info.data === null) {
    return content;
  }
  const document = parseDocument(info.raw);
  if (document.errors.length > 0) {
    return content;
  }
  document.setIn([key], value);
  const newline = content.includes('\r\n') ? '\r\n' : '\n';
  const raw = document
    .toString({ lineWidth: 0 })
    .replace(/\r\n/g, '\n')
    .replace(/\n/g, newline)
    .trimEnd();
  const bom = content.startsWith('\uFEFF') ? '\uFEFF' : '';
  return `${bom}---${newline}${raw}${newline}---${newline}${newline}${info.body}`;
}

export function formatFrontmatterValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '空';
  }
  if (Array.isArray(value)) {
    return value.map((item) => formatFrontmatterValue(item)).join(', ');
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  if (typeof value === 'boolean') {
    return value ? '是' : '否';
  }
  return String(value);
}