import { existsSync } from 'node:fs';
import {
  mkdir,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  writeFile
} from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { shell } from 'electron';
import { stringify } from 'yaml';
import {
  DEFAULT_CREATURE_LEVELS,
  normalizeCreatureLevels
} from '../shared/creatures';
import {
  DEFAULT_BASE_FILE,
  asString,
  fieldStrings,
  isCardPreset,
  isEntryPreset
} from '../shared/entries';
import { parseFrontmatter } from '../shared/frontmatter';
import { setFrontmatterField } from '../shared/frontmatter';
import {
  HISTORY_ERA_DIRS,
  defaultHistoryCalendar,
  eraDirName,
  parseHistoryCalendar,
  parseHistoryEventDocument,
  resolveHistoryEventParents,
  sortHistoryEvents
} from '../shared/history';
import { SECTION_IMPLEMENTED } from '../shared/ipc';
import { isSectionIconId, normalizeFacetGroups } from '../shared/sections';
import {
  basenameWorldPath,
  dirnameWorldPath,
  normalizeWorldPath,
  resolveWithin,
  toPosixPath,
  validateEntryName
} from '../shared/paths';
import type {
  CreateCreatureInput,
  CreateCreatureResult,
  CreateEntryInput,
  CreateHistoryEventInput,
  CreateHistoryEventResult,
  CreateMapInput,
  CreateMapResult,
  CreateSectionInput,
  CreateSectionEntryInput,
  CreateSectionEntryResult,
  CreateTaxonInput,
  CreateTaxonNoteInput,
  CreateTaxonNoteResult,
  CreateTaxonResult,
  CreatureNode,
  CreatureSnapshot,
  CreatureSpeciesNode,
  CreatureTaxonNode,
  FileNode,
  FileReadResult,
  HistoryEra,
  HistorySnapshot,
  MapDetail,
  MapSnapshot,
  MoveEntryInput,
  PickMapImageResult,
  RenameEntryInput,
  RenameMapInput,
  RenameMapResult,
  SaveMapLayerInput,
  SearchMatch,
  SearchResponse,
  SectionEntry,
  SectionInfo,
  SectionPreset,
  UpdateMapMetaInput,
  UpdateMapOrganizationInput,
  UpdateSectionEntryInput,
  WorldConfig,
  WorldInfo,
  WorldSectionConfig
} from '../shared/types';
import { AppError } from './errors';
import { createEntryId } from './ids';
import { readImageFileDimensions } from './image-size';
import {
  createMap,
  listMaps,
  readMap as readMapDetail,
  renameMap,
  saveMapLayer,
  updateMapMeta,
  type MapSectionContext
} from './maps';
import { isImagePath, mimeForPath } from './mime';

const PRESETS = new Set<SectionPreset>([
  'basic',
  'character',
  'city',
  'history',
  'creature',
  'map',
  'custom-tree',
  'custom-card',
  'custom-timeline'
]);
const IGNORED_NAMES = new Set(['.git', '.worlder', 'node_modules', '.DS_Store', 'Thumbs.db']);
const CARD_SECTION_LIMIT = 2000;
const MAX_TEXT_BYTES = 8 * 1024 * 1024;
const MAX_TREE_NODES = 8000;
const MAX_SEARCH_FILES = 3000;
const MAX_SEARCH_RESULTS = 300;
const MAX_SEARCH_FILE_BYTES = 2 * 1024 * 1024;
const MAX_HISTORY_EVENTS = 4000;
const MAX_HISTORY_FILE_BYTES = 4 * 1024 * 1024;
const HISTORY_OVERVIEW_FILE = '总览.md';
const CREATURE_NOTE_FILE = '_taxon.md';
const MAX_CREATURE_NODES = 6000;
const MAX_CREATURE_SPECIES = 4000;
const OPTIONAL_DEFAULT_PRESETS = new Set<SectionPreset>([
  'character',
  'city',
  'creature',
  'history',
  'map'
]);
const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });

function isSkipped(name: string): boolean {
  return IGNORED_NAMES.has(name);
}

function sortNodes(a: FileNode, b: FileNode): number {
  if (a.kind !== b.kind) {
    return a.kind === 'directory' ? -1 : 1;
  }
  return collator.compare(a.name, b.name);
}

function isWithin(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

function checkTitle(title: string): string {
  const value = title.trim();
  if (!value) {
    throw new AppError('TITLE_EMPTY', '标题不能为空');
  }
  if (value.length > 120) {
    throw new AppError('TITLE_TOO_LONG', '标题不能超过 120 个字符');
  }
  if (/[\r\n\t]/.test(value)) {
    throw new AppError('TITLE_INVALID', '标题不能包含换行或制表符');
  }
  return value;
}

function defaultSections(): WorldSectionConfig[] {
  return [
    {
      id: 'sec_basic',
      preset: 'basic',
      title: '基础',
      path: '基础',
      order: 0
    },
    {
      id: 'sec_character',
      preset: 'character',
      title: '角色',
      path: 'Character',
      order: 1,
      baseFile: DEFAULT_BASE_FILE
    },
    {
      id: 'sec_city',
      preset: 'city',
      title: '城市',
      path: 'City',
      order: 2,
      baseFile: DEFAULT_BASE_FILE
    },
    {
      id: 'sec_creature',
      preset: 'creature',
      title: '生物',
      path: '生物',
      order: 3,
      baseFile: DEFAULT_BASE_FILE,
      levels: [...DEFAULT_CREATURE_LEVELS]
    },
    {
      id: 'sec_history',
      preset: 'history',
      title: '历史',
      path: 'history',
      order: 4,
      calendar: 'date.json'
    },
    {
      id: 'sec_map',
      preset: 'map',
      title: '地图',
      path: '地图',
      order: 5
    }
  ];
}

function sectionTemplate(preset: 'character' | 'city', name: string): string {
  const id = createEntryId();
  const data =
    preset === 'character'
      ? {
          id,
          type: 'character',
          name,
          gender: '',
          age: null,
          birthday: null,
          hometown: '',
          location: '',
          factions: [],
          tagline: '',
          avatar: '',
          aliases: []
        }
      : {
          id,
          type: 'city',
          name,
          aliases: [],
          nameOther: {},
          tagline: '',
          status: '',
          population: null,
          continent: '',
          founded: null,
          stance: []
        };
  const body =
    preset === 'character'
      ? `# ${name}\n\n在这里写下角色的背景、性格和经历。\n`
      : `# ${name}\n\n在这里写下城市的地理、历史和风貌。\n`;
  const yaml = stringify(data).trimEnd();
  return `---\n${yaml}\n---\n\n${body}`;
}

function historyEventTemplate(
  title: string,
  era: HistoryEra,
  start: CreateHistoryEventInput['start'],
  large: boolean,
  parentId: string | null
): string {
  const date =
    era === 'unknown' || !start
      ? null
      : {
          year: String(start.year),
          ...(start.month ? { month: start.month } : {}),
          ...(start.day ? { day: start.day } : {})
        };
  const data: Record<string, unknown> = {
    id: createEntryId(),
    type: 'history-event',
    title,
    start: date,
    end: null,
    types: [],
    countries: [],
    location: '',
    summary: '',
    parentId,
    color: ''
  };
  if (large) {
    data.large = true;
  }
  const yaml = stringify(data).trimEnd();
  return `---\n${yaml}\n---\n\n# ${title}\n\n在这里写下事件的经过、影响和相关人物。\n`;
}

function creatureTemplate(name: string, summary: string): string {
  const data = {
    id: createEntryId(),
    type: 'creature',
    name,
    aliases: [],
    summary,
    image: '',
    habitat: '',
    diet: '',
    size: '',
    danger: '',
    tags: []
  };
  const yaml = stringify(data).trimEnd();
  return `---\n${yaml}\n---\n\n# ${name}\n\n在这里写下这种生物的外观, 习性, 分布和与其他物种的关系.\n`;
}

function taxonTemplate(name: string, summary: string): string {
  const data = {
    id: createEntryId(),
    type: 'taxon',
    name,
    summary
  };
  const yaml = stringify(data).trimEnd();
  return `---\n${yaml}\n---\n\n# ${name}\n\n在这里写下这个分类的共同特征和划分依据.\n`;
}

function customEntryTemplate(
  section: WorldSectionConfig,
  input: CreateSectionEntryInput
): string {
  const title = validateCardText(input.title ?? input.name, 'title', 120);
  if (!title) {
    throw new AppError('INVALID_ARGUMENT', '卡片标题不能为空');
  }
  const description = validateCardText(input.description ?? '', 'description', 4000);
  const tags = Object.fromEntries(
    (section.facetGroups ?? []).map((group) => [
      group.id,
      normalizeTagValues(input.tags?.[group.id])
    ])
  );
  const data: Record<string, unknown> = {
    id: createEntryId(),
    type: section.preset === 'custom-timeline' ? 'worlder-timeline-entry' : 'worlder-card',
    title,
    description,
    tags
  };
  if (section.preset === 'custom-timeline') {
    data.date = validateCardText(input.date ?? '', 'date', 100);
  }
  const yaml = stringify(data).trimEnd();
  return `---\n${yaml}\n---\n\n# ${title}\n\n`;
}

function normalizeTagValues(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return [...new Set(
    value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter((item) => item.length > 0 && item.length <= 80)
  )].slice(0, 30);
}

function validateCardText(value: string, field: string, maxLength: number): string {
  const text = value.trim();
  if (text.length > maxLength || (field !== 'description' && /[\r\n\t]/.test(text))) {
    throw new AppError('INVALID_ARGUMENT', `${field} 内容无效`);
  }
  return text;
}

function summarizeCreatureNodes(nodes: CreatureNode[]): {
  speciesCount: number;
  taxonCount: number;
} {
  let speciesCount = 0;
  let taxonCount = 0;
  for (const node of nodes) {
    if (node.kind === 'species') {
      speciesCount += 1;
      continue;
    }
    speciesCount += node.speciesCount;
    taxonCount += 1 + node.taxonCount;
  }
  return { speciesCount, taxonCount };
}

function parseWorldConfig(value: unknown, fallbackTitle: string): WorldConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AppError('WORLD_INVALID', 'worlder.json 必须是一个对象');
  }
  const raw = value as Record<string, unknown>;
  if (raw.schemaVersion !== 1) {
    throw new AppError('WORLD_VERSION', '不支持的 worlder.json 版本');
  }
  const title =
    typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : fallbackTitle;
  const rawSections = Array.isArray(raw.sections) ? raw.sections : [];
  const ids = new Set<string>();
  const paths = new Set<string>();

  const sections: WorldSectionConfig[] = rawSections.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new AppError('WORLD_INVALID', `第 ${index + 1} 个板块格式无效`);
    }
    const section = item as Record<string, unknown>;
    const id = typeof section.id === 'string' ? section.id.trim() : '';
    if (!id) {
      throw new AppError('WORLD_INVALID', `第 ${index + 1} 个板块缺少 id`);
    }
    if (ids.has(id)) {
      throw new AppError('WORLD_INVALID', `板块 id 重复: ${id}`);
    }
    ids.add(id);

    const preset = typeof section.preset === 'string' ? section.preset : '';
    if (!PRESETS.has(preset as SectionPreset)) {
      throw new AppError('WORLD_INVALID', `不支持的板块预设: ${preset || '空'}`);
    }

    const sectionTitle =
      typeof section.title === 'string' && section.title.trim()
        ? section.title.trim()
        : id;

    let sectionPath: string;
    try {
      sectionPath = normalizeWorldPath(String(section.path ?? ''));
    } catch {
      throw new AppError('WORLD_INVALID', `板块 ${sectionTitle} 的目录无效`);
    }
    if (sectionPath === '.git' || sectionPath === '.worlder') {
      throw new AppError('WORLD_INVALID', `板块 ${sectionTitle} 使用了保留目录`);
    }
    if (paths.has(sectionPath)) {
      throw new AppError('WORLD_INVALID', `板块目录重复: ${sectionPath}`);
    }
    paths.add(sectionPath);

    const order = typeof section.order === 'number' && Number.isFinite(section.order)
      ? section.order
      : index;
    const result: WorldSectionConfig = {
      id,
      preset: preset as SectionPreset,
      title: sectionTitle,
      path: sectionPath,
      order
    };
    if (isSectionIconId(section.icon)) {
      result.icon = section.icon;
    }
    if (Array.isArray(section.facetGroups)) {
      const groups = section.facetGroups
        .filter((item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === 'object' && !Array.isArray(item)
        )
        .map((item) => ({
          id: typeof item.id === 'string' ? item.id.trim() : '',
          label: typeof item.label === 'string' ? item.label.trim() : ''
        }));
      const ids = new Set<string>();
      const labels = new Set<string>();
      for (const group of groups) {
        if (
          !/^[a-z][a-z0-9_]{0,39}$/.test(group.id) ||
          !group.label ||
          group.label.length > 40 ||
          ids.has(group.id) ||
          labels.has(group.label)
        ) {
          throw new AppError('WORLD_INVALID', `板块 ${sectionTitle} 的标签组无效`);
        }
        ids.add(group.id);
        labels.add(group.label);
      }
      result.facetGroups = groups;
    }
    if (preset === 'custom-card' || preset === 'custom-timeline') {
      result.baseFile = DEFAULT_BASE_FILE;
      result.facetGroups ??= [];
    }
    if (typeof section.baseFile === 'string' && section.baseFile.trim()) {
      const baseFile = section.baseFile.trim();
      if (/[\\/]/.test(baseFile) || validateEntryName(baseFile)) {
        throw new AppError('WORLD_INVALID', 'baseFile 只能是一个有效文件名');
      }
      result.baseFile = baseFile;
    }
    if (typeof section.calendar === 'string' && section.calendar.trim()) {
      if (/[\\/]/.test(section.calendar)) {
        throw new AppError('WORLD_INVALID', 'calendar 只能是一个文件名');
      }
      result.calendar = section.calendar.trim();
    }
    if (Array.isArray(section.levels)) {
      const levels = section.levels
        .filter((level): level is string => typeof level === 'string')
        .map((level) => level.trim());
      if (levels.length !== 7) {
        throw new AppError('WORLD_INVALID', 'levels 必须包含 7 个层级名称');
      }
      if (
        levels.some(
          (level) => !level || level.length > 24 || /[\r\n\t]/.test(level)
        )
      ) {
        throw new AppError('WORLD_INVALID', 'levels 中的层级名称无效');
      }
      result.levels = levels;
    }
    if (typeof section.primaryMapId === 'string' && section.primaryMapId.trim()) {
      result.primaryMapId = section.primaryMapId.trim();
    }
    if (Array.isArray(section.pinnedMapIds)) {
      const pinned = [
        ...new Set(
          section.pinnedMapIds
            .filter((id): id is string => typeof id === 'string')
            .map((id) => id.trim())
            .filter(Boolean)
        )
      ].slice(0, 40);
      result.pinnedMapIds = pinned;
    }
    return result;
  });

  sections.sort((a, b) => a.order - b.order);
  return { schemaVersion: 1, title, sections };
}

