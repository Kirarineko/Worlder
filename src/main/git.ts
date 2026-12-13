import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, realpath, rm, stat } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import {
  emptyGitStatus,
  parseGitBranches,
  parseGitLog,
  parseGitStatus
} from '../shared/git';
import { normalizeWorldPath } from '../shared/paths';
import type {
  GitBranch,
  GitCommit,
  GitCommitResult,
  GitDiff,
  GitIdentity,
  GitStatusData
} from '../shared/types';
import { AppError } from './errors';

const MAX_DIFF_BYTES = 2 * 1024 * 1024;
const MAX_PATHS = 3000;

interface GitResult {
  ok: boolean;
  stdout: string;
  stderr: string;
}

interface GitOptions {
  allowFailure?: boolean;
  readOnly?: boolean;
  signal?: AbortSignal;
  timeout?: number;
}

let gitExecutable = 'git';

export function setGitExecutable(executable: string): void {
  const value = executable.trim();
  gitExecutable = value || 'git';
}

function gitCandidates(): string[] {
  const candidates = ['git'];
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA;
    candidates.push(
      'C:\\Program Files\\Git\\cmd\\git.exe',
      'C:\\Program Files (x86)\\Git\\cmd\\git.exe'
    );
    if (localAppData) {
      candidates.push(join(localAppData, 'Programs', 'Git', 'cmd', 'git.exe'));
    }
  } else {
    candidates.push(
      '/opt/homebrew/bin/git',
      '/usr/local/bin/git',
      '/usr/bin/git',
      '/bin/git'
    );
  }
  return [...new Set(candidates)];
}

function probeGit(executable: string): Promise<string | null> {
  return new Promise<string | null>((resolve) => {
    execFile(
      executable,
      ['--version'],
      { encoding: 'utf8', windowsHide: true, timeout: 10_000 },
      (error, stdout) => {
        resolve(!error && stdout.trim() ? stdout.trim() : null);
      }
    );
  });
}

export async function detectGit(
  configuredExecutable: string
): Promise<{ executable: string; version: string | null }> {
  const configured = configuredExecutable.trim();
  if (configured) {
    const version = await probeGit(configured);
    setGitExecutable(configured);
    return { executable: configured, version };
  }
  for (const candidate of gitCandidates()) {
    if (candidate !== 'git' && !existsSync(candidate)) {
      continue;
    }
    const version = await probeGit(candidate);
    if (version) {
      setGitExecutable(candidate);
      return { executable: candidate, version };
    }
  }
  setGitExecutable('git');
  return { executable: 'git', version: null };
}

function gitEnv(readOnly: boolean): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of [
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY',
    'GEMINI_API_KEY',
    'DEEPSEEK_API_KEY',
    'GH_TOKEN',
    'GITHUB_TOKEN',
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_INDEX_FILE',
    'GIT_OBJECT_DIRECTORY',
    'GIT_ALTERNATE_OBJECT_DIRECTORIES'
  ]) {
    delete env[key];
  }
  env.GIT_TERMINAL_PROMPT = '0';
  env.GIT_PAGER = 'cat';
  env.GIT_EDITOR = 'true';
  env.LC_ALL = 'C';
  env.LANG = 'C';
  if (readOnly) {
    env.GIT_OPTIONAL_LOCKS = '0';
  }
  return env;
}

function runGit(cwd: string, args: string[], options: GitOptions = {}): Promise<GitResult> {
  return new Promise<GitResult>((resolve, reject) => {
    execFile(
      gitExecutable,
      ['-c', 'core.quotepath=false', ...args],
      {
        cwd,
        encoding: 'utf8',
        windowsHide: true,
        maxBuffer: 64 * 1024 * 1024,
        signal: options.signal,
        timeout: options.timeout,
        env: gitEnv(options.readOnly ?? false)
      },
      (error, stdout, stderr) => {
        if (options.signal?.aborted) {
          reject(new AppError('GIT_CANCELLED', 'Git 操作已取消'));
          return;
        }
        if (options.timeout && error?.killed && typeof error.code !== 'string') {
          reject(new AppError('GIT_TIMEOUT', 'Git 操作超时, 请检查连接后重试'));
          return;
        }
        resolve({
          ok: !error,
          stdout: typeof stdout === 'string' ? stdout : '',
          stderr: typeof stderr === 'string' ? stderr : ''
        });
      }
    );
  }).then((result) => {
    if (!result.ok && !options.allowFailure) {
      throw translateGitError(args, result.stderr);
    }
    return result;
  });
}

