import { afterEach, describe, expect, it } from 'vitest';
import { detectGit, setGitExecutable } from '../src/main/git';

afterEach(() => {
  setGitExecutable('git');
});

describe('detectGit', () => {
  it('finds git automatically', async () => {
    const info = await detectGit('');
    expect(info.executable).toBeTruthy();
    expect(info.version).toMatch(/^git version/i);
  });

  it('keeps a configured executable when it cannot run', async () => {
    const info = await detectGit('worlder-missing-git-binary');
    expect(info.executable).toBe('worlder-missing-git-binary');
    expect(info.version).toBeNull();
  });
});