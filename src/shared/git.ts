import type {
  GitBranch,
  GitChange,
  GitChangeKind,
  GitCommit,
  GitRef,
  GitStatusData
} from './types';

interface ParsedStatus {
  branch: string | null;
  detached: boolean;
  oid: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  changes: GitChange[];
  conflictCount: number;
}

function changeKind(x: string, y: string): GitChangeKind {
  if (x === '?' && y === '?') {
    return 'untracked';
  }
  if (x === 'U' || y === 'U' || (x === 'D' && y === 'D') || (x === 'A' && y === 'A')) {
    return 'conflicted';
  }
  const code = y !== '.' ? y : x;
  switch (code) {
    case 'A':
      return 'added';
    case 'M':
    case 'T':
      return 'modified';
    case 'D':
      return 'deleted';
    case 'R':
      return 'renamed';
    case 'C':
      return 'copied';
    default:
      return 'unknown';
  }
}

function makeChange(
  path: string,
  x: string,
  y: string,
  originalPath?: string
): GitChange {
  const untracked = x === '?' && y === '?';
  return {
    path,
    originalPath,
    indexStatus: x,
    worktreeStatus: y,
    staged: !untracked && x !== '.' && x !== '?',
    unstaged: untracked || (y !== '.' && y !== '?'),
    kind: changeKind(x, y)
  };
}

export function parseGitStatus(output: string): GitStatusData {
  const parsed: ParsedStatus = {
    branch: null,
    detached: false,
    oid: null,
    upstream: null,
    ahead: 0,
    behind: 0,
    changes: [],
    conflictCount: 0
  };
  const tokens = output.split('\0');

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token) {
      continue;
    }

    if (token.startsWith('# ')) {
      const line = token.slice(2);
      if (line.startsWith('branch.oid ')) {
        const oid = line.slice('branch.oid '.length).trim();
        parsed.oid = oid === '(initial)' ? null : oid;
      } else if (line.startsWith('branch.head ')) {
        const head = line.slice('branch.head '.length).trim();
        parsed.detached = head === '(detached)';
        parsed.branch = parsed.detached ? null : head;
      } else if (line.startsWith('branch.upstream ')) {
        parsed.upstream = line.slice('branch.upstream '.length).trim();
      } else if (line.startsWith('branch.ab ')) {
        const match = /^\+(\d+) -(\d+)$/.exec(line.slice('branch.ab '.length).trim());
        if (match) {
          parsed.ahead = Number(match[1]);
          parsed.behind = Number(match[2]);
        }
      }
      continue;
    }

    const type = token[0];
    if (type === '1') {
      const match = /^1 ([^ ]{2}) [^ ]+ [^ ]+ [^ ]+ [^ ]+ [^ ]+ [^ ]+ (.*)$/.exec(token);
      if (match) {
        const xy = match[1] ?? '..';
        const path = match[2] ?? '';
        const change = makeChange(path, xy[0] ?? '.', xy[1] ?? '.');
        parsed.changes.push(change);
        if (change.kind === 'conflicted') {
          parsed.conflictCount += 1;
        }
      }
    } else if (type === '2') {
      const match = /^2 ([^ ]{2}) [^ ]+ [^ ]+ [^ ]+ [^ ]+ [^ ]+ [^ ]+ [^ ]+ (.*)$/.exec(token);
      if (match) {
        const xy = match[1] ?? '..';
        const path = match[2] ?? '';
        const originalPath = tokens[index + 1];
        if (originalPath) {
          index += 1;
        }
        const change = makeChange(path, xy[0] ?? '.', xy[1] ?? '.', originalPath);
        parsed.changes.push(change);
      }
    } else if (type === 'u') {
      const match = /^u ([^ ]{2}) [^ ]+ [^ ]+ [^ ]+ [^ ]+ [^ ]+ [^ ]+ [^ ]+ [^ ]+ (.*)$/.exec(token);
      if (match) {
        const xy = match[1] ?? 'UU';
        const path = match[2] ?? '';
        parsed.changes.push(makeChange(path, xy[0] ?? 'U', xy[1] ?? 'U'));
        parsed.conflictCount += 1;
      }
    } else if (type === '?') {
      const path = token.slice(2);
      if (path) {
        parsed.changes.push(makeChange(path, '?', '?'));
      }
    }
  }

  return {
    isRepo: true,
    branch: parsed.branch,
    detached: parsed.detached,
    oid: parsed.oid,
    upstream: parsed.upstream,
    ahead: parsed.ahead,
    behind: parsed.behind,
    changes: parsed.changes,
    conflictCount: parsed.conflictCount,
    operation: null
  };
}

