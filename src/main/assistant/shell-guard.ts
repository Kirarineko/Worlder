const DANGEROUS_COMMANDS = new Set([
  'rm',
  'rm.exe',
  'rmdir',
  'rmdir.exe',
  'rd',
  'rd.exe',
  'del',
  'del.exe',
  'erase',
  'erase.exe',
  'unlink',
  'unlink.exe',
  'shred',
  'shred.exe',
  'srm',
  'srm.exe',
  'truncate',
  'truncate.exe',
  'format',
  'format.com',
  'format.exe',
  'fdisk',
  'fdisk.exe',
  'diskpart',
  'diskpart.exe',
  'dd',
  'dd.exe',
  'wipe',
  'wipe.exe',
  'sdelete',
  'sdelete.exe',
  'remove-item',
  'clear-content',
  'remove-itemproperty',
  'shutdown',
  'shutdown.exe',
  'reboot',
  'reboot.exe',
  'poweroff',
  'halt'
]);

const DISTINCTIVE_COMMANDS = new Set([
  'rimraf',
  'rimraf.cmd',
  'del-cli',
  'remove-item',
  'clear-content',
  'remove-itemproperty'
]);

const WRAPPERS = new Set([
  'sudo',
  'doas',
  'env',
  'time',
  'nohup',
  'command',
  'builtin',
  'exec',
  'nice',
  'ionice',
  'stdbuf',
  'xargs',
  'timeout',
  'watch',
  'start',
  'call'
]);

const CMD_WRAPPERS = new Set(['cmd', 'cmd.exe']);
const POWERSHELL_WRAPPERS = new Set([
  'powershell',
  'powershell.exe',
  'pwsh',
  'pwsh.exe'
]);
const SHELL_WRAPPERS = new Set([
  'bash',
  'bash.exe',
  'sh',
  'sh.exe',
  'zsh',
  'zsh.exe',
  'dash',
  'fish'
]);
const FLAG_VALUE_WRAPPERS = new Map<string, Set<string>>([
  ['sudo', new Set(['-u', '--user', '-g', '--group', '-p', '--prompt', '-h', '--host'])],
  ['doas', new Set(['-u'])],
  ['nice', new Set(['-n', '--adjustment'])],
  ['ionice', new Set(['-c', '-n', '-p'])]
]);

function tokenize(command: string): string[] {
  const tokens: string[] = [];
  const pattern = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([^\s;&|]+)/g;
  for (const match of command.matchAll(pattern)) {
    const quoted = match[1] ?? match[2];
    if (quoted !== undefined) {
      tokens.push(...tokenize(quoted));
      continue;
    }
    if (match[3]) {
      tokens.push(match[3]);
    }
  }
  return tokens;
}

function normalizeToken(token: string): string {
  const cleaned = token
    .replace(/^[("'`{]+/, '')
    .replace(/[)"'`,.;}]+$/, '')
    .toLowerCase();
  return cleaned.split(/[\\/]/).pop() ?? cleaned;
}

function skipWrappers(tokens: string[]): string[] {
  let index = 0;
  while (index < tokens.length) {
    const name = normalizeToken(tokens[index] ?? '');
    if (!name) {
      index += 1;
      continue;
    }
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(name)) {
      index += 1;
      continue;
    }
    if (CMD_WRAPPERS.has(name)) {
      index += 1;
      while (index < tokens.length && /^\/[ck]$/i.test(tokens[index] ?? '')) {
        index += 1;
      }
      continue;
    }
    if (POWERSHELL_WRAPPERS.has(name) || SHELL_WRAPPERS.has(name)) {
      index += 1;
      while (index < tokens.length && (tokens[index] ?? '').startsWith('-')) {
        const flag = (tokens[index] ?? '').toLowerCase();
        index += 1;
        if (
          flag === '-command' ||
          flag === '-c' ||
          flag === '-file' ||
          flag === '-f'
        ) {
          break;
        }
      }
      continue;
    }
    if (WRAPPERS.has(name)) {
      index += 1;
      const valueFlags = FLAG_VALUE_WRAPPERS.get(name);
      while (index < tokens.length && (tokens[index] ?? '').startsWith('-')) {
        const flag = (tokens[index] ?? '').toLowerCase();
        index += 1;
        if (valueFlags?.has(flag)) {
          index += 1;
        }
      }
      if (name === 'timeout') {
        index += 1;
      }
      continue;
    }
    return tokens.slice(index);
  }
  return [];
}

function isDangerousSegment(segment: string): boolean {
  const allTokens = tokenize(segment);
  if (
    allTokens.some((token) =>
      DISTINCTIVE_COMMANDS.has(normalizeToken(token))
    )
  ) {
    return true;
  }
  const tokens = skipWrappers(allTokens);
  if (tokens.length === 0) {
    return false;
  }
  const name = normalizeToken(tokens[0] ?? '');
  if (!name) {
    return false;
  }
  if (DANGEROUS_COMMANDS.has(name) || name.startsWith('mkfs.')) {
    return true;
  }
  if (name === 'git') {
    const sub = normalizeToken(tokens[1] ?? '');
    if (sub === 'rm' || sub === 'clean') {
      return true;
    }
    if (
      sub === 'reset' &&
      tokens.slice(2).some((token) => normalizeToken(token) === '--hard')
    ) {
      return true;
    }
  }
  if (
    name === 'find' &&
    tokens.some((token) => normalizeToken(token) === '-delete')
  ) {
    return true;
  }
  return false;
}

export function isDangerousShellCommand(command: string): boolean {
  return command
    .split(/\r?\n|;|&&|\|\||[|&]/)
    .filter(Boolean)
    .some(isDangerousSegment);
}