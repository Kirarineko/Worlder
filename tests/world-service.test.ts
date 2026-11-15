import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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
  it('creates and opens a world with basic, character and city sections', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    const info = await service.create(root);

    expect(info.sections).toHaveLength(3);
    expect(info.sections[0]).toMatchObject({
      id: 'sec_basic',
      preset: 'basic',
      title: '基础',
      path: '基础',
      implemented: true
    });
    expect(info.sections[0]?.entryCount).toBe(1);
    expect(info.sections[1]).toMatchObject({
      id: 'sec_character',
      preset: 'character',
      title: '角色',
      path: 'Character',
      baseFile: '基础档案.md',
      implemented: true,
      entryCount: 0
    });
    expect(info.sections[2]).toMatchObject({
      id: 'sec_city',
      preset: 'city',
      title: '城市',
      path: 'City',
      implemented: true,
      entryCount: 0
    });

    const reopened = new WorldService();
    const reopenedInfo = await reopened.open(root);
    expect(reopenedInfo.title).toBe(info.title);
    expect(reopenedInfo.sections).toHaveLength(3);
  });

  it('creates and lists character and city card entries', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    const character = await service.createSectionEntry({
      sectionId: 'sec_character',
      name: '浅紫'
    });
    expect(character.path).toBe('Character/浅紫');
    const characterText = await readFile(join(root, 'Character', '浅紫', '基础档案.md'), 'utf8');
    expect(characterText).toContain('type: character');
    expect(characterText).toContain('name: 浅紫');

    await service.writeFile(
      character.basePath,
      [
        '---',
        'id: 01JCHARACTER000000000000000',
        'type: character',
        'name: 浅紫',
        'gender: 女性',
        'age: 18',
        'birthday: { calendar: 承明历, year: "62", month: 11, day: 6 }',
        'hometown: 星月湾',
        'location: 星月湾',
        'factions: [主角团]',
        'tagline: 银白狐耳的魔法少女',
        'avatar: 立绘.png',
        'aliases: [小狐狸]',
        '---',
        '',
        '# 浅紫',
        ''
      ].join('\n')
    );
    await writeFile(
      join(root, 'Character', '浅紫', '立绘.png'),
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lK3Q6wAAAABJRU5ErkJggg==',
        'base64'
      )
    );

    const city = await service.createSectionEntry({
      sectionId: 'sec_city',
      name: '星月湾'
    });
    const cityText = await readFile(join(root, 'City', '星月湾', '基础档案.md'), 'utf8');
    expect(cityText).toContain('type: city');
    expect(cityText).toContain('name: 星月湾');

    const characters = await service.listSectionEntries('sec_character');
    expect(characters).toHaveLength(1);
    expect(characters[0]).toMatchObject({
      path: 'Character/浅紫',
      basePath: character.basePath,
      baseExists: true,
      name: '浅紫',
      error: null,
      avatarPath: 'Character/浅紫/立绘.png'
    });
    expect(characters[0]?.data).toMatchObject({ age: 18, tagline: '银白狐耳的魔法少女' });

    const cities = await service.listSectionEntries('sec_city');
    expect(cities).toHaveLength(1);
    expect(cities[0]).toMatchObject({
      path: 'City/星月湾',
      basePath: city.basePath,
      name: '星月湾',
      error: null
    });

    const info = await service.info();
    expect(info.sections.find((item) => item.preset === 'character')?.entryCount).toBe(1);
    expect(info.sections.find((item) => item.preset === 'city')?.entryCount).toBe(1);

    await expect(
      service.createSectionEntry({ sectionId: 'sec_basic', name: '错误条目' })
    ).rejects.toThrow();
  });

  it('reports missing and invalid base files without hiding entries', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    await mkdir(join(root, 'Character', '缺档案'));
    const broken = await service.createSectionEntry({
      sectionId: 'sec_character',
      name: '坏档案'
    });
    await service.writeFile(broken.basePath, '---\nname: [unclosed\n---\nBody\n');

    const entries = await service.listSectionEntries('sec_character');
    expect(entries.find((entry) => entry.dirName === '缺档案')?.error).toBe('基础档案缺失');
    expect(entries.find((entry) => entry.dirName === '坏档案')?.error).toBeTruthy();
  });

  it('adds missing character and city sections when opening an older world', async () => {
    const root = await makeRoot();
    await mkdir(join(root, '基础'));
    await writeFile(
      join(root, 'worlder.json'),
      JSON.stringify({
        schemaVersion: 1,
        title: '旧世界',
        sections: [
          { id: 'sec_basic', preset: 'basic', title: '基础', path: '基础', order: 0 }
        ]
      }),
      'utf8'
    );

    const info = await new WorldService().open(root);
    expect(info.sections.map((section) => section.preset)).toEqual([
      'basic',
      'character',
      'city'
    ]);
    expect(info.sections.find((item) => item.preset === 'character')?.exists).toBe(true);
    expect(info.sections.find((item) => item.preset === 'city')?.exists).toBe(true);

    const raw = JSON.parse(await readFile(join(root, 'worlder.json'), 'utf8')) as {
      sections: Array<{ preset: string }>;
    };
    expect(raw.sections.map((section) => section.preset)).toEqual([
      'basic',
      'character',
      'city'
    ]);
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