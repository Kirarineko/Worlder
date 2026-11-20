import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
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
  it('creates and opens a world with basic, character, city and history sections', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    const info = await service.create(root);

    expect(info.sections).toHaveLength(4);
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
    expect(info.sections[3]).toMatchObject({
      id: 'sec_history',
      preset: 'history',
      title: '历史',
      path: 'history',
      calendar: 'date.json',
      implemented: true,
      entryCount: 0
    });
    expect(existsSync(join(root, 'history', '元年前'))).toBe(true);
    expect(existsSync(join(root, 'history', '元年后'))).toBe(true);
    expect(existsSync(join(root, 'history', '未来'))).toBe(true);
    expect(existsSync(join(root, 'history', '未知'))).toBe(true);
    expect(existsSync(join(root, 'history', 'date.json'))).toBe(true);

    const reopened = new WorldService();
    const reopenedInfo = await reopened.open(root);
    expect(reopenedInfo.title).toBe(info.title);
    expect(reopenedInfo.sections).toHaveLength(4);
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

  it('lists legacy history files and creates new event folders', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    await mkdir(join(root, 'history', '元年前', '沉渊战争'), { recursive: true });
    await mkdir(join(root, 'history', '未知', '数字生命'), { recursive: true });
    await writeFile(
      join(root, 'history', '元年前', '0004_沉渊战争.md'),
      '# 沉渊战争\n\n> 没有前线的战争。\n',
      'utf8'
    );
    await writeFile(
      join(root, 'history', '元年前', '沉渊战争', '0003_北境裂谷.md'),
      '# 北境裂谷\n\n> 双方隔着裂谷相持。\n',
      'utf8'
    );
    await writeFile(
      join(root, 'history', '元年后', '001_肃清纪.md'),
      '# 肃清纪\n\n> 恐惧没有结束。\n',
      'utf8'
    );
    await writeFile(
      join(root, 'history', '未知', '数字生命', '总览.md'),
      '# 数字生命\n',
      'utf8'
    );

    const snapshot = await service.listHistoryEvents('sec_history');
    expect(snapshot.calendarName).toBe('世界历');
    expect(snapshot.calendarError).toBeNull();
    expect(snapshot.events).toHaveLength(4);
    const war = snapshot.events.find((event) => event.title === '沉渊战争');
    const child = snapshot.events.find((event) => event.title === '北境裂谷');
    const unknown = snapshot.events.find((event) => event.title === '数字生命');
    expect(war).toMatchObject({
      era: 'before',
      summary: '没有前线的战争。',
      childCount: 1
    });
    expect(war?.start?.year).toBe(-4);
    expect(child).toMatchObject({ era: 'before', parentTitle: '沉渊战争' });
    expect(child?.start?.year).toBe(-3);
    expect(child?.parentPath).toBe(war?.path);
    expect(unknown).toMatchObject({ era: 'unknown', start: null });

    const created = await service.createHistoryEvent({
      sectionId: 'sec_history',
      title: '新事件',
      era: 'after',
      start: { year: 5, month: 2, day: 3 }
    });
    expect(created.path).toBe('history/元年后/新事件/总览.md');
    const text = await readFile(
      join(root, 'history', '元年后', '新事件', '总览.md'),
      'utf8'
    );
    expect(text).toContain('type: history-event');
    expect(text).toContain('title: 新事件');
    expect(text).toContain('year: "5"');

    const updated = await service.listHistoryEvents('sec_history');
    const added = updated.events.find((event) => event.title === '新事件');
    expect(added?.start).toMatchObject({ year: 5, month: 2, day: 3 });
    expect((await service.info()).sections.find((item) => item.preset === 'history')?.entryCount).toBe(5);

    const largeCreated = await service.createHistoryEvent({
      sectionId: 'sec_history',
      title: '大型事件',
      era: 'after',
      start: { year: 8, month: null, day: null },
      large: true
    });
    const largeText = await readFile(
      join(root, 'history', '元年后', '大型事件', '总览.md'),
      'utf8'
    );
    expect(largeText).toContain('large: true');
    const largeSnapshot = await service.listHistoryEvents('sec_history');
    const largeEvent = largeSnapshot.events.find((event) => event.title === '大型事件');
    expect(largeEvent?.large).toBe(true);

    const childCreated = await service.createHistoryEvent({
      sectionId: 'sec_history',
      title: '子事件',
      era: 'after',
      start: { year: 9, month: null, day: null },
      parentPath: largeCreated.path,
      parentId: largeEvent?.id ?? largeEvent?.title ?? null
    });
    expect(childCreated.path).toBe('history/元年后/大型事件/子事件/总览.md');
    const withChild = await service.listHistoryEvents('sec_history');
    const parent = withChild.events.find((event) => event.title === '大型事件');
    const childEvent = withChild.events.find((event) => event.title === '子事件');
    expect(parent?.childCount).toBe(1);
    expect(childEvent?.parentPath).toBe(largeCreated.path);
  });

  it('keeps an existing calendar file when opening an older world', async () => {
    const root = await makeRoot();
    await mkdir(join(root, '基础'));
    await mkdir(join(root, 'history'));
    await writeFile(
      join(root, 'history', 'date.json'),
      JSON.stringify({ name: '旧历', calendar: { months: [{ name: '一月', days: 30 }] } }),
      'utf8'
    );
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
    expect(info.sections.find((item) => item.preset === 'history')?.path).toBe('history');
    const text = await readFile(join(root, 'history', 'date.json'), 'utf8');
    expect(text).toContain('旧历');
    expect(existsSync(join(root, 'history', '元年前'))).toBe(true);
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

  it('adds missing character, city and history sections when opening an older world', async () => {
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
      'city',
      'history'
    ]);
    expect(info.sections.find((item) => item.preset === 'character')?.exists).toBe(true);
    expect(info.sections.find((item) => item.preset === 'city')?.exists).toBe(true);
    expect(info.sections.find((item) => item.preset === 'history')?.exists).toBe(true);
    expect(existsSync(join(root, 'history', '元年前'))).toBe(true);
    expect(existsSync(join(root, 'history', 'date.json'))).toBe(true);

    const raw = JSON.parse(await readFile(join(root, 'worlder.json'), 'utf8')) as {
      sections: Array<{ preset: string }>;
    };
    expect(raw.sections.map((section) => section.preset)).toEqual([
      'basic',
      'character',
      'city',
      'history'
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