export class WorldService {
  private rootPath: string | null = null;
  private realRoot: string | null = null;
  private config: WorldConfig | null = null;
  private configFilePath: string | null = null;
  private rawConfig: Record<string, unknown> | null = null;
  private rawSections = new Map<string, Record<string, unknown>>();

  get root(): string {
    if (!this.rootPath) {
      throw new AppError('NO_WORLD', '尚未打开世界');
    }
    return this.rootPath;
  }

  get worldConfig(): WorldConfig {
    if (!this.config) {
      throw new AppError('NO_WORLD', '尚未打开世界');
    }
    return this.config;
  }

  get isOpen(): boolean {
    return this.rootPath !== null;
  }

  async open(rootInput: string): Promise<WorldInfo> {
    const displayRoot = resolve(rootInput);
    let realRoot: string;
    try {
      realRoot = await realpath(displayRoot);
      const info = await stat(realRoot);
      if (!info.isDirectory()) {
        throw new Error('not a directory');
      }
    } catch {
      throw new AppError('WORLD_NOT_FOUND', '无法打开这个目录');
    }

    const configPath = join(realRoot, 'worlder.json');
    if (!existsSync(configPath)) {
      throw new AppError('WORLD_NOT_FOUND', '这个文件夹不是 Worlder 世界, 缺少 worlder.json');
    }

    let realConfigPath: string;
    try {
      realConfigPath = await realpath(configPath);
    } catch {
      throw new AppError('WORLD_INVALID', '无法读取 worlder.json');
    }
    if (!isWithin(realRoot, realConfigPath)) {
      throw new AppError('PATH_ESCAPE', 'worlder.json 不能指向世界目录外');
    }

    const rawText = await readFile(realConfigPath, 'utf8');
    let rawValue: unknown;
    try {
      rawValue = JSON.parse(rawText);
    } catch (error) {
      throw new AppError(
        'WORLD_INVALID',
        'worlder.json 不是有效的 JSON',
        error instanceof Error ? error.message : undefined
      );
    }

    const config = parseWorldConfig(rawValue, basename(realRoot));
    this.rootPath = displayRoot;
    this.realRoot = realRoot;
    this.config = config;
    this.configFilePath = realConfigPath;
    this.rawConfig = rawValue as Record<string, unknown>;
    this.rawSections.clear();
    for (const item of (rawValue as { sections?: unknown[] }).sections ?? []) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const id = (item as Record<string, unknown>).id;
        if (typeof id === 'string') {
          this.rawSections.set(id, item as Record<string, unknown>);
        }
      }
    }
    try {
      await this.ensureDefaultSections();
    } catch (error) {
      console.warn('Failed to add default sections:', error);
    }
    return this.info();
  }

  async createSection(input: CreateSectionInput): Promise<WorldInfo> {
    const title = checkTitle(input.title);
    const pathError = validateEntryName(input.path);
    if (pathError) {
      throw new AppError('NAME_INVALID', pathError);
    }
    if (!['custom-tree', 'custom-card', 'custom-timeline'].includes(input.preset)) {
      throw new AppError('INVALID_ARGUMENT', '板块预设无效');
    }
    if (!isSectionIconId(input.icon)) {
      throw new AppError('INVALID_ARGUMENT', '板块图标无效');
    }
    const path = normalizeWorldPath(input.path);
    const foldedPath = process.platform === 'win32' ? path.toLowerCase() : path;
    const conflicts = this.worldConfig.sections.some((section) => {
      const existing = process.platform === 'win32' ? section.path.toLowerCase() : section.path;
      return (
        existing === foldedPath ||
        existing.startsWith(`${foldedPath}/`) ||
        foldedPath.startsWith(`${existing}/`)
      );
    });
    if (conflicts || ['.git', '.worlder', 'node_modules', 'worlder.json', '.gitignore'].includes(foldedPath)) {
      throw new AppError('SECTION_PATH_EXISTS', '这个目录与现有板块或保留文件冲突');
    }
    if (existsSync(join(this.root, ...path.split('/')))) {
      throw new AppError('SECTION_PATH_EXISTS', '这个目录已经存在');
    }
    const groups =
      input.preset === 'custom-card' || input.preset === 'custom-timeline'
        ? input.facetGroups
            .map((label) => label.trim())
            .filter(Boolean)
        : [];
    if (groups.length > 12 || groups.some((label) => label.length > 40 || /[\r\n\t]/.test(label))) {
      throw new AppError('INVALID_ARGUMENT', '标签组数量或名称无效');
    }
    if (new Set(groups).size !== groups.length) {
      throw new AppError('INVALID_ARGUMENT', '标签组名称不能重复');
    }
    const section: WorldSectionConfig = {
      id: createEntryId(),
      preset: input.preset,
      title,
      path,
      order: Math.max(-1, ...this.worldConfig.sections.map((item) => item.order)) + 1,
      icon: input.icon,
      ...(input.preset === 'custom-card' || input.preset === 'custom-timeline'
        ? { baseFile: DEFAULT_BASE_FILE, facetGroups: normalizeFacetGroups(groups) }
        : {})
    };
    const target = join(this.root, ...path.split('/'));
    await mkdir(target, { recursive: false });
    this.worldConfig.sections.push(section);
    this.rawSections.set(section.id, {});
    try {
      await this.writeConfigFile();
    } catch (error) {
      this.worldConfig.sections = this.worldConfig.sections.filter(
        (item) => item.id !== section.id
      );
      this.rawSections.delete(section.id);
      await rm(target, { recursive: true, force: true }).catch(() => undefined);
      throw new AppError(
        'SECTION_CREATE_FAILED',
        '无法保存板块设置',
        error instanceof Error ? error.message : undefined
      );
    }
    return this.info();
  }

  private async ensureDefaultSections(): Promise<void> {
    const config = this.worldConfig;
    const additions: WorldSectionConfig[] = [];
    for (const template of defaultSections().filter((section) =>
      OPTIONAL_DEFAULT_PRESETS.has(section.preset)
    )) {
      if (config.sections.some((section) => section.preset === template.preset)) {
        continue;
      }
      const id = this.uniqueSectionId(template.id);
      const path = this.uniqueSectionPath(template.path);
      if (!path) {
        continue;
      }
      additions.push({ ...template, id, path });
    }
    if (additions.length > 0) {
      for (const section of additions) {
        await mkdir(join(this.root, ...section.path.split('/')), { recursive: true });
        await this.ensureSectionLayout(section);
      }
      config.sections.push(...additions);
      await this.writeConfigFile();
    }
    for (const section of config.sections) {
      if (section.preset === 'history') {
        await this.ensureSectionLayout(section);
      }
    }
  }

  private async ensureSectionLayout(section: WorldSectionConfig): Promise<void> {
    await this.ensureSectionLayoutAt(this.root, section);
  }

  private async ensureSectionLayoutAt(
    rootAbs: string,
    section: WorldSectionConfig
  ): Promise<void> {
    if (section.preset !== 'history') {
      return;
    }
    const abs = join(rootAbs, ...section.path.split('/'));
    for (const era of Object.keys(HISTORY_ERA_DIRS) as HistoryEra[]) {
      await mkdir(join(abs, eraDirName(era)), { recursive: true });
    }
    const calendarName = section.calendar ?? 'date.json';
    const calendarAbs = join(abs, calendarName);
    if (!existsSync(calendarAbs)) {
      await writeFile(calendarAbs, defaultHistoryCalendar(createEntryId()), 'utf8');
    }
  }

  private uniqueSectionId(base: string): string {
    const ids = new Set(this.worldConfig.sections.map((section) => section.id));
    if (!ids.has(base)) {
      return base;
    }
    let index = 2;
    while (ids.has(`${base}_${index}`)) {
      index += 1;
    }
    return `${base}_${index}`;
  }

  private uniqueSectionPath(base: string): string | null {
    const paths = this.worldConfig.sections.map((section) => section.path);
    const conflicts = (candidate: string) =>
      paths.some(
        (path) =>
          path === candidate ||
          path.startsWith(`${candidate}/`) ||
          candidate.startsWith(`${path}/`)
      );
    const fallbacks =
      base === 'Character'
        ? ['角色']
        : base === 'City'
          ? ['城市']
          : base === '生物'
            ? ['Creature']
            : base === 'history'
              ? ['历史', 'History']
              : base === '地图'
                ? ['maps', 'Map']
                : [];
    const candidates = [base, ...fallbacks];
    return candidates.find((candidate) => !conflicts(candidate)) ?? null;
  }

  async create(rootInput: string): Promise<WorldInfo> {
    const displayRoot = resolve(rootInput);
    if (existsSync(displayRoot)) {
      const info = await stat(displayRoot);
      if (!info.isDirectory()) {
        throw new AppError('WORLD_CREATE_FAILED', '选中的路径不是文件夹');
      }
      const entries = await readdir(displayRoot);
      const meaningful = entries.filter(
        (name) => name !== '.DS_Store' && name !== 'Thumbs.db'
      );
      if (meaningful.length > 0) {
        throw new AppError('WORLD_NOT_EMPTY', '请选择空文件夹作为世界目录');
      }
    } else {
      await mkdir(displayRoot, { recursive: true });
    }

    const title = basename(displayRoot) || '未命名世界';
    const config: WorldConfig = {
      schemaVersion: 1,
      title,
      sections: defaultSections()
    };
    for (const section of config.sections) {
      await mkdir(join(displayRoot, ...section.path.split('/')), { recursive: true });
      await this.ensureSectionLayoutAt(displayRoot, section);
    }
    const sectionRoot = join(displayRoot, '基础');
    await mkdir(join(displayRoot, '.worlder', 'cache'), { recursive: true });

    const configText = JSON.stringify(config, null, 2) + '\n';
    await writeFile(join(displayRoot, 'worlder.json'), configText, 'utf8');
    await writeFile(
      join(displayRoot, '.gitignore'),
      '.worlder/\n.DS_Store\nThumbs.db\n',
      'utf8'
    );
    await writeFile(
      join(sectionRoot, '欢迎.md'),
      `---\ntitle: 欢迎\n---\n\n# 欢迎来到 ${title}\n\n这里是你的世界。新建文档, 写下第一条设定。\n`,
      'utf8'
    );

    return this.open(displayRoot);
  }

  close(): void {
    this.rootPath = null;
    this.realRoot = null;
    this.config = null;
    this.configFilePath = null;
    this.rawConfig = null;
    this.rawSections.clear();
  }

  async reload(): Promise<WorldInfo> {
    if (!this.rootPath) {
      throw new AppError('NO_WORLD', '尚未打开世界');
    }
    return this.open(this.rootPath);
  }

  private configPath(): string {
    return this.configFilePath ?? join(this.root, 'worlder.json');
  }

  private writeConfigFile(): Promise<void> {
    const config = this.worldConfig;
    const sections = config.sections.map((section) => ({
      ...(this.rawSections.get(section.id) ?? {}),
      ...section
    }));
    const payload = {
      ...(this.rawConfig ?? {}),
      schemaVersion: 1,
      title: config.title,
      sections
    };
    return writeFile(this.configPath(), JSON.stringify(payload, null, 2) + '\n', 'utf8');
  }

  private sortedSections(): WorldSectionConfig[] {
    return [...this.worldConfig.sections].sort((a, b) => a.order - b.order);
  }

  async info(): Promise<WorldInfo> {
    const config = this.worldConfig;
    const sections: SectionInfo[] = [];
    for (const section of this.sortedSections()) {
      const abs = join(this.root, ...section.path.split('/'));
      let exists = false;
      try {
        exists = (await stat(abs)).isDirectory();
        if (exists) {
          const real = await realpath(abs);
          if (!isWithin(this.realRoot ?? this.root, real)) {
            exists = false;
          }
        }
      } catch {
        exists = false;
      }
      let entryCount = 0;
      if (exists) {
        if (isEntryPreset(section.preset)) {
          entryCount = await this.countEntryDirectories(abs);
        } else if (section.preset === 'creature') {
          entryCount = await this.countCreatureSpecies(
            abs,
            section.baseFile ?? DEFAULT_BASE_FILE
          );
        } else if (section.preset === 'history') {
          entryCount = await this.countHistoryEvents(abs);
        } else if (section.preset === 'map') {
          entryCount = await this.countMaps(abs);
        } else if (section.preset === 'basic' || section.preset === 'custom-tree') {
          entryCount = await this.countFiles(abs);
        }
      }
      sections.push({
        ...section,
        exists,
        implemented: SECTION_IMPLEMENTED.has(section.preset),
        entryCount
      });
    }
    return { root: this.root, title: config.title, sections };
  }

  private async countFiles(dir: string, limit = 5000): Promise<number> {
    let count = 0;
    const walk = async (current: string): Promise<void> => {
      if (count >= limit) {
        return;
      }
      let entries;
      try {
        entries = await readdir(current, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (count >= limit || isSkipped(entry.name) || entry.isSymbolicLink()) {
          continue;
        }
        if (entry.isDirectory()) {
          await walk(join(current, entry.name));
        } else if (entry.isFile()) {
          count += 1;
        }
      }
    };
    await walk(dir);
    return count;
  }

  private async countMaps(dir: string): Promise<number> {
    try {
      const entries = await readdir(dir, { withFileTypes: true });
      let count = 0;
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.isSymbolicLink() || isSkipped(entry.name)) {
          continue;
        }
        if (existsSync(join(dir, entry.name, 'map.json'))) {
          count += 1;
        }
      }
      return count;
    } catch {
      return 0;
    }
  }

  private async countEntryDirectories(dir: string): Promise<number> {
    try {
      const entries = await readdir(dir, { withFileTypes: true });
      return entries.filter(
        (entry) => entry.isDirectory() && !entry.isSymbolicLink() && !isSkipped(entry.name)
      ).length;
    } catch {
      return 0;
    }
  }

  private async countHistoryEvents(dir: string, limit = 5000): Promise<number> {
    let count = 0;
    const walk = async (current: string): Promise<void> => {
      if (count >= limit) {
        return;
      }
      let entries;
      try {
        entries = await readdir(current, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (count >= limit || isSkipped(entry.name) || entry.isSymbolicLink()) {
          continue;
        }
        const abs = join(current, entry.name);
        if (entry.isDirectory()) {
          await walk(abs);
        } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
          count += 1;
        }
      }
    };
    for (const era of Object.values(HISTORY_ERA_DIRS)) {
      await walk(join(dir, era));
    }
    return count;
  }

  private async countCreatureSpecies(
    dir: string,
    baseName: string,
    limit = 5000
  ): Promise<number> {
    let count = 0;
    const walk = async (current: string, depth: number): Promise<void> => {
      if (count >= limit) {
        return;
      }
      let entries;
      try {
        entries = await readdir(current, { withFileTypes: true });
      } catch {
        return;
      }
      const hasBase = entries.some(
        (entry) => entry.isFile() && entry.name === baseName
      );
      if (depth === 7 || hasBase) {
        count += 1;
        return;
      }
      for (const entry of entries) {
        if (count >= limit || isSkipped(entry.name) || entry.isSymbolicLink()) {
          continue;
        }
        if (entry.isDirectory()) {
          await walk(join(current, entry.name), depth + 1);
        }
      }
    };
    await walk(dir, 0);
    return count;
  }

  private absWorldPath(rel: string): string {
    const normalized = normalizeWorldPath(rel);
    return join(this.root, ...normalized.split('/'));
  }

  private assertInside(parent: string, child: string): void {
    if (!isWithin(parent, child)) {
      throw new AppError('PATH_ESCAPE', '路径越界');
    }
  }

  private async assertRealPathInside(abs: string, mustExist: boolean): Promise<string> {
    const root = this.root;
    if (mustExist) {
      let real: string;
      try {
        real = await realpath(abs);
      } catch {
        throw new AppError('PATH_NOT_FOUND', '文件或目录不存在');
      }
      const realRoot = this.realRoot ?? (await realpath(root));
      this.assertInside(realRoot, real);
      return real;
    }
    const parent = dirname(abs);
    let realParent: string;
    try {
      realParent = await realpath(parent);
    } catch {
      throw new AppError('PATH_NOT_FOUND', '上级目录不存在');
    }
    const realRoot = this.realRoot ?? (await realpath(root));
    this.assertInside(realRoot, realParent);
    return join(realParent, basename(abs));
  }

  private sectionByPath(rel: string): WorldSectionConfig {
    const normalized = normalizeWorldPath(rel);
    const abs = join(this.root, ...normalized.split('/'));
    const sections = this.sortedSections();
    for (const section of sections) {
      const sectionAbs = join(this.root, ...section.path.split('/'));
      if (isWithin(sectionAbs, abs)) {
        return section;
      }
    }
    throw new AppError('PATH_OUTSIDE_SECTION', '路径不在任何板块目录内');
  }

  private async sectionRoot(sectionId: string): Promise<{ section: WorldSectionConfig; abs: string }> {
    const section = this.sortedSections().find((item) => item.id === sectionId);
    if (!section) {
      throw new AppError('SECTION_NOT_FOUND', '找不到这个板块');
    }
    const abs = join(this.root, ...section.path.split('/'));
    this.assertInside(this.root, abs);
    return { section, abs };
  }

  async listTree(sectionId: string): Promise<FileNode[]> {
    const { section, abs } = await this.sectionRoot(sectionId);
    let info;
    try {
      info = await stat(abs);
    } catch {
      return [];
    }
    if (!info.isDirectory()) {
      return [];
    }
    await this.assertRealPathInside(abs, true);
    let remaining = MAX_TREE_NODES;
    const walk = async (dir: string, relDir: string): Promise<FileNode[]> => {
      const entries = await readdir(dir, { withFileTypes: true });
      const nodes: FileNode[] = [];
      for (const entry of entries) {
        if (remaining <= 0) {
          break;
        }
        if (isSkipped(entry.name) || entry.isSymbolicLink()) {
          continue;
        }
        const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
        const childAbs = join(dir, entry.name);
        if (entry.isDirectory()) {
          remaining -= 1;
          const children = await walk(childAbs, rel);
          nodes.push({
            name: entry.name,
            path: toPosixPath(rel),
            kind: 'directory',
            size: 0,
            mtime: 0,
            children
          });
        } else if (entry.isFile()) {
          remaining -= 1;
          let fileStat;
          try {
            fileStat = await stat(childAbs);
          } catch {
            continue;
          }
          nodes.push({
            name: entry.name,
            path: toPosixPath(rel),
            kind: 'file',
            size: fileStat.size,
            mtime: fileStat.mtimeMs
          });
        }
      }
      nodes.sort(sortNodes);
      return nodes;
    };
    const prelude = section.path;
    const nodes = await walk(abs, prelude);
    return nodes;
  }

  async listSectionEntries(sectionId: string): Promise<SectionEntry[]> {
    const { section, abs } = await this.sectionRoot(sectionId);
    if (!isEntryPreset(section.preset)) {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不包含条目卡片');
    }
    let info;
    try {
      info = await stat(abs);
    } catch {
      return [];
    }
    if (!info.isDirectory()) {
      return [];
    }
    await this.assertRealPathInside(abs, true);
    const baseName = section.baseFile ?? DEFAULT_BASE_FILE;
    const directories = (await readdir(abs, { withFileTypes: true }))
      .filter(
        (entry) => entry.isDirectory() && !entry.isSymbolicLink() && !isSkipped(entry.name)
      )
      .slice(0, CARD_SECTION_LIMIT);
    const entries: SectionEntry[] = [];
    for (const directory of directories) {
      entries.push(await this.readSectionEntry(section, directory.name, baseName));
    }
    return entries;
  }

  private async readSectionEntry(
    section: WorldSectionConfig,
    dirName: string,
    baseName: string
  ): Promise<SectionEntry> {
    const path = `${section.path}/${dirName}`;
    const basePath = `${path}/${baseName}`;
    const baseAbs = join(this.root, ...basePath.split('/'));
    let baseExists = false;
    let data: Record<string, unknown> | null = null;
    let error: string | null = null;
    try {
      const info = await stat(baseAbs);
      if (!info.isFile()) {
        error = '基础档案不是文件';
      } else {
        baseExists = true;
        const content = await readFile(baseAbs, 'utf8');
        const frontmatter = parseFrontmatter(content);
        if (frontmatter.error) {
          error = frontmatter.error;
        } else {
          data = frontmatter.data ?? {};
        }
      }
    } catch {
      error = '基础档案缺失';
    }
    return {
      path,
      dirName,
      basePath,
      baseExists,
      name:
        section.preset === 'custom-card' || section.preset === 'custom-timeline'
          ? asString(data?.title) ?? dirName
          : asString(data?.name) ?? dirName,
      data,
      error,
      avatarPath: await this.resolveAvatarPath(path, data)
    };
  }

  private async resolveAvatarPath(
    entryPath: string,
    data: Record<string, unknown> | null
  ): Promise<string | null> {
    const value = asString(data?.avatar);
    if (!value || !isImagePath(value)) {
      return null;
    }
    const resolved = resolveWithin(entryPath, value);
    if (!resolved || !resolved.startsWith(`${entryPath}/`)) {
      return null;
    }
    try {
      const info = await stat(join(this.root, ...resolved.split('/')));
      return info.isFile() ? resolved : null;
    } catch {
      return null;
    }
  }

  async createSectionEntry(input: CreateSectionEntryInput): Promise<CreateSectionEntryResult> {
    const { section, abs } = await this.sectionRoot(input.sectionId);
    if (!isEntryPreset(section.preset)) {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不包含条目卡片');
    }
    const nameError = validateEntryName(input.name);
    if (nameError) {
      throw new AppError('NAME_INVALID', nameError);
    }
    if (section.preset === 'custom-card' || section.preset === 'custom-timeline') {
      const title = validateCardText(input.title ?? input.name, 'title', 120);
      if (!title) {
        throw new AppError('INVALID_ARGUMENT', '卡片标题不能为空');
      }
      validateCardText(input.description ?? '', 'description', 4000);
      if (section.preset === 'custom-timeline') {
        validateCardText(input.date ?? '', 'date', 100);
      }
    }
    const targetRel = `${section.path}/${input.name}`;
    this.sectionByPath(targetRel);
    if (!existsSync(abs)) {
      await mkdir(abs, { recursive: true });
    }
    const realSection = await realpath(abs);
    this.assertInside(this.realRoot ?? this.root, realSection);
    const targetAbs = join(abs, input.name);
    if (existsSync(targetAbs)) {
      throw new AppError('ENTRY_EXISTS', '同名条目或文件已存在');
    }
    await mkdir(targetAbs);
    const baseName = section.baseFile ?? DEFAULT_BASE_FILE;
    try {
      let content: string;
      if (section.preset === 'custom-card' || section.preset === 'custom-timeline') {
        content = customEntryTemplate(section, input);
      } else if (isCardPreset(section.preset)) {
        content = sectionTemplate(section.preset, input.name);
      } else {
        throw new AppError('SECTION_PRESET_INVALID', '这个板块不支持条目卡片');
      }
      await writeFile(join(targetAbs, baseName), content, {
        encoding: 'utf8',
        flag: 'wx'
      });
    } catch (error) {
      await rm(targetAbs, { recursive: true, force: true }).catch(() => undefined);
      throw new AppError(
        'ENTRY_CREATE_FAILED',
        '无法创建基础档案',
        error instanceof Error ? error.message : undefined
      );
    }
    return {
      path: toPosixPath(targetRel),
      basePath: toPosixPath(`${targetRel}/${baseName}`)
    };
  }

  async updateSectionEntry(input: UpdateSectionEntryInput): Promise<void> {
    const { section } = await this.sectionRoot(input.sectionId);
    if (section.preset !== 'custom-card' && section.preset !== 'custom-timeline') {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不支持自定义卡片');
    }
    const rel = normalizeWorldPath(input.path);
    if (dirnameWorldPath(rel) !== section.path) {
      throw new AppError('PATH_OUTSIDE_SECTION', '条目路径不属于这个板块');
    }
    const title = validateCardText(input.title, 'title', 120);
    if (!title) {
      throw new AppError('INVALID_ARGUMENT', '卡片标题不能为空');
    }
    const description = validateCardText(input.description, 'description', 4000);
    const date = validateCardText(input.date ?? '', 'date', 100);
    const basePath = `${rel}/${section.baseFile ?? DEFAULT_BASE_FILE}`;
    const abs = await this.assertRealPathInside(this.absWorldPath(basePath), true);
    const content = await readFile(abs, 'utf8');
    const parsed = parseFrontmatter(content);
    if (!parsed.exists || parsed.error || parsed.data === null) {
      throw new AppError('FRONTMATTER_INVALID', '无法更新无效的基础档案');
    }
    const tags = Object.fromEntries(
      (section.facetGroups ?? []).map((group) => [
        group.id,
        normalizeTagValues(input.tags[group.id])
      ])
    );
    let updated = setFrontmatterField(content, 'title', title);
    updated = setFrontmatterField(updated, 'description', description);
    updated = setFrontmatterField(updated, 'tags', tags);
    if (section.preset === 'custom-timeline') {
      updated = setFrontmatterField(updated, 'date', date);
    }
    await writeFile(abs, updated, 'utf8');
  }

  async listCreatureTree(sectionId: string): Promise<CreatureSnapshot> {
    const { section, abs } = await this.sectionRoot(sectionId);
    if (section.preset !== 'creature') {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不是生物板块');
    }
    const levels = normalizeCreatureLevels(section.levels);
    const baseName = section.baseFile ?? DEFAULT_BASE_FILE;
    const root: CreatureTaxonNode = {
      kind: 'taxon',
      name: section.title,
      path: section.path,
      depth: 0,
      notePath: null,
      noteExists: false,
      summary: '',
      error: null,
      children: [],
      speciesCount: 0,
      taxonCount: 0
    };
    const species: CreatureSpeciesNode[] = [];
    const warnings: string[] = [];
    let info;
    try {
      info = await stat(abs);
    } catch {
      return {
        sectionId: section.id,
        levels,
        tree: root,
        species,
        warnings: ['生物板块目录不存在']
      };
    }
    if (!info.isDirectory()) {
      throw new AppError('SECTION_PRESET_INVALID', '生物板块路径不是目录');
    }
    await this.assertRealPathInside(abs, true);

    let nodes = 0;
    let stopped = false;
    let deepWarning = false;

    const readSpecies = async (
      dirAbs: string,
      relDir: string,
      names: string[],
      depth: number
    ): Promise<CreatureSpeciesNode> => {
      const dirName = names.at(-1) ?? relDir.split('/').at(-1) ?? '';
      const basePath = `${relDir}/${baseName}`;
      let baseExists = false;
      let data: Record<string, unknown> | null = null;
      let error: string | null = null;
      try {
        const baseInfo = await stat(join(dirAbs, baseName));
        if (!baseInfo.isFile()) {
          error = '基础档案不是文件';
        } else {
          baseExists = true;
          const content = await readFile(join(dirAbs, baseName), 'utf8');
          const frontmatter = parseFrontmatter(content);
          if (frontmatter.error) {
            error = frontmatter.error;
          } else {
            data = frontmatter.data ?? {};
          }
        }
      } catch {
        error = '基础档案缺失';
      }
      const imageValue = asString(data?.image) ?? asString(data?.avatar);
      let imagePath: string | null = null;
      if (imageValue && isImagePath(imageValue)) {
        const resolved = resolveWithin(relDir, imageValue);
        if (resolved && resolved.startsWith(`${relDir}/`)) {
          try {
            const imageInfo = await stat(join(this.root, ...resolved.split('/')));
            if (imageInfo.isFile()) {
              imagePath = resolved;
            }
          } catch {
            imagePath = null;
          }
        }
      }
      const speciesWarnings: string[] = [];
      if (depth !== 7) {
        speciesWarnings.push(`物种应放在第 7 级, 当前位于第 ${depth} 级`);
      }
      const type = asString(data?.type);
      if (type && type !== 'creature') {
        speciesWarnings.push(`类型应为 creature, 当前为 ${type}`);
      }
      return {
        kind: 'species',
        path: relDir,
        basePath,
        dirName,
        depth,
        taxonPath: names,
        name: asString(data?.name) ?? dirName,
        aliases: fieldStrings(data, 'aliases'),
        summary: asString(data?.summary) ?? '',
        imagePath,
        habitat: asString(data?.habitat) ?? '',
        diet: asString(data?.diet) ?? '',
        size: asString(data?.size) ?? '',
        danger: asString(data?.danger) ?? '',
        tags: fieldStrings(data, 'tags'),
        baseExists,
        error,
        warnings: speciesWarnings
      };
    };

    const readTaxonNote = async (
      dirAbs: string,
      relDir: string
    ): Promise<{
      notePath: string;
      noteExists: boolean;
      summary: string;
      error: string | null;
    }> => {
      const notePath = `${relDir}/${CREATURE_NOTE_FILE}`;
      try {
        const noteInfo = await stat(join(dirAbs, CREATURE_NOTE_FILE));
        if (!noteInfo.isFile()) {
          return { notePath, noteExists: false, summary: '', error: null };
        }
        const content = await readFile(join(dirAbs, CREATURE_NOTE_FILE), 'utf8');
        const frontmatter = parseFrontmatter(content);
        if (frontmatter.error) {
          return { notePath, noteExists: true, summary: '', error: frontmatter.error };
        }
        return {
          notePath,
          noteExists: true,
          summary: asString(frontmatter.data?.summary) ?? '',
          error: null
        };
      } catch {
        return { notePath, noteExists: false, summary: '', error: null };
      }
    };

    const scan = async (
      dirAbs: string,
      relDir: string,
      names: string[],
      depth: number
    ): Promise<CreatureNode | null> => {
      if (nodes >= MAX_CREATURE_NODES || species.length >= MAX_CREATURE_SPECIES) {
        if (!stopped) {
          stopped = true;
          warnings.push(
            `分类数量超过上限, 只显示前 ${MAX_CREATURE_SPECIES} 个物种和 ${MAX_CREATURE_NODES} 个节点`
          );
        }
        return null;
      }
      nodes += 1;
      let dirEntries;
      try {
        dirEntries = await readdir(dirAbs, { withFileTypes: true });
      } catch {
        return null;
      }
      const baseInfo = dirEntries.find(
        (entry) => entry.isFile() && entry.name === baseName
      );
      if (baseInfo || depth >= 7) {
        if (
          depth >= 7 &&
          !deepWarning &&
          dirEntries.some(
            (entry) =>
              entry.isDirectory() && !entry.isSymbolicLink() && !isSkipped(entry.name)
          )
        ) {
          deepWarning = true;
          warnings.push('存在超过 7 级的目录, 更深层内容没有显示');
        }
        const item = await readSpecies(dirAbs, relDir, names, depth);
        if (baseInfo && depth < 7) {
          const subdirectories = dirEntries.filter(
            (entry) =>
              entry.isDirectory() && !entry.isSymbolicLink() && !isSkipped(entry.name)
          ).length;
          if (subdirectories > 0) {
            item.warnings.push(
              `物种目录内还有 ${subdirectories} 个子目录, 未纳入分类树`
            );
          }
        }
        species.push(item);
        return item;
      }
      const note = await readTaxonNote(dirAbs, relDir);
      const children: CreatureNode[] = [];
      for (const entry of dirEntries) {
        if (nodes >= MAX_CREATURE_NODES || species.length >= MAX_CREATURE_SPECIES) {
          break;
        }
        if (
          !entry.isDirectory() ||
          entry.isSymbolicLink() ||
          isSkipped(entry.name)
        ) {
          continue;
        }
        const child = await scan(
          join(dirAbs, entry.name),
          `${relDir}/${entry.name}`,
          [...names, entry.name],
          depth + 1
        );
        if (child) {
          children.push(child);
        }
      }
      children.sort((a, b) => collator.compare(a.name, b.name));
      return {
        kind: 'taxon',
        name: names.at(-1) ?? section.title,
        path: relDir,
        depth,
        notePath: note.notePath,
        noteExists: note.noteExists,
        summary: note.summary,
        error: note.error,
        children,
        ...summarizeCreatureNodes(children)
      };
    };

    const rootEntries = await readdir(abs, { withFileTypes: true });
    for (const entry of rootEntries) {
      if (nodes >= MAX_CREATURE_NODES || species.length >= MAX_CREATURE_SPECIES) {
        break;
      }
      if (!entry.isDirectory() || entry.isSymbolicLink() || isSkipped(entry.name)) {
        continue;
      }
      const child = await scan(
        join(abs, entry.name),
        `${section.path}/${entry.name}`,
        [entry.name],
        1
      );
      if (child) {
        root.children.push(child);
      }
    }
    root.children.sort((a, b) => collator.compare(a.name, b.name));
    Object.assign(root, summarizeCreatureNodes(root.children));
    species.sort((a, b) => collator.compare(a.name, b.name));
    return {
      sectionId: section.id,
      levels,
      tree: root,
      species,
      warnings
    };
  }

  async createCreature(input: CreateCreatureInput): Promise<CreateCreatureResult> {
    const { section, abs } = await this.sectionRoot(input.sectionId);
    if (section.preset !== 'creature') {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不是生物板块');
    }
    const nameError = validateEntryName(input.name);
    if (nameError) {
      throw new AppError('NAME_INVALID', nameError);
    }
    if (
      !Array.isArray(input.taxonPath) ||
      input.taxonPath.length !== 6 ||
      input.taxonPath.some((item) => typeof item !== 'string')
    ) {
      throw new AppError('CREATURE_INVALID', '物种需要完整的前六级分类');
    }
    const taxonNames = input.taxonPath.map((item) => item.trim());
    for (const [index, name] of taxonNames.entries()) {
      const error = validateEntryName(name);
      if (error) {
        throw new AppError(
          'CREATURE_INVALID',
          `第 ${index + 1} 级分类无效: ${error}`
        );
      }
    }
    const baseName = section.baseFile ?? DEFAULT_BASE_FILE;
    if (!existsSync(abs)) {
      await mkdir(abs, { recursive: true });
    }
    await this.assertRealPathInside(abs, true);
    const createdDirs: string[] = [];
    let currentAbs = abs;
    let currentRel = section.path;
    try {
      for (const name of taxonNames) {
        const nextAbs = join(currentAbs, name);
        const nextRel = `${currentRel}/${name}`;
        let exists = false;
        try {
          const itemInfo = await stat(nextAbs);
          exists = itemInfo.isDirectory();
          if (!exists) {
            throw new AppError('CREATURE_CONFLICT', `分类位置被文件占用: ${nextRel}`);
          }
        } catch (error) {
          if (error instanceof AppError) {
            throw error;
          }
        }
        if (exists) {
          if (existsSync(join(nextAbs, baseName))) {
            throw new AppError(
              'CREATURE_CONFLICT',
              `「${name}」已经是物种目录, 不能继续作为分类`
            );
          }
        } else {
          if (existsSync(nextAbs)) {
            throw new AppError('CREATURE_CONFLICT', `路径已存在: ${nextRel}`);
          }
          await mkdir(nextAbs);
          createdDirs.push(nextRel);
          await writeFile(join(nextAbs, CREATURE_NOTE_FILE), taxonTemplate(name, ''), {
            encoding: 'utf8',
            flag: 'wx'
          });
        }
        currentAbs = nextAbs;
        currentRel = nextRel;
      }
      const speciesAbs = join(currentAbs, input.name);
      const speciesRel = `${currentRel}/${input.name}`;
      if (existsSync(speciesAbs)) {
        throw new AppError('CREATURE_EXISTS', '这个分类下已有同名物种或目录');
      }
      await mkdir(speciesAbs);
      createdDirs.push(speciesRel);
      await writeFile(
        join(speciesAbs, baseName),
        creatureTemplate(input.name, input.summary?.trim() ?? ''),
        { encoding: 'utf8', flag: 'wx' }
      );
      return {
        path: toPosixPath(speciesRel),
        basePath: toPosixPath(`${speciesRel}/${baseName}`),
        createdTaxa: createdDirs.slice(0, -1).map(toPosixPath)
      };
    } catch (error) {
      for (const rel of createdDirs.reverse()) {
        await rm(join(this.root, ...rel.split('/')), {
          recursive: true,
          force: true
        }).catch(() => undefined);
      }
      throw error;
    }
  }

  async createTaxon(input: CreateTaxonInput): Promise<CreateTaxonResult> {
    const { section, abs } = await this.sectionRoot(input.sectionId);
    if (section.preset !== 'creature') {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不是生物板块');
    }
    const nameError = validateEntryName(input.name);
    if (nameError) {
      throw new AppError('NAME_INVALID', nameError);
    }
    const parentRel = input.parentPath
      ? normalizeWorldPath(input.parentPath).replace(/\/+$/, '')
      : section.path;
    if (parentRel !== section.path && !parentRel.startsWith(`${section.path}/`)) {
      throw new AppError('CREATURE_INVALID', '分类必须位于生物板块内');
    }
    const depth =
      parentRel === section.path
        ? 0
        : parentRel.slice(section.path.length + 1).split('/').length;
    if (depth >= 6) {
      throw new AppError('CREATURE_INVALID', '最多创建到第 6 级分类, 第 7 级是物种');
    }
    const parentAbs = join(this.root, ...parentRel.split('/'));
    if (!existsSync(abs)) {
      await mkdir(abs, { recursive: true });
    }
    let parentInfo;
    try {
      parentInfo = await stat(parentAbs);
    } catch {
      throw new AppError('PATH_NOT_FOUND', '上级分类不存在');
    }
    if (!parentInfo.isDirectory()) {
      throw new AppError('CREATURE_INVALID', '上级分类不是目录');
    }
    await this.assertRealPathInside(parentAbs, true);
    const baseName = section.baseFile ?? DEFAULT_BASE_FILE;
    if (existsSync(join(parentAbs, baseName))) {
      throw new AppError('CREATURE_INVALID', '物种目录不能再创建子分类');
    }
    const targetAbs = join(parentAbs, input.name);
    const targetRel = `${parentRel}/${input.name}`;
    if (existsSync(targetAbs)) {
      throw new AppError('CREATURE_EXISTS', '同名分类或文件已存在');
    }
    await mkdir(targetAbs);
    try {
      await writeFile(
        join(targetAbs, CREATURE_NOTE_FILE),
        taxonTemplate(input.name, input.summary?.trim() ?? ''),
        { encoding: 'utf8', flag: 'wx' }
      );
    } catch (error) {
      await rm(targetAbs, { recursive: true, force: true }).catch(() => undefined);
      throw new AppError(
        'CREATURE_CREATE_FAILED',
        '无法创建分类说明',
        error instanceof Error ? error.message : undefined
      );
    }
    return {
      path: toPosixPath(targetRel),
      notePath: toPosixPath(`${targetRel}/${CREATURE_NOTE_FILE}`)
    };
  }

  async createTaxonNote(input: CreateTaxonNoteInput): Promise<CreateTaxonNoteResult> {
    const { section } = await this.sectionRoot(input.sectionId);
    if (section.preset !== 'creature') {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不是生物板块');
    }
    const targetRel = normalizeWorldPath(input.path);
    if (targetRel === section.path || !targetRel.startsWith(`${section.path}/`)) {
      throw new AppError('CREATURE_INVALID', '分类说明必须位于生物板块的分类目录内');
    }
    const depth = targetRel.slice(section.path.length + 1).split('/').length;
    if (depth < 1 || depth > 6) {
      throw new AppError('CREATURE_INVALID', '只有前六级分类需要分类说明');
    }
    const targetAbs = join(this.root, ...targetRel.split('/'));
    let targetInfo;
    try {
      targetInfo = await stat(targetAbs);
    } catch {
      throw new AppError('PATH_NOT_FOUND', '分类目录不存在');
    }
    if (!targetInfo.isDirectory()) {
      throw new AppError('CREATURE_INVALID', '分类说明只能放在分类目录内');
    }
    await this.assertRealPathInside(targetAbs, true);
    const baseName = section.baseFile ?? DEFAULT_BASE_FILE;
    if (existsSync(join(targetAbs, baseName))) {
      throw new AppError('CREATURE_INVALID', '物种目录不需要分类说明');
    }
    const notePath = toPosixPath(`${targetRel}/${CREATURE_NOTE_FILE}`);
    const noteAbs = join(targetAbs, CREATURE_NOTE_FILE);
    if (existsSync(noteAbs)) {
      const noteInfo = await stat(noteAbs);
      if (!noteInfo.isFile()) {
        throw new AppError('CREATURE_INVALID', '分类说明位置已被占用');
      }
      return { path: targetRel, notePath, created: false };
    }
    const name = targetRel.split('/').at(-1) ?? section.title;
    try {
      await writeFile(noteAbs, taxonTemplate(name, ''), {
        encoding: 'utf8',
        flag: 'wx'
      });
    } catch (error) {
      if (existsSync(noteAbs)) {
        return { path: targetRel, notePath, created: false };
      }
      throw new AppError(
        'CREATURE_CREATE_FAILED',
        '无法创建分类说明',
        error instanceof Error ? error.message : undefined
      );
    }
    return { path: targetRel, notePath, created: true };
  }

  private async mapContext(sectionId: string): Promise<MapSectionContext> {
    const { section, abs } = await this.sectionRoot(sectionId);
    if (section.preset !== 'map') {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不是地图板块');
    }
    return {
      root: this.root,
      realRoot: this.realRoot ?? this.root,
      section,
      abs
    };
  }

  async listMaps(sectionId: string): Promise<MapSnapshot> {
    return listMaps(await this.mapContext(sectionId));
  }

  async readMap(sectionId: string, slug: string): Promise<MapDetail> {
    return readMapDetail(await this.mapContext(sectionId), slug);
  }

  async createMap(input: CreateMapInput): Promise<CreateMapResult> {
    const nameError = validateEntryName(input.name.trim());
    if (nameError) {
      throw new AppError('NAME_INVALID', nameError);
    }
    return createMap(await this.mapContext(input.sectionId), input);
  }

  async saveMapLayer(input: SaveMapLayerInput): Promise<void> {
    return saveMapLayer(await this.mapContext(input.sectionId), input);
  }

  async updateMapMeta(input: UpdateMapMetaInput): Promise<void> {
    return updateMapMeta(await this.mapContext(input.sectionId), input);
  }

  async renameMap(input: RenameMapInput): Promise<RenameMapResult> {
    return renameMap(await this.mapContext(input.sectionId), input);
  }

  async updateMapOrganization(
    input: UpdateMapOrganizationInput
  ): Promise<WorldInfo> {
    const config = this.worldConfig;
    const section = config.sections.find((item) => item.id === input.sectionId);
    if (!section) {
      throw new AppError('SECTION_NOT_FOUND', '找不到这个板块');
    }
    if (section.preset !== 'map') {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不是地图板块');
    }
    const primary = typeof input.primaryMapId === 'string'
      ? input.primaryMapId.trim()
      : '';
    const pinned = [
      ...new Set(
        (Array.isArray(input.pinnedMapIds) ? input.pinnedMapIds : [])
          .filter((id): id is string => typeof id === 'string')
          .map((id) => id.trim())
          .filter(Boolean)
      )
    ]
      .filter((id) => id !== primary)
      .slice(0, 40);
    if (primary) {
      section.primaryMapId = primary;
    } else {
      delete section.primaryMapId;
    }
    section.pinnedMapIds = pinned;
    await this.writeConfigFile();
    return this.info();
  }

  async mapImageInfo(absInput: string): Promise<PickMapImageResult> {
    const path = resolve(absInput);
    let info;
    try {
      info = await stat(path);
    } catch {
      throw new AppError('MAP_IMAGE_MISSING', '找不到选择的底图');
    }
    if (!info.isFile()) {
      throw new AppError('MAP_IMAGE_INVALID', '底图不是文件');
    }
    const extension = extname(path).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(extension)) {
      throw new AppError('MAP_IMAGE_INVALID', '底图只支持 PNG, JPG, WebP 和 GIF');
    }
    const dimensions = await readImageFileDimensions(path);
    return {
      path,
      name: basename(path),
      width: dimensions.width,
      height: dimensions.height,
      size: info.size
    };
  }

  async updateCreatureLevels(sectionId: string, levels: string[]): Promise<WorldInfo> {
    const config = this.worldConfig;
    const section = config.sections.find((item) => item.id === sectionId);
    if (!section) {
      throw new AppError('SECTION_NOT_FOUND', '找不到这个板块');
    }
    if (section.preset !== 'creature') {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不是生物板块');
    }
    if (!Array.isArray(levels) || levels.length !== 7) {
      throw new AppError('CREATURE_INVALID', '分类层级必须正好是 7 个');
    }
    const normalized = levels.map((level) => level.trim());
    for (const [index, level] of normalized.entries()) {
      if (!level) {
        throw new AppError('CREATURE_INVALID', `第 ${index + 1} 级名称不能为空`);
      }
      if (level.length > 24) {
        throw new AppError('CREATURE_INVALID', `第 ${index + 1} 级名称不能超过 24 个字符`);
      }
      if (/[\r\n\t]/.test(level)) {
        throw new AppError('CREATURE_INVALID', '分类层级名称不能包含换行或制表符');
      }
    }
    section.levels = [...normalized];
    await this.writeConfigFile();
    return this.info();
  }

  async listHistoryEvents(sectionId: string): Promise<HistorySnapshot> {
    const { section, abs } = await this.sectionRoot(sectionId);
    if (section.preset !== 'history') {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不是历史板块');
    }
    let info;
    try {
      info = await stat(abs);
    } catch {
      return {
        events: [],
        calendarPath: toPosixPath(
          `${section.path}/${section.calendar ?? 'date.json'}`
        ),
        calendarName: null,
        calendarError: '历史板块目录不存在',
        warnings: []
      };
    }
    if (!info.isDirectory()) {
      throw new AppError('SECTION_PRESET_INVALID', '历史板块路径不是目录');
    }
    await this.assertRealPathInside(abs, true);

    const calendarName = section.calendar ?? 'date.json';
    const calendarPath = toPosixPath(`${section.path}/${calendarName}`);
    let calendarDisplayName: string | null = null;
    let calendarError: string | null = null;
    try {
      const text = await readFile(join(abs, calendarName), 'utf8');
      const parsed = parseHistoryCalendar(text);
      calendarDisplayName = parsed.calendar?.name ?? null;
      calendarError = parsed.error;
    } catch {
      calendarError = `历法文件缺失: ${calendarName}`;
    }

    const events: HistorySnapshot['events'] = [];
    const warnings: string[] = [];
    const walk = async (current: string, relDir: string, depth: number): Promise<void> => {
      if (events.length >= MAX_HISTORY_EVENTS || depth > 24) {
        return;
      }
      let entries;
      try {
        entries = await readdir(current, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (events.length >= MAX_HISTORY_EVENTS) {
          warnings.push(`事件数量超过 ${MAX_HISTORY_EVENTS}, 只显示前 ${MAX_HISTORY_EVENTS} 个`);
          return;
        }
        if (isSkipped(entry.name) || entry.isSymbolicLink()) {
          continue;
        }
        const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
        const childAbs = join(current, entry.name);
        if (entry.isDirectory()) {
          await walk(childAbs, rel, depth + 1);
          continue;
        }
        if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) {
          continue;
        }
        let fileInfo;
        try {
          fileInfo = await stat(childAbs);
        } catch {
          continue;
        }
        if (fileInfo.size > MAX_HISTORY_FILE_BYTES) {
          warnings.push(`${rel}: 文件过大, 已跳过`);
          continue;
        }
        let content: string;
        try {
          content = await readFile(childAbs, 'utf8');
        } catch {
          warnings.push(`${rel}: 无法读取`);
          continue;
        }
        const event = parseHistoryEventDocument({
          sectionPath: section.path,
          relativePath: rel,
          content
        });
        if (!event) {
          continue;
        }
        if (event.error) {
          warnings.push(`${rel}: ${event.error}`);
        }
        events.push(event);
      }
    };

    for (const era of Object.keys(HISTORY_ERA_DIRS) as HistoryEra[]) {
      await walk(join(abs, eraDirName(era)), eraDirName(era), 0);
    }

    const sorted = sortHistoryEvents(events);
    resolveHistoryEventParents(sorted);
    return {
      events: sorted,
      calendarPath,
      calendarName: calendarDisplayName,
      calendarError,
      warnings
    };
  }

  async createHistoryEvent(
    input: CreateHistoryEventInput
  ): Promise<CreateHistoryEventResult> {
    const { section, abs } = await this.sectionRoot(input.sectionId);
    if (section.preset !== 'history') {
      throw new AppError('SECTION_PRESET_INVALID', '这个板块不是历史板块');
    }
    const title = checkTitle(input.title);
    const nameError = validateEntryName(title);
    if (nameError) {
      throw new AppError('NAME_INVALID', nameError);
    }
    if (!Object.prototype.hasOwnProperty.call(HISTORY_ERA_DIRS, input.era)) {
      throw new AppError('ERA_INVALID', '无效的历史纪元');
    }
    const era = input.era;
    const large = input.large === true;
    let start = input.start;
    if (era === 'unknown') {
      start = null;
    } else {
      if (!start || !Number.isFinite(start.year)) {
        throw new AppError('START_REQUIRED', '事件需要起始年份');
      }
      const year = Math.trunc(start.year);
      if (era === 'before' && year > 0) {
        start = { ...start, year: -year };
      } else if (era === 'after' && year < 0) {
        throw new AppError('START_INVALID', '元年后事件不能使用负数年份');
      } else if (era === 'future' && year < 0) {
        throw new AppError('START_INVALID', '未来事件不能使用负数年份');
      }
      start = {
        year: era === 'before' ? -Math.abs(start.year) : Math.trunc(start.year),
        month:
          start.month !== null && start.month !== undefined && start.month >= 1
            ? Math.trunc(start.month)
            : null,
        day:
          start.day !== null && start.day !== undefined && start.day >= 1
            ? Math.trunc(start.day)
            : null
      };
    }

    let targetDirRel = `${section.path}/${eraDirName(era)}`;
    let targetRel = `${targetDirRel}/${title}`;
    let parentId = input.parentId?.trim() || null;
    if (input.parentPath) {
      const parentRel = normalizeWorldPath(input.parentPath);
      this.sectionByPath(parentRel);
      const parentFile = await this.readFile(parentRel);
      if (parentFile.kind !== 'text') {
        throw new AppError('PARENT_INVALID', '父事件不是可读取的文档');
      }
      const parentDirRel = dirnameWorldPath(parentRel);
      targetDirRel = parentDirRel;
      targetRel = `${parentDirRel}/${title}`;
      if (!parentId) {
        const parentFrontmatter = parseFrontmatter(parentFile.content ?? '');
        parentId =
          asString(parentFrontmatter.data?.id) ??
          asString(parentFrontmatter.data?.title) ??
          null;
      }
    }
    this.sectionByPath(targetRel);
    if (!existsSync(abs)) {
      await mkdir(abs, { recursive: true });
    }
    const realSection = await realpath(abs);
    this.assertInside(this.realRoot ?? this.root, realSection);
    const targetDirAbs = join(this.realRoot ?? this.root, ...targetDirRel.split('/'));
    this.assertInside(realSection, targetDirAbs);
    const targetAbs = join(targetDirAbs, title);
    if (existsSync(targetAbs)) {
      throw new AppError('ENTRY_EXISTS', '同名事件已存在');
    }
    await mkdir(targetDirAbs, { recursive: true });
    await mkdir(targetAbs);
    try {
      await writeFile(
        join(targetAbs, HISTORY_OVERVIEW_FILE),
        historyEventTemplate(title, era, start, large, parentId),
        { encoding: 'utf8', flag: 'wx' }
      );
    } catch (error) {
      await rm(targetAbs, { recursive: true, force: true }).catch(() => undefined);
      throw new AppError(
        'ENTRY_CREATE_FAILED',
        '无法创建事件文档',
        error instanceof Error ? error.message : undefined
      );
    }
    return {
      path: toPosixPath(`${targetRel}/${HISTORY_OVERVIEW_FILE}`)
    };
  }

  async readFile(relInput: string): Promise<FileReadResult> {
    const rel = normalizeWorldPath(relInput);
    this.sectionByPath(rel);
    const abs = await this.assertRealPathInside(this.absWorldPath(rel), true);
    const info = await stat(abs);
    if (!info.isFile()) {
      throw new AppError('NOT_A_FILE', '这不是文件');
    }
    if (isImagePath(abs)) {
      return {
        path: rel,
        kind: 'image',
        size: info.size,
        mtime: info.mtimeMs,
        mime: mimeForPath(abs)
      };
    }
    if (info.size > MAX_TEXT_BYTES) {
      return { path: rel, kind: 'too-large', size: info.size, mtime: info.mtimeMs };
    }
    const buffer = await readFile(abs);
    if (buffer.subarray(0, 8192).includes(0)) {
      return {
        path: rel,
        kind: 'binary',
        size: info.size,
        mtime: info.mtimeMs,
        mime: mimeForPath(abs)
      };
    }
    let content = buffer.toString('utf8');
    if (content.startsWith('\uFEFF')) {
      content = content.slice(1);
    }
    return {
      path: rel,
      kind: 'text',
      size: info.size,
      mtime: info.mtimeMs,
      content
    };
  }

  async writeFile(relInput: string, content: string): Promise<{ mtime: number }> {
    const rel = normalizeWorldPath(relInput);
    this.sectionByPath(rel);
    if (typeof content !== 'string') {
      throw new AppError('CONTENT_INVALID', '文件内容无效');
    }
    if (Buffer.byteLength(content, 'utf8') > MAX_TEXT_BYTES * 2) {
      throw new AppError('FILE_TOO_LARGE', '文件过大, 无法保存');
    }
    const abs = await this.assertRealPathInside(this.absWorldPath(rel), true);
    const info = await stat(abs);
    if (!info.isFile()) {
      throw new AppError('NOT_A_FILE', '这不是文件');
    }
    await writeFile(abs, content, 'utf8');
    const next = await stat(abs);
    return { mtime: next.mtimeMs };
  }

  async createEntry(input: CreateEntryInput): Promise<{ path: string }> {
    const parentRel = normalizeWorldPath(input.parentPath);
    this.sectionByPath(parentRel);
    const nameError = validateEntryName(input.name);
    if (nameError) {
      throw new AppError('NAME_INVALID', nameError);
    }
    const parentAbs = await this.assertRealPathInside(this.absWorldPath(parentRel), true);
    const parentInfo = await stat(parentAbs);
    if (!parentInfo.isDirectory()) {
      throw new AppError('NOT_A_DIRECTORY', '上级路径不是目录');
    }
    const targetRel = `${parentRel}/${input.name}`;
    this.sectionByPath(targetRel);
    const targetAbs = join(parentAbs, input.name);
    this.assertInside(this.realRoot ?? this.root, targetAbs);
    if (existsSync(targetAbs)) {
      throw new AppError('ENTRY_EXISTS', '同名文件或目录已存在');
    }
    if (input.kind === 'directory') {
      await mkdir(targetAbs);
    } else {
      await writeFile(targetAbs, '', { encoding: 'utf8', flag: 'wx' });
    }
    return { path: toPosixPath(targetRel) };
  }

  async renameEntry(input: RenameEntryInput): Promise<{ path: string }> {
    const rel = normalizeWorldPath(input.path);
    const section = this.sectionByPath(rel);
    if (rel === section.path) {
      throw new AppError('PROTECTED_PATH', '不能重命名板块目录');
    }
    const nameError = validateEntryName(input.name);
    if (nameError) {
      throw new AppError('NAME_INVALID', nameError);
    }
    const abs = await this.assertRealPathInside(this.absWorldPath(rel), true);
    const targetRel = `${dirnameWorldPath(rel)}/${input.name}`;
    this.sectionByPath(targetRel);
    const targetAbs = join(dirname(abs), input.name);
    this.assertInside(this.realRoot ?? this.root, targetAbs);
    if (existsSync(targetAbs)) {
      throw new AppError('ENTRY_EXISTS', '同名文件或目录已存在');
    }
    await rename(abs, targetAbs);
    return { path: toPosixPath(targetRel) };
  }

  async moveEntry(input: MoveEntryInput): Promise<{ path: string }> {
    const rel = normalizeWorldPath(input.path);
    const section = this.sectionByPath(rel);
    if (rel === section.path) {
      throw new AppError('PROTECTED_PATH', '不能移动板块目录');
    }
    const targetParentRel = normalizeWorldPath(input.targetParentPath);
    const targetSection = this.sectionByPath(targetParentRel);
    if (targetSection.id !== section.id) {
      throw new AppError('MOVE_ACROSS_SECTIONS', '不能跨板块移动文件');
    }
    const abs = await this.assertRealPathInside(this.absWorldPath(rel), true);
    const targetParentAbs = await this.assertRealPathInside(
      this.absWorldPath(targetParentRel),
      true
    );
    const targetParentInfo = await stat(targetParentAbs);
    if (!targetParentInfo.isDirectory()) {
      throw new AppError('NOT_A_DIRECTORY', '目标路径不是目录');
    }
    if (isWithin(abs, targetParentAbs)) {
      throw new AppError('MOVE_INTO_SELF', '不能移动到自身或子目录');
    }
    if (dirnameWorldPath(rel) === targetParentRel) {
      return { path: rel };
    }
    const name = basenameWorldPath(rel);
    const targetRel = `${targetParentRel}/${name}`;
    const targetAbs = join(targetParentAbs, name);
    this.assertInside(this.realRoot ?? this.root, targetAbs);
    if (existsSync(targetAbs)) {
      throw new AppError('ENTRY_EXISTS', '目标目录已有同名文件或目录');
    }
    await rename(abs, targetAbs);
    return { path: toPosixPath(targetRel) };
  }

  async deleteEntry(relInput: string): Promise<void> {
    const rel = normalizeWorldPath(relInput);
    const section = this.sectionByPath(rel);
    if (rel === section.path) {
      throw new AppError('PROTECTED_PATH', '不能删除板块目录');
    }
    const abs = await this.assertRealPathInside(this.absWorldPath(rel), true);
    try {
      await shell.trashItem(abs);
    } catch (error) {
      throw new AppError(
        'TRASH_FAILED',
        '无法移到回收站',
        error instanceof Error ? error.message : undefined
      );
    }
  }

  async revealEntry(relInput: string): Promise<void> {
    const rel = normalizeWorldPath(relInput);
    this.sectionByPath(rel);
    const abs = await this.assertRealPathInside(this.absWorldPath(rel), true);
    shell.showItemInFolder(abs);
  }

  async openExternal(relInput: string): Promise<void> {
    const rel = normalizeWorldPath(relInput);
    this.sectionByPath(rel);
    const abs = await this.assertRealPathInside(this.absWorldPath(rel), true);
    const result = await shell.openPath(abs);
    if (result) {
      throw new AppError('OPEN_FAILED', '无法打开这个文件', result);
    }
  }

  async revealWorld(): Promise<void> {
    const result = await shell.openPath(this.root);
    if (result) {
      throw new AppError('OPEN_FAILED', '无法打开世界目录', result);
    }
  }

  async updateTitle(title: string): Promise<WorldInfo> {
    const config = this.worldConfig;
    config.title = checkTitle(title);
    await this.writeConfigFile();
    return this.info();
  }

  async updateSectionTitle(sectionId: string, title: string): Promise<WorldInfo> {
    const config = this.worldConfig;
    const section = config.sections.find((item) => item.id === sectionId);
    if (!section) {
      throw new AppError('SECTION_NOT_FOUND', '找不到这个板块');
    }
    section.title = checkTitle(title);
    await this.writeConfigFile();
    return this.info();
  }

  async deleteSection(sectionId: string): Promise<WorldInfo> {
    const config = this.worldConfig;
    const index = config.sections.findIndex((item) => item.id === sectionId);
    const section = config.sections[index];
    if (!section) {
      throw new AppError('SECTION_NOT_FOUND', '找不到这个板块');
    }
    if (!section.preset.startsWith('custom-')) {
      throw new AppError('PROTECTED_SECTION', '内置板块不能删除');
    }
    const source = join(this.root, ...section.path.split('/'));
    let temporary: string | null = null;
    if (existsSync(source)) {
      try {
        await this.assertRealPathInside(source, true);
        const candidate = join(this.root, `.worlder-delete-${section.id}`);
        if (existsSync(candidate)) {
          throw new AppError('SECTION_DELETE_FAILED', '删除暂存目录已存在');
        }
        await rename(source, candidate);
        temporary = candidate;
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }
        throw new AppError(
          'SECTION_DELETE_FAILED',
          '无法准备删除板块目录',
          error instanceof Error ? error.message : undefined
        );
      }
    }

    const rawSection = this.rawSections.get(section.id);
    config.sections.splice(index, 1);
    this.rawSections.delete(section.id);
    try {
      await this.writeConfigFile();
      if (temporary) {
        await shell.trashItem(temporary);
      }
    } catch (error) {
      config.sections.splice(index, 0, section);
      if (rawSection) {
        this.rawSections.set(section.id, rawSection);
      }
      await this.writeConfigFile().catch(() => undefined);
      if (temporary && existsSync(temporary) && !existsSync(source)) {
        await rename(temporary, source).catch(() => undefined);
      }
      throw new AppError(
        'SECTION_DELETE_FAILED',
        '删除板块失败, 已尝试恢复板块配置',
        error instanceof Error ? error.message : undefined
      );
    }
    return this.info();
  }

  async search(queryInput: string, signal?: AbortSignal): Promise<SearchResponse> {
    signal?.throwIfAborted();
    if (queryInput.length > 200) {
      throw new AppError('QUERY_TOO_LONG', '搜索词不能超过 200 个字符');
    }
    const query = queryInput.trim().toLowerCase();
    if (!query) {
      return { matches: [], fileCount: 0, truncated: false };
    }
    const files: Array<{ rel: string; abs: string }> = [];
    const root = this.root;
    const realRoot = this.realRoot ?? root;
    let fileBudget = MAX_SEARCH_FILES;
    const walk = async (dir: string, relDir: string): Promise<void> => {
      signal?.throwIfAborted();
      if (fileBudget <= 0) {
        return;
      }
      let entries;
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        signal?.throwIfAborted();
        if (fileBudget <= 0) {
          return;
        }
        if (isSkipped(entry.name) || entry.isSymbolicLink()) {
          continue;
        }
        const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
        const abs = join(dir, entry.name);
        if (entry.isDirectory()) {
          await walk(abs, rel);
        } else if (entry.isFile()) {
          if (isImagePath(abs)) {
            continue;
          }
          fileBudget -= 1;
          files.push({ rel: toPosixPath(rel), abs });
        }
      }
    };
    for (const section of this.sortedSections()) {
      signal?.throwIfAborted();
      const abs = join(root, ...section.path.split('/'));
      if (!existsSync(abs)) {
        continue;
      }
      try {
        const real = await realpath(abs);
        if (!isWithin(realRoot, real)) {
          continue;
        }
      } catch {
        continue;
      }
      await walk(abs, section.path);
    }

    const matches: SearchMatch[] = [];
    const seenFiles = new Set<string>();
    let truncated = false;
    for (const file of files) {
      signal?.throwIfAborted();
      if (matches.length >= MAX_SEARCH_RESULTS) {
        truncated = true;
        break;
      }
      let info;
      try {
        info = await stat(file.abs);
      } catch {
        continue;
      }
      if (info.size > MAX_SEARCH_FILE_BYTES) {
        continue;
      }
      let content: string;
      try {
        const buffer = await readFile(file.abs, { signal });
        if (buffer.subarray(0, 8192).includes(0)) {
          continue;
        }
        content = buffer.toString('utf8');
      } catch {
        continue;
      }
      const lines = content.split(/\r?\n/);
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index] ?? '';
        const column = line.toLowerCase().indexOf(query);
        if (column === -1) {
          continue;
        }
        seenFiles.add(file.rel);
        matches.push({
          path: file.rel,
          line: index + 1,
          column: column + 1,
          text: line.trim().slice(0, 400)
        });
        if (matches.length >= MAX_SEARCH_RESULTS) {
          truncated = true;
          break;
        }
      }
    }
    signal?.throwIfAborted();
    return { matches, fileCount: seenFiles.size, truncated };
  }

  async resolveAsset(relInput: string): Promise<{ abs: string; mime: string }> {
    const rel = normalizeWorldPath(relInput);
    this.sectionByPath(rel);
    const abs = await this.assertRealPathInside(this.absWorldPath(rel), true);
    const info = await stat(abs);
    if (!info.isFile()) {
      throw new AppError('NOT_A_FILE', '不是文件');
    }
    return { abs, mime: mimeForPath(abs) };
  }

  sectionPathFor(relInput: string): string {
    return this.sectionByPath(relInput).path;
  }

  fileExists(relInput: string): boolean {
    try {
      return existsSync(this.absWorldPath(relInput));
    } catch {
      return false;
    }
  }

  sectionRootAbsolute(sectionId: string): string {
    const section = this.sortedSections().find((item) => item.id === sectionId);
    if (!section) {
      throw new AppError('SECTION_NOT_FOUND', '找不到这个板块');
    }
    return join(this.root, ...section.path.split('/'));
  }

  async pathInfo(relInput: string): Promise<{ path: string; exists: boolean; directory: boolean }> {
    const rel = normalizeWorldPath(relInput);
    const abs = this.absWorldPath(rel);
    try {
      const info = await stat(abs);
      return { path: rel, exists: true, directory: info.isDirectory() };
    } catch {
      return { path: rel, exists: false, directory: false };
    }
  }
}