function translateGitError(args: string[], stderr: string): AppError {
  const text = stderr.trim() || 'Git 命令执行失败';
  const detail = text.split(/\r?\n/).slice(0, 12).join('\n');
  if (/not a git repository/i.test(text)) {
    return new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库', detail);
  }
  if (
    /Author identity unknown|unable to auto-detect email address|empty ident name|no email was given/i.test(
      text
    )
  ) {
    return new AppError('GIT_IDENTITY', '请先在设置中填写 Git 用户名和邮箱', detail);
  }
  if (/would be overwritten by (checkout|switch)|Your local changes/i.test(text)) {
    return new AppError(
      'GIT_DIRTY',
      '有未提交的更改, 请先提交或暂存后再切换分支',
      detail
    );
  }
  if (/CONFLICT|needs merge|unmerged files/i.test(text)) {
    return new AppError('GIT_CONFLICT', '仓库存在冲突, 请先解决冲突', detail);
  }
  if (/not fully merged/i.test(text)) {
    return new AppError('GIT_UNMERGED', '分支还没有合并', detail);
  }
  if (/unknown revision|not a valid object name/i.test(text)) {
    return new AppError('GIT_REVISION', '找不到这个提交或分支', detail);
  }
  if (
    /No configured push destination|has no upstream branch|no upstream branch|no tracking information|set-upstream/i.test(
      text
    )
  ) {
    return new AppError(
      'GIT_NO_UPSTREAM',
      '当前分支没有远程上游分支, 请先设置远程仓库',
      detail
    );
  }
  if (/\[rejected\]|non-fast-forward|fetch first/i.test(text)) {
    return new AppError(
      'GIT_PUSH_REJECTED',
      '远程仓库已有新提交, 请先拉取再推送',
      detail
    );
  }
  if (/Not possible to fast-forward|divergent branches|Need to specify how to reconcile/i.test(text)) {
    return new AppError(
      'GIT_PULL_DIVERGED',
      '本地与远程分支已分叉, 请先手动处理',
      detail
    );
  }
  if (
    /Authentication failed|could not read Username|terminal prompts disabled|Permission denied \(publickey\)|Host key verification failed/i.test(
      text
    )
  ) {
    return new AppError(
      'GIT_AUTH',
      'Git 认证失败, 请先在系统 Git 中配置凭据或 SSH 密钥',
      detail
    );
  }
  if (
    /Could not resolve host|unable to access|Failed to connect|Connection timed out|Network is unreachable/i.test(
      text
    )
  ) {
    return new AppError('GIT_NETWORK', '无法连接远程仓库', detail);
  }
  return new AppError('GIT_FAILED', `Git 操作失败: ${args[0] ?? 'git'}`, detail);
}

function samePath(a: string, b: string): boolean {
  const rel = relative(a, b);
  return rel === '';
}

function isSafeGitPath(path: string): string {
  try {
    const normalized = normalizeWorldPath(path);
    if (normalized === '.git' || normalized.startsWith('.git/')) {
      throw new Error('reserved');
    }
    if (normalized === '.worlder' || normalized.startsWith('.worlder/')) {
      throw new Error('reserved');
    }
    return normalized;
  } catch {
    throw new AppError('PATH_INVALID', 'Git 路径无效');
  }
}

function pathList(paths: string[]): string[] {
  if (!Array.isArray(paths) || paths.length === 0) {
    throw new AppError('PATH_EMPTY', '没有选择文件');
  }
  if (paths.length > MAX_PATHS) {
    throw new AppError('PATH_TOO_MANY', '一次选择的文件过多');
  }
  return [...new Set(paths.map((path) => isSafeGitPath(path)))];
}

function tail(text: string, limit = MAX_DIFF_BYTES): { text: string; truncated: boolean } {
  if (Buffer.byteLength(text, 'utf8') <= limit) {
    return { text, truncated: false };
  }
  let slice = text.slice(0, limit);
  const lastNewline = slice.lastIndexOf('\n');
  if (lastNewline > 0) {
    slice = slice.slice(0, lastNewline);
  }
  return { text: `${slice}\n\n... 差异过长, 已截断`, truncated: true };
}

