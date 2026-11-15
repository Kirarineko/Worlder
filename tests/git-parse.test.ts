import { describe, expect, it } from 'vitest';
import { parseGitBranches, parseGitLog, parseGitStatus } from '../src/shared/git';

describe('parseGitStatus', () => {
  it('parses branch headers and change records', () => {
    const output = [
      '# branch.oid 0123456789abcdef',
      '# branch.head main',
      '# branch.upstream origin/main',
      '# branch.ab +2 -1',
      '1 .M N... 100644 100644 100644 aaaa bbbb src/file.ts',
      '2 R. N... 100644 100644 100644 aaaa bbbb R100 renamed.md',
      'old.md',
      '? new.txt',
      'u UU N... 100644 100644 100644 100644 aaaa bbbb cccc conflict.md',
      ''
    ].join('\0');

    const status = parseGitStatus(output);
    expect(status.isRepo).toBe(true);
    expect(status.branch).toBe('main');
    expect(status.upstream).toBe('origin/main');
    expect(status.ahead).toBe(2);
    expect(status.behind).toBe(1);
    expect(status.changes).toHaveLength(4);

    const modified = status.changes.find((change) => change.path === 'src/file.ts');
    expect(modified?.staged).toBe(false);
    expect(modified?.unstaged).toBe(true);
    expect(modified?.kind).toBe('modified');

    const renamed = status.changes.find((change) => change.path === 'renamed.md');
    expect(renamed?.originalPath).toBe('old.md');
    expect(renamed?.staged).toBe(true);
    expect(renamed?.kind).toBe('renamed');

    const untracked = status.changes.find((change) => change.path === 'new.txt');
    expect(untracked?.kind).toBe('untracked');
    expect(untracked?.unstaged).toBe(true);

    expect(status.conflictCount).toBe(1);
    expect(status.changes.find((change) => change.path === 'conflict.md')?.kind).toBe('conflicted');
  });

  it('handles paths with spaces and an initial branch', () => {
    const output = [
      '# branch.oid (initial)',
      '# branch.head master',
      '1 A. N... 000000 100644 100644 0000 aaaa file with spaces.md',
      ''
    ].join('\0');
    const status = parseGitStatus(output);
    expect(status.oid).toBeNull();
    expect(status.branch).toBe('master');
    expect(status.changes[0]?.path).toBe('file with spaces.md');
    expect(status.changes[0]?.kind).toBe('added');
    expect(status.changes[0]?.staged).toBe(true);
  });

  it('marks a detached head', () => {
    const status = parseGitStatus('# branch.oid abc123\0# branch.head (detached)\0');
    expect(status.detached).toBe(true);
    expect(status.branch).toBeNull();
  });
});

describe('parseGitLog', () => {
  it('parses commits and decorations', () => {
    const output = [
      'aaa1111',
      'bbb2222',
      'Alice',
      'alice@example.com',
      '2026-11-15T10:00:00+08:00',
      'HEAD -> main, tag: v1',
      'Initial commit',
      '\nbbb2222',
      '',
      'Bob',
      'bob@example.com',
      '2026-11-14T10:00:00+08:00',
      '',
      'Root',
      ''
    ].join('\0');

    const commits = parseGitLog(output);
    expect(commits).toHaveLength(2);
    expect(commits[0]?.hash).toBe('aaa1111');
    expect(commits[0]?.parents).toEqual(['bbb2222']);
    expect(commits[1]?.hash).toBe('bbb2222');
    expect(commits[0]?.refs).toEqual([
      { name: 'HEAD', kind: 'head' },
      { name: 'main', kind: 'branch' },
      { name: 'v1', kind: 'tag' }
    ]);
    expect(commits[1]?.parents).toEqual([]);
  });
});

describe('parseGitBranches', () => {
  it('parses branch rows', () => {
    const branches = parseGitBranches(
      ['main\tabc123\t origin/main\t*', 'feature\tabc456\t\t '].join('\n')
    );
    expect(branches).toHaveLength(2);
    expect(branches[0]).toMatchObject({ name: 'main', current: true });
    expect(branches[0]?.upstream).toBe('origin/main');
    expect(branches[1]).toMatchObject({ name: 'feature', current: false });
  });
});