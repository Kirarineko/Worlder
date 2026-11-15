import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  trashItem: vi.fn(async (path: string) => {
    const { rm } = await import('node:fs/promises');
    await rm(path, { recursive: true, force: true });
  }),
  openPath: vi.fn(async () => ''),
  showItemInFolder: vi.fn()
}));

vi.mock('electron', () => ({
  shell: {
    trashItem: mocks.trashItem,
    openPath: mocks.openPath,
    showItemInFolder: mocks.showItemInFolder
  }
}));

import { WorldService } from '../src/main/world';

const dirs: string[] = [];

async function makeRoot(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'worlder-world-'));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  vi.clearAllMocks();
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('WorldService', () => {
  it('creates and opens a world with the basic section', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    const info = await service.create(root);

    expect(info.sections).toHaveLength(1);
    expect(info.sections[0]).toMatchObject({
      id: 'sec_basic',
      preset: 'basic',
      title: '基础',
      path: '基础',
      implemented: true
    });
    expect(info.sections[0]?.entryCount).toBe(1);

    const reopened = new WorldService();
    const reopenedInfo = await reopened.open(root);
    expect(reopenedInfo.title).toBe(info.title);
  });

  it('lists, reads, writes, renames and deletes files', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    const tree = await service.listTree('sec_basic');
    expect(tree.some((node) => node.name === '欢迎.md')).toBe(true);

    const created = await service.createEntry({
      parentPath: '基础',
      name: '新文档.md',
      kind: 'file'
    });
    expect(created.path).toBe('基础/新文档.md');

    await service.writeFile(created.path, '---\ntitle: 新文档\n---\n\n正文\n');
    const read = await service.readFile(created.path);
    expect(read.kind).toBe('text');
    expect(read.content).toContain('正文');

    const renamed = await service.renameEntry({ path: created.path, name: '改名.md' });
    expect(renamed.path).toBe('基础/改名.md');
    expect((await service.listTree('sec_basic')).some((node) => node.name === '改名.md')).toBe(true);

    await service.deleteEntry(renamed.path);
    expect(mocks.trashItem).toHaveBeenCalled();
    expect((await service.listTree('sec_basic')).some((node) => node.name === '改名.md')).toBe(false);
  });

  it('searches across section files', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);
    await service.createEntry({ parentPath: '基础', name: '地理.md', kind: 'file' });
    await service.writeFile('基础/地理.md', '# 星月湾\n\n海湾深处的港口。\n');

    const result = await service.search('港口');
    expect(result.matches.length).toBeGreaterThan(0);
    expect(result.matches[0]?.path).toBe('基础/地理.md');
    expect(result.matches[0]?.line).toBe(3);
  });

  it('updates world and section titles without moving files', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    const titled = await service.updateTitle('新的世界名');
    expect(titled.title).toBe('新的世界名');
    const section = await service.updateSectionTitle('sec_basic', '设定');
    expect(section.sections[0]?.title).toBe('设定');
    expect(section.sections[0]?.path).toBe('基础');

    const reopened = new WorldService();
    const info = await reopened.open(root);
    expect(info.title).toBe('新的世界名');
    expect(info.sections[0]?.title).toBe('设定');
  });

  it('rejects paths outside the world or outside sections', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    await expect(service.readFile('../outside.md')).rejects.toThrow();
    await expect(service.readFile('worlder.json')).rejects.toThrow();
    await expect(
      service.createEntry({ parentPath: '基础', name: '../escape.md', kind: 'file' })
    ).rejects.toThrow();
  });

  it('rejects a non-empty directory and an empty directory without a config', async () => {
    const nonEmpty = await makeRoot();
    await writeFile(join(nonEmpty, 'file.txt'), 'content', 'utf8');
    await expect(new WorldService().create(nonEmpty)).rejects.toThrow();

    const empty = await makeRoot();
    await expect(new WorldService().open(empty)).rejects.toThrow();
  });

  it('rejects invalid world configs', async () => {
    const root = await makeRoot();
    await writeFile(
      join(root, 'worlder.json'),
      JSON.stringify({ schemaVersion: 2, title: 'x', sections: [] }),
      'utf8'
    );
    await expect(new WorldService().open(root)).rejects.toThrow();
  });
});