export class GitService {
  private rootPath: string | null = null;
  private repoRootReal: string | null = null;
  private remoteFetch: { controller: AbortController; task: Promise<GitStatusData> } | null = null;

  setRoot(root: string): void {
    this.cancelRemoteFetch();
    this.rootPath = root;
    this.repoRootReal = null;
  }

  clear(): void {
    this.cancelRemoteFetch();
    this.rootPath = null;
    this.repoRootReal = null;
  }

  private get root(): string {
    if (!this.rootPath) {
      throw new AppError('NO_WORLD', '尚未打开世界');
    }
    return this.rootPath;
  }

  async findRepoRoot(root = this.root, signal?: AbortSignal): Promise<string | null> {
    const result = await runGit(root, ['rev-parse', '--show-toplevel'], {
      allowFailure: true,
      readOnly: true,
      signal
    });
    if (!result.ok) {
      return null;
    }
    const top = result.stdout.trim();
    if (!top) {
      return null;
    }
    try {
      const realTop = await realpath(top);
      const realRoot = await realpath(root);
      return samePath(realTop, realRoot) ? realTop : null;
    } catch {
      return null;
    }
  }

  private async hasHead(): Promise<boolean> {
    const result = await runGit(this.root, ['rev-parse', '--verify', 'HEAD'], {
      allowFailure: true,
      readOnly: true
    });
    return result.ok;
  }

  private detectOperation(root: string): string | null {
    const markers: Array<[string, string]> = [
      ['MERGE_HEAD', 'merge'],
      ['CHERRY_PICK_HEAD', 'cherry-pick'],
      ['REVERT_HEAD', 'revert']
    ];
    for (const [file, name] of markers) {
      if (existsSync(join(root, '.git', file))) {
        return name;
      }
    }
    if (
      existsSync(join(root, '.git', 'rebase-merge')) ||
      existsSync(join(root, '.git', 'rebase-apply'))
    ) {
      return 'rebase';
    }
    return null;
  }

  async status(root = this.root, signal?: AbortSignal): Promise<GitStatusData> {
    const repo = await this.findRepoRoot(root, signal);
    signal?.throwIfAborted();
    if (!repo) {
      return emptyGitStatus();
    }
    if (this.rootPath === root) {
      this.repoRootReal = repo;
    }
    const result = await runGit(
      root,
      ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all'],
      { signal }
    );
    const status = parseGitStatus(result.stdout);
    status.operation = this.detectOperation(root);
    return status;
  }

  async log(limit = 300): Promise<GitCommit[]> {
    const repo = await this.findRepoRoot();
    if (!repo) {
      return [];
    }
    if (!(await this.hasHead())) {
      return [];
    }
    const count = Math.max(1, Math.min(2000, Math.floor(limit)));
    const result = await runGit(
      this.root,
      [
        'log',
        '--all',
        '--topo-order',
        `-n${count}`,
        '--pretty=format:%H%x00%P%x00%an%x00%ae%x00%aI%x00%D%x00%s%x00'
      ],
      { allowFailure: true, readOnly: true }
    );
    if (!result.ok) {
      return [];
    }
    return parseGitLog(result.stdout);
  }

  async branches(): Promise<GitBranch[]> {
    const repo = await this.findRepoRoot();
    if (!repo) {
      return [];
    }
    const result = await runGit(
      this.root,
      [
        'for-each-ref',
        '--sort=refname',
        '--format=%(refname:short)%09%(objectname:short)%09%(upstream:short)%09%(HEAD)',
        'refs/heads'
      ],
      { allowFailure: true, readOnly: true }
    );
    if (!result.ok) {
      return [];
    }
    return parseGitBranches(result.stdout);
  }

  async stage(paths: string[]): Promise<GitStatusData> {
    const safe = pathList(paths);
    await this.findRepoRoot().then((repo) => {
      if (!repo) {
        throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
      }
    });
    await runGit(this.root, ['add', '-A', '--', ...safe]);
    return this.status();
  }

  async unstage(paths: string[]): Promise<GitStatusData> {
    const safe = pathList(paths);
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    if (await this.hasHead()) {
      await runGit(this.root, ['restore', '--staged', '--', ...safe]);
    } else {
      await runGit(this.root, ['rm', '--cached', '-r', '--quiet', '--ignore-unmatch', '--', ...safe]);
    }
    return this.status();
  }

