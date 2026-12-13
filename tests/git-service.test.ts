import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GitService } from '../src/main/git';

const repos: string[] = [];

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true }).trim();
}

async function createRepo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'worlder-git-'));
  repos.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test User');
  git(dir, 'config', 'user.email', 'test@example.com');
  await writeFile(join(dir, 'a.md'), '# One\n', 'utf8');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  return dir;
}

afterEach(async () => {
  await Promise.all(
    repos.splice(0).map((repo) => rm(repo, { recursive: true, force: true }))
  );
});

describe('GitService', () => {
  it('reads status, stages, commits, logs and diffs', async () => {
    const dir = await createRepo();
    const service = new GitService();
    service.setRoot(dir);

    const initial = await service.status();
    expect(initial.isRepo).toBe(true);
    expect(initial.branch).toBe('main');
    expect(initial.changes).toHaveLength(0);

    await writeFile(join(dir, 'note.md'), '# Note\n', 'utf8');
    const afterWrite = await service.status();
    expect(afterWrite.changes.find((change) => change.path === 'note.md')?.kind).toBe('untracked');

    const staged = await service.stage(['note.md']);
    expect(staged.changes.find((change) => change.path === 'note.md')?.staged).toBe(true);

    const commit = await service.commit('Add note', false);
    expect(commit.hash).toMatch(/^[0-9a-f]{40}$/);

    const log = await service.log(10);
    expect(log.length).toBe(2);
    expect(log[0]?.subject).toBe('Add note');
    expect(log[0]?.parents).toEqual([log[1]?.hash]);

    const diff = await service.commitDiff(commit.hash);
    expect(diff.text).toContain('+');
    expect(diff.text).toContain('note.md');

    const branches = await service.branches();
    expect(branches.find((branch) => branch.name === 'main')?.current).toBe(true);
  });

  it('shows working tree diffs and discards untracked and staged files', async () => {
    const dir = await createRepo();
    const service = new GitService();
    service.setRoot(dir);

    await writeFile(join(dir, 'a.md'), '# One\n\nSecond\n', 'utf8');
    const diff = await service.fileDiff('a.md', false);
    expect(diff.text).toContain('+Second');

    await writeFile(join(dir, 'temp.md'), 'temp\n', 'utf8');
    await writeFile(join(dir, 'staged.md'), 'staged\n', 'utf8');
    await service.stage(['staged.md']);
    const discarded = await service.discard(['a.md', 'temp.md', 'staged.md']);
    expect(discarded.changes.find((change) => change.path === 'a.md')).toBeUndefined();
    expect(discarded.changes.find((change) => change.path === 'temp.md')).toBeUndefined();
    expect(discarded.changes.find((change) => change.path === 'staged.md')).toBeUndefined();
  });

  it('creates and switches branches without reporting stale changes', async () => {
    const dir = await createRepo();
    const service = new GitService();
    service.setRoot(dir);

    const feature = await service.createBranch('feature/test');
    expect(feature.branch).toBe('feature/test');
    expect(feature.changes).toHaveLength(0);

    const main = await service.checkoutBranch('main');
    expect(main.branch).toBe('main');
    expect(main.changes).toHaveLength(0);
  });

  it('tags commits and creates branches from a commit', async () => {
    const dir = await createRepo();
    const service = new GitService();
    service.setRoot(dir);
    const log = await service.log(10);
    const initial = log[log.length - 1]?.hash;
    expect(initial).toBeTruthy();

    await service.tagCommit(initial as string, 'v-test');
    expect(git(dir, 'tag', '--list', 'v-test')).toBe('v-test');

    const status = await service.createBranchAt('from-initial', initial as string);
    expect(status.branch).toBe('from-initial');
    expect(status.changes).toHaveLength(0);
  });

  it('checks out a commit in detached head mode', async () => {
    const dir = await createRepo();
    const service = new GitService();
    service.setRoot(dir);
    const log = await service.log(10);
    const initial = log[log.length - 1]?.hash;
    expect(initial).toBeTruthy();

    const status = await service.checkoutCommit(initial as string);
    expect(status.detached).toBe(true);
    expect(status.branch).toBeNull();
    expect(status.oid).toBe(initial);
  });

  it('keeps non-ASCII paths readable in diffs', async () => {
    const dir = await createRepo();
    const service = new GitService();
    service.setRoot(dir);

    await writeFile(join(dir, '中文.md'), '# 中文\n', 'utf8');
    await service.stage(['中文.md']);
    const commit = await service.commit('加入中文文档', false);
    const diff = await service.commitDiff(commit.hash);

    expect(diff.text).toContain('中文.md');
    expect(diff.text).not.toContain('\\345');
  });

  it('initializes a repository when needed', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'worlder-git-init-'));
    repos.push(dir);

    const service = new GitService();
    service.setRoot(dir);
    const status = await service.init();

    expect(status.isRepo).toBe(true);
    expect(status.branch).toBe('main');
  });

  it('creates the initial world commit when identity is configured', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'worlder-git-world-'));
    repos.push(dir);
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test User');
    git(dir, 'config', 'user.email', 'test@example.com');
    await writeFile(join(dir, 'worlder.json'), '{"schemaVersion":1}\n', 'utf8');
    await writeFile(join(dir, 'README.md'), '# World\n', 'utf8');

    const service = new GitService();
    service.setRoot(dir);
    await service.initializeWorldCommit();

    const log = await service.log(10);
    expect(log).toHaveLength(1);
    expect(log[0]?.subject).toBe('初始化世界');
    const status = await service.status();
    expect(status.changes).toHaveLength(0);
  });

  it('pushes and pulls through a remote', async () => {
    const dir = await createRepo();
    const remote = await mkdtemp(join(tmpdir(), 'worlder-git-remote-'));
    const other = await mkdtemp(join(tmpdir(), 'worlder-git-other-'));
    repos.push(remote, other);
    git(remote, 'init', '--bare', '-q');
    git(dir, 'remote', 'add', 'origin', remote);
    git(dir, 'push', '-u', 'origin', 'main', '-q');
    git(remote, 'symbolic-ref', 'HEAD', 'refs/heads/main');

    const service = new GitService();
    service.setRoot(dir);
    expect((await service.status()).upstream).toBe('origin/main');
    expect((await service.push()).ahead).toBe(0);

    git(other, 'clone', '-q', remote, '.');
    git(other, 'config', 'user.name', 'Remote User');
    git(other, 'config', 'user.email', 'remote@example.com');
    await writeFile(join(other, 'remote.md'), '# Remote\n', 'utf8');
    git(other, 'add', '-A');
    git(other, 'commit', '-q', '-m', 'Remote change');
    git(other, 'push', '-q');

    const fetching = service.fetchRemote();
    expect(service.fetchRemote()).toBe(fetching);
    const fetched = await fetching;
    expect(fetched.behind).toBe(1);

    const pulled = await service.pull();
    expect(pulled.upstream).toBe('origin/main');
    expect(pulled.behind).toBe(0);

    await writeFile(join(dir, 'local.md'), '# Local\n', 'utf8');
    await service.stage(['local.md']);
    await service.commit('Local change', false);
    expect((await service.push()).ahead).toBe(0);
  });

  it('cancels a fetch when its world closes', async () => {
    const dir = await createRepo();
    const service = new GitService();
    service.setRoot(dir);

    const pending = expect(service.fetchRemote()).rejects.toMatchObject({ code: 'GIT_CANCELLED' });
    service.clear();
    await pending;
  });

  it('stores a local identity', async () => {
    const dir = await createRepo();
    const service = new GitService();
    service.setRoot(dir);

    const identity = await service.identity();
    expect(identity.name).toBe('Test User');
    expect(identity.nameSource).toBe('local');

    const updated = await service.setIdentity('Writer', 'writer@example.com');
    expect(updated).toMatchObject({
      name: 'Writer',
      email: 'writer@example.com',
      nameSource: 'local',
      emailSource: 'local'
    });
  });
});
