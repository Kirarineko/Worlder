import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { discoverAgentsFiles } from '../src/main/assistant/instructions';

let root = '';

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'worlder-agents-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('AGENTS.md discovery', () => {
  it('loads root and nested files while skipping tool directories', async () => {
    await writeFile(join(root, 'AGENTS.md'), '# Root');
    await mkdir(join(root, '角色'), { recursive: true });
    await writeFile(join(root, '角色', 'AGENTS.md'), '# Character');
    await mkdir(join(root, 'node_modules', 'pkg'), { recursive: true });
    await writeFile(join(root, 'node_modules', 'pkg', 'AGENTS.md'), '# Skip');
    await mkdir(join(root, '.git'), { recursive: true });
    await writeFile(join(root, '.git', 'AGENTS.md'), '# Skip');
    await mkdir(join(root, '.opencode'), { recursive: true });
    await writeFile(join(root, '.opencode', 'AGENTS.md'), '# Skip');

    const files = await discoverAgentsFiles(root);
    expect(files).toEqual([
      join(root, 'AGENTS.md'),
      join(root, '角色', 'AGENTS.md')
    ]);
  });
});