  async discard(paths: string[]): Promise<GitStatusData> {
    const safe = pathList(paths);
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    const status = await this.status();
    const selected = status.changes.filter((change) => safe.includes(change.path));
    if (selected.length === 0) {
      return status;
    }
    if (selected.some((change) => change.kind === 'conflicted')) {
      throw new AppError('GIT_CONFLICT', '冲突文件需要手动解决');
    }

    const untracked = selected.filter((change) => change.kind === 'untracked');
    for (const change of untracked) {
      await rm(join(this.root, ...change.path.split('/')), { force: true, recursive: true });
    }

    const tracked = selected.filter((change) => change.kind !== 'untracked').map((change) => change.path);
    if (tracked.length > 0) {
      if (await this.hasHead()) {
        await runGit(this.root, [
          'restore',
          '--source=HEAD',
          '--staged',
          '--worktree',
          '--',
          ...tracked
        ]);
      } else {
        await runGit(this.root, ['rm', '--cached', '-r', '--quiet', '--ignore-unmatch', '--', ...tracked]);
        for (const path of tracked) {
          await rm(join(this.root, ...path.split('/')), { force: true });
        }
      }
    }
    return this.status();
  }

  async commit(message: string, amend: boolean): Promise<GitCommitResult> {
    const text = message.trim();
    if (!text) {
      throw new AppError('COMMIT_MESSAGE_EMPTY', '提交信息不能为空');
    }
    if (text.length > 5000) {
      throw new AppError('COMMIT_MESSAGE_LONG', '提交信息不能超过 5000 个字符');
    }
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    const status = await this.status();
    if (status.conflictCount > 0) {
      throw new AppError('GIT_CONFLICT', '还有未解决的冲突');
    }
    if (!status.changes.some((change) => change.staged)) {
      throw new AppError('GIT_NOTHING_STAGED', '没有已暂存的更改');
    }
    if (amend && !(await this.hasHead())) {
      throw new AppError('GIT_NO_HEAD', '还没有提交可以修改');
    }
    const identity = await this.identity();
    if (!identity.name || !identity.email) {
      throw new AppError('GIT_IDENTITY', '请先在设置中填写 Git 用户名和邮箱');
    }
    await runGit(this.root, amend ? ['commit', '--amend', '-m', text] : ['commit', '-m', text]);
    const hash = (await runGit(this.root, ['rev-parse', 'HEAD'], { readOnly: true })).stdout.trim();
    const subject = (
      await runGit(this.root, ['log', '-1', '--pretty=%s'], { readOnly: true })
    ).stdout.trim();
    return { hash, subject };
  }

  async push(): Promise<GitStatusData> {
    const root = this.root;
    if (!(await this.findRepoRoot(root))) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    await runGit(root, ['push'], { timeout: 120_000 });
    return this.status(root);
  }

  async pull(): Promise<GitStatusData> {
    const root = this.root;
    if (!(await this.findRepoRoot(root))) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    await runGit(root, ['pull', '--no-rebase', '--no-edit'], { timeout: 120_000 });
    return this.status(root);
  }

  fetchRemote(): Promise<GitStatusData> {
    if (this.remoteFetch) {
      return this.remoteFetch.task;
    }
    const controller = new AbortController();
    const task = this.runRemoteFetch(this.root, controller.signal).finally(() => {
      if (this.remoteFetch?.controller === controller) {
        this.remoteFetch = null;
      }
    });
    this.remoteFetch = { controller, task };
    return task;
  }

  private cancelRemoteFetch(): void {
    this.remoteFetch?.controller.abort();
    this.remoteFetch = null;
  }

  private async runRemoteFetch(root: string, signal: AbortSignal): Promise<GitStatusData> {
    if (!(await this.findRepoRoot(root, signal))) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    signal.throwIfAborted();
    await runGit(root, ['fetch', '--prune', '--quiet'], { signal, timeout: 30_000 });
    signal.throwIfAborted();
    return this.status(root, signal);
  }

