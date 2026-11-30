export function toPosixPath(value: string): string {
  return value.replace(/\\/g, '/');
}

export function normalizeWorldPath(value: string): string {
  if (typeof value !== 'string') {
    throw new Error('路径无效');
  }
  const normalized = toPosixPath(value).replace(/^\.\//, '');
  if (
    normalized.length === 0 ||
    normalized.startsWith('/') ||
    /^[a-zA-Z]:/.test(normalized) ||
    normalized.split('/').some((part) => part === '' || part === '.' || part === '..')
  ) {
    throw new Error('路径必须位于世界目录内');
  }
  return normalized;
}

export function joinWorldPath(...parts: string[]): string {
  const joined = parts
    .filter((part) => part.length > 0)
    .map((part) => toPosixPath(part).replace(/^\/+|\/+$/g, ''))
    .filter((part) => part.length > 0)
    .join('/');
  return normalizeWorldPath(joined);
}

export function dirnameWorldPath(value: string): string {
  const normalized = toPosixPath(value);
  const index = normalized.lastIndexOf('/');
  return index === -1 ? '' : normalized.slice(0, index);
}

export function basenameWorldPath(value: string): string {
  const normalized = toPosixPath(value);
  const index = normalized.lastIndexOf('/');
  return index === -1 ? normalized : normalized.slice(index + 1);
}

export function relativeInsideDirectory(
  base: string,
  target: string
): string | null {
  const normalizedBase = toPosixPath(base).replace(/\/+$/, '');
  const normalizedTarget = toPosixPath(target);
  const caseInsensitive =
    /^[a-zA-Z]:\//.test(normalizedBase) || normalizedBase.startsWith('//');
  const left = caseInsensitive ? normalizedBase.toLowerCase() : normalizedBase;
  const right = caseInsensitive ? normalizedTarget.toLowerCase() : normalizedTarget;
  if (right === left) {
    return '';
  }
  if (!right.startsWith(`${left}/`)) {
    return null;
  }
  return normalizedTarget.slice(normalizedBase.length + 1);
}

export function resolveWithin(baseDir: string, reference: string): string | null {
  if (/^[a-zA-Z]:/.test(reference) || reference.startsWith('/')) {
    return null;
  }
  const parts = toPosixPath(baseDir).split('/').filter(Boolean);
  for (const part of toPosixPath(reference).split('/')) {
    if (!part || part === '.') {
      continue;
    }
    if (part === '..') {
      if (parts.length === 0) {
        return null;
      }
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join('/');
}

const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

export function validateEntryName(name: string): string | null {
  if (!name || name.trim().length === 0) {
    return '名称不能为空';
  }
  if (name !== name.trim()) {
    return '名称首尾不能有空格';
  }
  if (name.length > 120) {
    return '名称过长';
  }
  if (/[\\/:*?"<>|]/.test(name)) {
    return '名称不能包含这些字符: \\ / : * ? " < > |';
  }
  if (name === '.' || name === '..') {
    return '名称无效';
  }
  if (/[. ]$/.test(name)) {
    return '名称不能以点或空格结尾';
  }
  if (RESERVED_NAMES.test(name)) {
    return '这个名称被系统保留';
  }
  return null;
}