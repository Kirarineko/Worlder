import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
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
import { Workspace } from '../src/main/workspace';

const dirs: string[] = [];
const PNG_1X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2ZQAAAABJRU5ErkJggg==';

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
  it('cancels old searches when a new search starts or the world closes', async () => {
    const root = await makeRoot();
    const workspace = new Workspace();
    await workspace.world.create(root);
    await writeFile(join(root, '基础', 'note.md'), 'latest match');

    const old = workspace.search('old');
    const latest = workspace.search('latest');
    await expect(old).resolves.toBeNull();
    await expect(latest).resolves.toMatchObject({ matches: [{ path: '基础/note.md' }] });

    const pending = workspace.search('latest');
    workspace.close();
    await expect(pending).resolves.toBeNull();
  });
  it('creates and opens a world with basic, character, city, creature, history and map sections', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    const info = await service.create(root);

    expect(info.sections).toHaveLength(6);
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
      id: 'sec_creature',
      preset: 'creature',
      title: '生物',
      path: '生物',
      baseFile: '基础档案.md',
      levels: ['界', '门', '纲', '目', '科', '属', '种'],
      implemented: true,
      entryCount: 0
    });
    expect(info.sections[4]).toMatchObject({
      id: 'sec_history',
      preset: 'history',
      title: '历史',
      path: 'history',
      calendar: 'date.json',
      implemented: true,
      entryCount: 0
    });
    expect(info.sections[5]).toMatchObject({
      id: 'sec_map',
      preset: 'map',
      title: '地图',
      path: '地图',
      implemented: true,
      entryCount: 0
    });
    expect(existsSync(join(root, '历史'))).toBe(false);
    expect(existsSync(join(root, '地图'))).toBe(true);
    expect(existsSync(join(root, 'history', '元年前'))).toBe(true);
    expect(existsSync(join(root, 'history', '元年后'))).toBe(true);
    expect(existsSync(join(root, 'history', '未来'))).toBe(true);
    expect(existsSync(join(root, 'history', '未知'))).toBe(true);
    expect(existsSync(join(root, 'history', 'date.json'))).toBe(true);
    expect(existsSync(join(root, '生物'))).toBe(true);

    const reopened = new WorldService();
    const reopenedInfo = await reopened.open(root);
    expect(reopenedInfo.title).toBe(info.title);
    expect(reopenedInfo.sections).toHaveLength(6);
  });

  it('handles worlds opened through a path alias', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    const aliasParent = await makeRoot();
    const alias = join(aliasParent, 'alias');
    await symlink(root, alias, process.platform === 'win32' ? 'junction' : 'dir');

    const reopened = new WorldService();
    await reopened.open(alias);
    const created = await reopened.createEntry({
      parentPath: '基础',
      name: '别名.md',
      kind: 'file'
    });

    expect(created.path).toBe('基础/别名.md');
    expect(existsSync(join(root, '基础', '别名.md'))).toBe(true);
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

  it('creates configurable sections and saves generic card metadata in frontmatter', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    const world = await service.createSection({
      title: '势力',
      path: '势力',
      icon: 'Swords',
      preset: 'custom-card',
      facetGroups: ['类别', '区域']
    });
    const section = world.sections.find((item) => item.path === '势力');
    expect(section).toMatchObject({
      preset: 'custom-card',
      title: '势力',
      path: '势力',
      icon: 'Swords',
      facetGroups: [
        { id: 'tag_1', label: '类别' },
        { id: 'tag_2', label: '区域' }
      ],
      implemented: true,
      entryCount: 0
    });

    const created = await service.createSectionEntry({
      sectionId: section?.id ?? '',
      name: '云岚商会',
      title: '云岚商会',
      description: '跨越山海经营货运与商路.',
      tags: { tag_1: ['商会'], tag_2: ['北境', '海岸'] }
    });
    const entries = await service.listSectionEntries(section?.id ?? '');
    expect(entries[0]).toMatchObject({
      name: '云岚商会',
      data: {
        title: '云岚商会',
        description: '跨越山海经营货运与商路.',
        tags: { tag_1: ['商会'], tag_2: ['北境', '海岸'] }
      }
    });

    await service.updateSectionEntry({
      sectionId: section?.id ?? '',
      path: created.path,
      title: '云岚商会同盟',
      description: '负责北境的贸易与货运.',
      tags: { tag_1: ['商会', '贸易'], tag_2: ['北境'] }
    });
    const updated = await service.listSectionEntries(section?.id ?? '');
    expect(updated[0]).toMatchObject({
      name: '云岚商会同盟',
      data: {
        description: '负责北境的贸易与货运.',
        tags: { tag_1: ['商会', '贸易'], tag_2: ['北境'] }
      }
    });
    const baseText = await readFile(join(root, '势力', '云岚商会', '基础档案.md'), 'utf8');
    expect(baseText).toContain('# 云岚商会');

    const reopened = await new WorldService().open(root);
    expect(reopened.sections.find((item) => item.path === '势力')).toMatchObject({
      preset: 'custom-card',
      icon: 'Swords',
      facetGroups: [{ id: 'tag_1', label: '类别' }, { id: 'tag_2', label: '区域' }]
    });
  });

  it('creates generic timeline entries and rejects colliding section paths', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    await expect(service.createSection({
      title: '重复',
      path: '基础',
      icon: 'Clock3',
      preset: 'custom-timeline',
      facetGroups: []
    })).rejects.toThrow();

    const world = await service.createSection({
      title: '纪事',
      path: '纪事',
      icon: 'Clock3',
      preset: 'custom-timeline',
      facetGroups: ['类别']
    });
    const section = world.sections.find((item) => item.path === '纪事');
    const created = await service.createSectionEntry({
      sectionId: section?.id ?? '',
      name: '迁都',
      title: '迁都新城',
      date: '纪元 14 年',
      description: '王廷迁往北方新城.',
      tags: { tag_1: ['政治'] }
    });
    const entries = await service.listSectionEntries(section?.id ?? '');
    expect(entries[0]).toMatchObject({
      name: '迁都新城',
      data: { date: '纪元 14 年', description: '王廷迁往北方新城.', tags: { tag_1: ['政治'] } }
    });

    await service.updateSectionEntry({
      sectionId: section?.id ?? '',
      path: created.path,
      title: '迁都完成',
      date: '纪元 15 年',
      description: '新的都城正式启用.',
      tags: { tag_1: ['政治', '城市'] }
    });
    expect((await service.listSectionEntries(section?.id ?? ''))[0]?.data).toMatchObject({
      date: '纪元 15 年',
      title: '迁都完成',
      tags: { tag_1: ['政治', '城市'] }
    });
  });

  it('deletes custom sections to the trash and protects built-in sections', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);
    const world = await service.createSection({
      title: '废案',
      path: '废案',
      icon: 'Archive',
      preset: 'custom-tree',
      facetGroups: []
    });
    await writeFile(join(root, '废案', '笔记.md'), '内容');
    const section = world.sections.find((item) => item.path === '废案');
    const afterDelete = await service.deleteSection(section?.id ?? '');

    expect(afterDelete.sections.some((item) => item.id === section?.id)).toBe(false);
    expect(existsSync(join(root, '废案'))).toBe(false);
    expect(mocks.trashItem).toHaveBeenCalledWith(join(root, `.worlder-delete-${section?.id}`));
    await expect(service.deleteSection('sec_basic')).rejects.toThrow('内置板块不能删除');
  });

  it('removes a custom section from configuration when its directory is already missing', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);
    const world = await service.createSection({
      title: '失效板块',
      path: '失效板块',
      icon: 'Archive',
      preset: 'custom-tree',
      facetGroups: []
    });
    const section = world.sections.find((item) => item.path === '失效板块');
    await rm(join(root, '失效板块'), { recursive: true, force: true });

    const updated = await service.deleteSection(section?.id ?? '');
    expect(updated.sections.some((item) => item.id === section?.id)).toBe(false);
  });

  it('creates and lists a seven-level creature taxonomy', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    const created = await service.createCreature({
      sectionId: 'sec_creature',
      name: '家猫',
      taxonPath: [
        '动物界',
        '脊索动物门',
        '哺乳纲',
        '食肉目',
        '猫科',
        '猫属'
      ],
      summary: '常见的家养猫科动物'
    });
    expect(created.path).toBe('生物/动物界/脊索动物门/哺乳纲/食肉目/猫科/猫属/家猫');
    expect(created.createdTaxa).toHaveLength(6);
    expect(created.basePath.endsWith('/基础档案.md')).toBe(true);

    const baseText = await readFile(
      join(
        root,
        '生物',
        '动物界',
        '脊索动物门',
        '哺乳纲',
        '食肉目',
        '猫科',
        '猫属',
        '家猫',
        '基础档案.md'
      ),
      'utf8'
    );
    expect(baseText).toContain('type: creature');
    expect(baseText).toContain('name: 家猫');
    expect(baseText).toContain('summary: 常见的家养猫科动物');

    const noteText = await readFile(
      join(root, '生物', '动物界', '脊索动物门', '哺乳纲', '食肉目', '猫科', '_taxon.md'),
      'utf8'
    );
    expect(noteText).toContain('type: taxon');
    expect(noteText).toContain('name: 猫科');

    await writeFile(
      join(
        root,
        '生物',
        '动物界',
        '脊索动物门',
        '哺乳纲',
        '食肉目',
        '猫科',
        '猫属',
        '家猫',
        '立绘.png'
      ),
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lK3Q6wAAAABJRU5ErkJggg==',
        'base64'
      )
    );
    await service.writeFile(
      created.basePath,
      baseText.replace(/^image:.*$/m, 'image: 立绘.png')
    );

    const second = await service.createCreature({
      sectionId: 'sec_creature',
      name: '野猫',
      taxonPath: [
        '动物界',
        '脊索动物门',
        '哺乳纲',
        '食肉目',
        '猫科',
        '猫属'
      ]
    });
    expect(second.createdTaxa).toHaveLength(0);

    const snapshot = await service.listCreatureTree('sec_creature');
    expect(snapshot.levels).toEqual(['界', '门', '纲', '目', '科', '属', '种']);
    expect(snapshot.species).toHaveLength(2);
    expect(snapshot.species.find((item) => item.name === '家猫')).toMatchObject({
      path: '生物/动物界/脊索动物门/哺乳纲/食肉目/猫科/猫属/家猫',
      depth: 7,
      taxonPath: ['动物界', '脊索动物门', '哺乳纲', '食肉目', '猫科', '猫属', '家猫'],
      summary: '常见的家养猫科动物',
      imagePath:
        '生物/动物界/脊索动物门/哺乳纲/食肉目/猫科/猫属/家猫/立绘.png',
      baseExists: true,
      error: null
    });
    expect(snapshot.tree.taxonCount).toBe(6);
    expect(snapshot.tree.speciesCount).toBe(2);
    expect(snapshot.tree.children[0]).toMatchObject({
      kind: 'taxon',
      name: '动物界',
      depth: 1,
      noteExists: true,
      speciesCount: 2
    });

    const info = await service.info();
    expect(info.sections.find((item) => item.preset === 'creature')?.entryCount).toBe(2);

    await expect(
      service.createCreature({
        sectionId: 'sec_creature',
        name: '家猫',
        taxonPath: [
          '动物界',
          '脊索动物门',
          '哺乳纲',
          '食肉目',
          '猫科',
          '猫属'
        ]
      })
    ).rejects.toThrow();
  });

  it('creates empty taxa and updates creature level names', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    const taxon = await service.createTaxon({
      sectionId: 'sec_creature',
      parentPath: '生物',
      name: '动物界'
    });
    expect(taxon.path).toBe('生物/动物界');
    expect(existsSync(join(root, '生物', '动物界', '_taxon.md'))).toBe(true);

    const child = await service.createTaxon({
      sectionId: 'sec_creature',
      parentPath: '生物/动物界',
      name: '节肢动物门'
    });
    expect(child.path).toBe('生物/动物界/节肢动物门');

    await expect(
      service.createTaxon({
        sectionId: 'sec_creature',
        parentPath: '生物/不存在',
        name: '错误分类'
      })
    ).rejects.toThrow();

    const info = await service.updateCreatureLevels('sec_creature', [
      '域',
      '界',
      '门',
      '纲',
      '目',
      '科',
      '属'
    ]);
    expect(info.sections.find((item) => item.preset === 'creature')?.levels).toEqual([
      '域',
      '界',
      '门',
      '纲',
      '目',
      '科',
      '属'
    ]);
    const raw = JSON.parse(await readFile(join(root, 'worlder.json'), 'utf8')) as {
      sections: Array<{ preset: string; levels?: string[] }>;
    };
    expect(raw.sections.find((item) => item.preset === 'creature')?.levels).toEqual([
      '域',
      '界',
      '门',
      '纲',
      '目',
      '科',
      '属'
    ]);

    const snapshot = await service.listCreatureTree('sec_creature');
    expect(snapshot.levels).toEqual(['域', '界', '门', '纲', '目', '科', '属']);
    expect(snapshot.species).toHaveLength(0);
    expect(snapshot.tree.taxonCount).toBe(2);

    await expect(
      service.updateCreatureLevels('sec_creature', ['域', '界'])
    ).rejects.toThrow();
    await expect(
      service.createCreature({
        sectionId: 'sec_creature',
        name: '错误物种',
        taxonPath: ['域', '界']
      })
    ).rejects.toThrow();
  });

  it('creates taxon notes on demand and rejects species paths', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    const taxon = await service.createTaxon({
      sectionId: 'sec_creature',
      parentPath: '生物',
      name: '动物界'
    });
    await rm(join(root, '生物', '动物界', '_taxon.md'));
    const note = await service.createTaxonNote({
      sectionId: 'sec_creature',
      path: '生物/动物界'
    });
    expect(note).toMatchObject({
      path: '生物/动物界',
      notePath: '生物/动物界/_taxon.md',
      created: true
    });
    const noteText = await readFile(join(root, '生物', '动物界', '_taxon.md'), 'utf8');
    expect(noteText).toContain('type: taxon');
    expect(noteText).toContain('name: 动物界');

    const again = await service.createTaxonNote({
      sectionId: 'sec_creature',
      path: '生物/动物界'
    });
    expect(again.created).toBe(false);
    expect(taxon.notePath).toBe('生物/动物界/_taxon.md');

    const creature = await service.createCreature({
      sectionId: 'sec_creature',
      name: '家猫',
      taxonPath: ['动物界', '脊索动物门', '哺乳纲', '食肉目', '猫科', '猫属']
    });
    await expect(
      service.createTaxonNote({ sectionId: 'sec_creature', path: creature.path })
    ).rejects.toThrow();
  });

  it('shows empty seventh-level slots as incomplete species', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    await mkdir(
      join(root, '生物', '一层', '二层', '三层', '四层', '五层', '六层', '空槽'),
      { recursive: true }
    );

    const snapshot = await service.listCreatureTree('sec_creature');
    expect(snapshot.species[0]).toMatchObject({
      name: '空槽',
      depth: 7,
      baseExists: false,
      error: '基础档案缺失'
    });
    expect(snapshot.species[0]?.taxonPath).toHaveLength(7);

    const info = await service.info();
    expect(info.sections.find((item) => item.preset === 'creature')?.entryCount).toBe(1);
  });

  it('warns about species outside the seventh level', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    await mkdir(join(root, '生物', '散落物种'), { recursive: true });
    await writeFile(
      join(root, '生物', '散落物种', '基础档案.md'),
      ['---', 'name: 散落物种', 'type: creature', '---', '', '# 散落物种', ''].join('\n'),
      'utf8'
    );

    const snapshot = await service.listCreatureTree('sec_creature');
    expect(snapshot.species[0]).toMatchObject({
      name: '散落物种',
      depth: 1
    });
    expect(snapshot.species[0]?.warnings.join('\n')).toContain('第 7 级');

    const info = await service.info();
    expect(info.sections.find((item) => item.preset === 'creature')?.entryCount).toBe(1);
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

  it('adds missing character, city, creature, history and map sections when opening an older world', async () => {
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
      'creature',
      'history',
      'map'
    ]);
    expect(info.sections.find((item) => item.preset === 'character')?.exists).toBe(true);
    expect(info.sections.find((item) => item.preset === 'city')?.exists).toBe(true);
    expect(info.sections.find((item) => item.preset === 'creature')?.exists).toBe(true);
    expect(info.sections.find((item) => item.preset === 'history')?.exists).toBe(true);
    expect(info.sections.find((item) => item.preset === 'map')?.exists).toBe(true);
    expect(existsSync(join(root, 'history', '元年前'))).toBe(true);
    expect(existsSync(join(root, 'history', 'date.json'))).toBe(true);
    expect(existsSync(join(root, '生物'))).toBe(true);

    const raw = JSON.parse(await readFile(join(root, 'worlder.json'), 'utf8')) as {
      sections: Array<{ preset: string; levels?: string[] }>;
    };
    expect(raw.sections.map((section) => section.preset)).toEqual([
      'basic',
      'character',
      'city',
      'creature',
      'history',
      'map'
    ]);
    expect(raw.sections.find((section) => section.preset === 'creature')?.levels).toEqual([
      '界',
      '门',
      '纲',
      '目',
      '科',
      '属',
      '种'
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

  it('moves files and directories within a section', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);

    const folder = await service.createEntry({
      parentPath: '基础',
      name: '资料',
      kind: 'directory'
    });
    const nested = await service.createEntry({
      parentPath: folder.path,
      name: '子目录',
      kind: 'directory'
    });
    const file = await service.createEntry({
      parentPath: '基础',
      name: '条目.md',
      kind: 'file'
    });
    const archive = await service.createEntry({
      parentPath: '基础',
      name: '归档',
      kind: 'directory'
    });

    const movedFile = await service.moveEntry({
      path: file.path,
      targetParentPath: nested.path
    });
    expect(movedFile.path).toBe('基础/资料/子目录/条目.md');
    expect(existsSync(join(root, '基础', '资料', '子目录', '条目.md'))).toBe(true);
    expect(existsSync(join(root, '基础', '条目.md'))).toBe(false);

    const movedFolder = await service.moveEntry({
      path: folder.path,
      targetParentPath: archive.path
    });
    expect(movedFolder.path).toBe('基础/归档/资料');
    expect(existsSync(join(root, '基础', '归档', '资料', '子目录', '条目.md'))).toBe(true);

    await expect(
      service.moveEntry({
        path: movedFolder.path,
        targetParentPath: '基础/归档/资料/子目录'
      })
    ).rejects.toThrow();
    await expect(
      service.moveEntry({ path: movedFolder.path, targetParentPath: 'Character' })
    ).rejects.toThrow();
    await expect(
      service.moveEntry({ path: '基础', targetParentPath: '基础/归档' })
    ).rejects.toThrow();

    await service.createEntry({
      parentPath: '基础/归档',
      name: '条目.md',
      kind: 'file'
    });
    await expect(
      service.moveEntry({
        path: '基础/归档/资料/子目录/条目.md',
        targetParentPath: '基础/归档'
      })
    ).rejects.toThrow();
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

  it('creates, edits and renames image maps', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);
    const imagePath = join(root, 'source.png');
    await writeFile(imagePath, Buffer.from(PNG_1X1, 'base64'));

    const created = await service.createMap({
      sectionId: 'sec_map',
      name: '世界地图',
      imagePath
    });
    expect(created).toMatchObject({
      path: '地图/世界地图',
      mapPath: '地图/世界地图/map.json',
      slug: '世界地图'
    });
    expect(existsSync(join(root, '地图', '世界地图', 'map.json'))).toBe(true);
    expect(existsSync(join(root, '地图', '世界地图', 'base.png'))).toBe(true);
    expect(existsSync(join(root, '地图', '世界地图', 'layers', 'cities.geojson'))).toBe(true);
    expect(existsSync(join(root, '地图', '世界地图', 'layers', 'lines.geojson'))).toBe(true);
    expect(existsSync(join(root, '地图', '世界地图', 'strokes', 'rivers.geojson'))).toBe(true);

    const snapshot = await service.listMaps('sec_map');
    expect(snapshot.maps).toHaveLength(1);
    expect(snapshot.maps[0]).toMatchObject({
      title: '世界地图',
      slug: '世界地图',
      imagePath: '地图/世界地图/base.png',
      imageWidth: 1,
      imageHeight: 1,
      featureCount: 0,
      error: null
    });

    const detail = await service.readMap('sec_map', '世界地图');
    expect(detail.layers).toHaveLength(10);
    expect(detail.zoom).toEqual({ min: 0, max: 8 });
    expect(detail.notes).toEqual({ point: '', line: '', polygon: '' });
    expect(detail.layers.find((layer) => layer.id === 'cities')?.features).toEqual([]);

    await service.saveMapLayer({
      sectionId: 'sec_map',
      slug: '世界地图',
      layerId: 'cities',
      features: [
        {
          type: 'Feature',
          id: 'city_1',
          geometry: { type: 'Point', coordinates: [0.5, 0.5] },
          properties: { kind: 'city', class: 'capital', name: '银城' }
        }
      ]
    });
    const updated = await service.readMap('sec_map', '世界地图');
    expect(updated.featureCount).toBe(1);
    expect(updated.pointCount).toBe(1);
    expect(updated.layers.find((layer) => layer.id === 'cities')?.features[0]).toMatchObject({
      id: 'city_1',
      properties: { name: '银城' }
    });

    await service.updateMapMeta({
      sectionId: 'sec_map',
      slug: '世界地图',
      title: '主大陆',
      layers: [{ id: 'cities', visible: false }],
      notes: { point: '城市按等级设置最小缩放' }
    });
    const meta = await service.readMap('sec_map', '世界地图');
    expect(meta.title).toBe('主大陆');
    expect(meta.layers.find((layer) => layer.id === 'cities')?.visible).toBe(false);
    expect(meta.notes).toEqual({
      point: '城市按等级设置最小缩放',
      line: '',
      polygon: ''
    });

    await service.updateMapMeta({
      sectionId: 'sec_map',
      slug: '世界地图',
      notes: { line: '主干道统一使用粗实线' }
    });
    const noted = await service.readMap('sec_map', '世界地图');
    expect(noted.notes).toEqual({
      point: '城市按等级设置最小缩放',
      line: '主干道统一使用粗实线',
      polygon: ''
    });

    await Promise.all([
      service.updateMapMeta({
        sectionId: 'sec_map',
        slug: '世界地图',
        notes: { polygon: '区域默认使用绿色描边' }
      }),
      service.updateMapMeta({
        sectionId: 'sec_map',
        slug: '世界地图',
        layers: [{ id: 'landmarks', visible: false }]
      })
    ]);
    const merged = await service.readMap('sec_map', '世界地图');
    expect(merged.notes).toEqual({
      point: '城市按等级设置最小缩放',
      line: '主干道统一使用粗实线',
      polygon: '区域默认使用绿色描边'
    });
    expect(merged.layers.find((layer) => layer.id === 'landmarks')?.visible).toBe(false);

    const renamed = await service.renameMap({
      sectionId: 'sec_map',
      slug: '世界地图',
      name: '主大陆'
    });
    expect(renamed).toEqual({ path: '地图/主大陆', slug: '主大陆' });
    expect(existsSync(join(root, '地图', '主大陆', 'map.json'))).toBe(true);
    const info = await service.info();
    expect(info.sections.find((section) => section.preset === 'map')?.entryCount).toBe(1);
  });

  it('stores one primary map and pinned maps', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);
    const imagePath = join(root, 'source.png');
    await writeFile(imagePath, Buffer.from(PNG_1X1, 'base64'));
    await service.createMap({ sectionId: 'sec_map', name: '主地图', imagePath });
    await service.createMap({ sectionId: 'sec_map', name: '副地图', imagePath });
    const before = await service.listMaps('sec_map');
    const primary = before.maps.find((map) => map.slug === '主地图');
    const secondary = before.maps.find((map) => map.slug === '副地图');
    expect(primary?.id).toBeTruthy();
    expect(secondary?.id).toBeTruthy();

    const info = await service.updateMapOrganization({
      sectionId: 'sec_map',
      primaryMapId: primary!.id,
      pinnedMapIds: [secondary!.id]
    });
    const section = info.sections.find((item) => item.preset === 'map');
    expect(section?.primaryMapId).toBe(primary!.id);
    expect(section?.pinnedMapIds).toEqual([secondary!.id]);

    const reopened = new WorldService();
    await reopened.open(root);
    const snapshot = await reopened.listMaps('sec_map');
    expect(snapshot.primaryMapId).toBe(primary!.id);
    expect(snapshot.pinnedMapIds).toEqual([secondary!.id]);

    const cleared = await reopened.updateMapOrganization({
      sectionId: 'sec_map',
      primaryMapId: null,
      pinnedMapIds: []
    });
    expect(cleared.sections.find((item) => item.preset === 'map')?.primaryMapId).toBeUndefined();
    expect(cleared.sections.find((item) => item.preset === 'map')?.pinnedMapIds).toEqual([]);
  });

  it('reports broken map documents and missing images', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);
    const imagePath = join(root, 'source.png');
    await writeFile(imagePath, Buffer.from(PNG_1X1, 'base64'));
    await service.createMap({ sectionId: 'sec_map', name: '破损地图', imagePath });
    await rm(join(root, '地图', '破损地图', 'base.png'));
    const detail = await service.readMap('sec_map', '破损地图');
    expect(detail.imagePath).toBeNull();
    expect(detail.warnings.join(' ')).toContain('底图缺失');

    await mkdir(join(root, '地图', '没有配置'));
    const snapshot = await service.listMaps('sec_map');
    expect(snapshot.maps.find((map) => map.slug === '没有配置')?.error).toContain('map.json');
    await expect(service.readMap('sec_map', '../')).rejects.toThrow();
  });

  it('rejects oversized imports and preserves existing map layers when its image is too large', async () => {
    const root = await makeRoot();
    const service = new WorldService();
    await service.create(root);
    const imagePath = join(root, 'source.png');
    const image = Buffer.from(PNG_1X1, 'base64');
    await writeFile(imagePath, image);
    await service.createMap({ sectionId: 'sec_map', name: 'Existing', imagePath });

    image.writeUInt32BE(10000, 16);
    image.writeUInt32BE(10000, 20);
    await writeFile(imagePath, image);
    await expect(
      service.createMap({ sectionId: 'sec_map', name: 'Large', imagePath })
    ).rejects.toThrow('底图尺寸超限');

    await writeFile(join(root, '地图', 'Existing', 'base.png'), image);
    const detail = await service.readMap('sec_map', 'Existing');
    expect(detail.imagePath).toBeNull();
    expect(detail.warnings.join(' ')).toContain('底图尺寸超限');
    expect(detail.layers.length).toBeGreaterThan(0);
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