  async fileDiff(path: string, staged: boolean): Promise<GitDiff> {
    const safe = isSafeGitPath(path);
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    const status = await this.status();
    const change = status.changes.find((item) => item.path === safe);
    if (change?.kind === 'untracked') {
      const filePath = join(this.root, ...safe.split('/'));
      const info = await stat(filePath);
      if (info.size > MAX_DIFF_BYTES) {
        return { text: '文件过大, 请在编辑器中打开查看', truncated: true };
      }
      const buffer = await readFile(filePath);
      if (buffer.subarray(0, 8192).includes(0)) {
        return { text: '二进制文件, 无法显示差异', truncated: false };
      }
      const content = buffer.toString('utf8');
      const lines = content.split(/\r?\n/);
      if (lines.length > 0 && lines[lines.length - 1] === '') {
        lines.pop();
      }
      const body = lines.map((line) => `+${line}`).join('\n');
      const text = `diff --git a/${safe} b/${safe}\nnew file mode 100644\n--- /dev/null\n+++ b/${safe}\n@@ -0,0 +1,${lines.length} @@\n${body}`;
      return tail(text);
    }
    const args = ['diff', '--no-color'];
    if (staged) {
      args.push('--cached');
    }
    args.push('--', safe);
    const result = await runGit(this.root, args, { readOnly: true });
    if (!result.stdout.trim()) {
      return { text: '没有可见的差异', truncated: false };
    }
    return tail(result.stdout);
  }

  async commitDiff(hash: string): Promise<GitDiff> {
    if (!/^[0-9a-f]{4,64}$/i.test(hash)) {
      throw new AppError('GIT_REVISION', '提交哈希无效');
    }
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    const result = await runGit(
      this.root,
      [
        'show',
        '--no-color',
        '--format=commit %H%nAuthor: %an <%ae>%nDate: %ad%n%n    %s%n',
        '--date=iso-strict',
        '--stat',
        '--patch',
        '--decorate=short',
        hash
      ],
      { readOnly: true }
    );
    return tail(result.stdout);
  }

  private async validateBranchName(nameInput: string): Promise<string> {
    const name = nameInput.trim();
    if (!name) {
      throw new AppError('BRANCH_NAME_EMPTY', '分支名不能为空');
    }
    if (name.startsWith('-')) {
      throw new AppError('BRANCH_NAME_INVALID', '分支名不能以短横线开头');
    }
    const check = await runGit(this.root, ['check-ref-format', '--branch', name], {
      allowFailure: true,
      readOnly: true
    });
    if (!check.ok) {
      throw new AppError('BRANCH_NAME_INVALID', '分支名不符合 Git 规则');
    }
    return name;
  }

  private validateHash(hashInput: string): string {
    const hash = hashInput.trim();
    if (!/^[0-9a-f]{4,64}$/i.test(hash)) {
      throw new AppError('GIT_REVISION', '提交哈希无效');
    }
    return hash;
  }

  private async requireCommit(hash: string): Promise<void> {
    const result = await runGit(this.root, ['rev-parse', '--verify', `${hash}^{commit}`], {
      allowFailure: true,
      readOnly: true
    });
    if (!result.ok) {
      throw new AppError('GIT_REVISION', '找不到这个提交');
    }
  }

  private async requireIdentity(): Promise<void> {
    const identity = await this.identity();
    if (!identity.name || !identity.email) {
      throw new AppError('GIT_IDENTITY', '请先在设置中填写 Git 用户名和邮箱');
    }
  }

  async createBranch(nameInput: string): Promise<GitStatusData> {
    const name = await this.validateBranchName(nameInput);
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    await runGit(this.root, ['switch', '-c', name]);
    return this.status();
  }

  async createBranchAt(nameInput: string, startPoint: string): Promise<GitStatusData> {
    const name = await this.validateBranchName(nameInput);
    const hash = this.validateHash(startPoint);
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    await this.requireCommit(hash);
    await runGit(this.root, ['switch', '-c', name, hash]);
    return this.status();
  }

  async checkoutBranch(nameInput: string): Promise<GitStatusData> {
    const name = nameInput.trim();
    if (!name) {
      throw new AppError('BRANCH_NAME_EMPTY', '分支名不能为空');
    }
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    const exists = await runGit(this.root, ['rev-parse', '--verify', `refs/heads/${name}`], {
      allowFailure: true,
      readOnly: true
    });
    if (!exists.ok) {
      throw new AppError('BRANCH_NOT_FOUND', '找不到这个分支');
    }
    await runGit(this.root, ['switch', name]);
    return this.status();
  }