const EMPTY_STATUS: GitStatusData = {
  isRepo: false,
  branch: null,
  detached: false,
  oid: null,
  upstream: null,
  ahead: 0,
  behind: 0,
  changes: [],
  conflictCount: 0,
  operation: null
};

export function emptyGitStatus(): GitStatusData {
  return { ...EMPTY_STATUS, changes: [] };
}

function parseRefs(decoration: string): GitRef[] {
  if (!decoration.trim()) {
    return [];
  }
  const refs: GitRef[] = [];
  for (const part of decoration.split(', ')) {
    const value = part.trim();
    if (!value) {
      continue;
    }
    if (value === 'HEAD') {
      refs.push({ name: 'HEAD', kind: 'head' });
      continue;
    }
    if (value.startsWith('HEAD -> ')) {
      refs.push({ name: 'HEAD', kind: 'head' });
      refs.push({ name: value.slice('HEAD -> '.length), kind: 'branch' });
      continue;
    }
    if (value.startsWith('tag: ')) {
      refs.push({ name: value.slice('tag: '.length), kind: 'tag' });
      continue;
    }
    if (value.startsWith('origin/HEAD -> ')) {
      refs.push({ name: value.slice('origin/HEAD -> '.length), kind: 'remote' });
      continue;
    }
    if (value.includes('/')) {
      refs.push({ name: value, kind: 'remote' });
      continue;
    }
    refs.push({ name: value, kind: 'branch' });
  }
  return refs;
}

export function parseGitLog(output: string): GitCommit[] {
  const tokens = output.split('\0');
  const commits: GitCommit[] = [];
  for (let index = 0; index + 6 < tokens.length; index += 7) {
    const hash = (tokens[index] ?? '').replace(/^[\r\n]+/, '');
    if (!hash || hash.length < 7) {
      break;
    }
    const parents = (tokens[index + 1] ?? '').split(' ').filter(Boolean);
    commits.push({
      hash,
      parents,
      author: tokens[index + 2] ?? '',
      email: tokens[index + 3] ?? '',
      date: tokens[index + 4] ?? '',
      refs: parseRefs(tokens[index + 5] ?? ''),
      subject: tokens[index + 6] ?? ''
    });
  }
  return commits;
}

export function parseGitBranches(output: string): GitBranch[] {
  const branches: GitBranch[] = [];
  for (const line of output.split(/\r?\n/)) {
    if (!line.trim()) {
      continue;
    }
    const [name, oid, upstream, head] = line.split('\t');
    if (!name) {
      continue;
    }
    branches.push({
      name: name.trim(),
      oid: oid?.trim() ?? '',
      upstream: upstream?.trim() ? upstream.trim() : null,
      current: head?.trim() === '*'
    });
  }
  return branches;
}

export function statusLabel(change: GitChange): string {
  if (change.kind === 'untracked') {
    return 'U';
  }
  if (change.kind === 'renamed') {
    return 'R';
  }
  if (change.kind === 'copied') {
    return 'C';
  }
  if (change.kind === 'conflicted') {
    return '!';
  }
  const code = change.worktreeStatus !== '.' ? change.worktreeStatus : change.indexStatus;
  return code === '.' ? '?' : code;
}