  async checkoutCommit(hashInput: string): Promise<GitStatusData> {
    const hash = this.validateHash(hashInput);
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    await this.requireCommit(hash);
    await runGit(this.root, ['switch', '--detach', hash]);
    return this.status();
  }

  async tagCommit(hashInput: string, nameInput: string): Promise<GitStatusData> {
    const hash = this.validateHash(hashInput);
    const name = nameInput.trim();
    if (!name) {
      throw new AppError('TAG_NAME_EMPTY', '标签名不能为空');
    }
    if (name.startsWith('-')) {
      throw new AppError('TAG_NAME_INVALID', '标签名不能以短横线开头');
    }
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    await this.requireCommit(hash);
    const check = await runGit(
      this.root,
      ['check-ref-format', `refs/tags/${name}`],
      { allowFailure: true, readOnly: true }
    );
    if (!check.ok) {
      throw new AppError('TAG_NAME_INVALID', '标签名不符合 Git 规则');
    }
    await runGit(this.root, ['tag', name, hash]);
    return this.status();
  }

  async cherryPick(hashInput: string): Promise<GitStatusData> {
    const hash = this.validateHash(hashInput);
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    await this.requireCommit(hash);
    await this.requireIdentity();
    await runGit(this.root, ['cherry-pick', hash]);
    return this.status();
  }

  async revert(hashInput: string): Promise<GitStatusData> {
    const hash = this.validateHash(hashInput);
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '这个目录还不是 Git 仓库');
    }
    await this.requireCommit(hash);
    await this.requireIdentity();
    await runGit(this.root, ['revert', '--no-edit', hash]);
    return this.status();
  }

  async init(): Promise<GitStatusData> {
    const existing = await this.findRepoRoot();
    if (existing) {
      return this.status();
    }
    const initialized = await runGit(this.root, ['init', '-b', 'main'], {
      allowFailure: true
    });
    if (!initialized.ok) {
      await runGit(this.root, ['init']);
    }
    return this.status();
  }

  async identity(): Promise<GitIdentity> {
    const readConfig = async (scope: '--local' | '--global', key: string): Promise<string | null> => {
      const result = await runGit(this.root, ['config', scope, '--get', key], {
        allowFailure: true,
        readOnly: true
      });
      if (!result.ok) {
        return null;
      }
      const value = result.stdout.trim();
      return value || null;
    };

    const localName = await readConfig('--local', 'user.name');
    const localEmail = await readConfig('--local', 'user.email');
    const globalName = localName ? null : await readConfig('--global', 'user.name');
    const globalEmail = localEmail ? null : await readConfig('--global', 'user.email');

    return {
      name: localName ?? globalName,
      email: localEmail ?? globalEmail,
      nameSource: localName ? 'local' : globalName ? 'global' : 'none',
      emailSource: localEmail ? 'local' : globalEmail ? 'global' : 'none'
    };
  }

  async setIdentity(nameInput: string, emailInput: string): Promise<GitIdentity> {
    const name = nameInput.trim();
    const email = emailInput.trim();
    if (!name) {
      throw new AppError('GIT_IDENTITY_NAME', 'Git 用户名不能为空');
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError('GIT_IDENTITY_EMAIL', 'Git 邮箱格式无效');
    }
    if (!(await this.findRepoRoot())) {
      throw new AppError('GIT_NOT_REPO', '请先初始化 Git 仓库');
    }
    await runGit(this.root, ['config', '--local', 'user.name', name]);
    await runGit(this.root, ['config', '--local', 'user.email', email]);
    return this.identity();
  }

  async initializeWorldCommit(): Promise<void> {
    if (!(await this.findRepoRoot())) {
      return;
    }
    const identity = await this.identity();
    if (!identity.name || !identity.email) {
      return;
    }
    await runGit(this.root, ['add', '-A', '--', '.']);
    const status = await this.status();
    if (!status.changes.some((change) => change.staged)) {
      return;
    }
    await runGit(this.root, ['commit', '-m', '初始化世界']);
  }

  async version(): Promise<string | null> {
    const result = await runGit(this.rootPath ?? process.cwd(), ['--version'], {
      allowFailure: true,
      readOnly: true
    });
    return result.ok ? result.stdout.trim() : null;
  }
}

export function isPathInsideRoot(root: string, path: string): boolean {
  const rel = relative(root, path);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}
