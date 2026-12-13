export type CustomSectionPreset = 'custom-tree' | 'custom-card' | 'custom-timeline';
export type SectionPreset =
  | 'basic'
  | 'character'
  | 'city'
  | 'history'
  | 'creature'
  | 'map'
  | CustomSectionPreset;

export interface SectionFacetGroup {
  id: string;
  label: string;
}

export interface CreateSectionInput {
  title: string;
  path: string;
  icon: string;
  preset: CustomSectionPreset;
  facetGroups: string[];
}

export interface WorldSectionConfig {
  id: string;
  preset: SectionPreset;
  title: string;
  path: string;
  order: number;
  baseFile?: string;
  icon?: string;
  facetGroups?: SectionFacetGroup[];
  calendar?: string;
  levels?: string[];
  primaryMapId?: string;
  pinnedMapIds?: string[];
}

export interface WorldConfig {
  schemaVersion: number;
  title: string;
  sections: WorldSectionConfig[];
}

export interface SectionInfo extends WorldSectionConfig {
  exists: boolean;
  implemented: boolean;
  entryCount: number;
}

export interface WorldInfo {
  root: string;
  title: string;
  sections: SectionInfo[];
}

export interface FileNode {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  size: number;
  mtime: number;
  children?: FileNode[];
}

export interface SectionEntry {
  path: string;
  dirName: string;
  basePath: string;
  baseExists: boolean;
  name: string;
  data: Record<string, unknown> | null;
  error: string | null;
  avatarPath: string | null;
}

export interface CreateSectionEntryInput {
  sectionId: string;
  name: string;
  title?: string;
  description?: string;
  date?: string;
  tags?: Record<string, string[]>;
}

export interface UpdateSectionEntryInput {
  sectionId: string;
  path: string;
  title: string;
  description: string;
  date?: string;
  tags: Record<string, string[]>;
}

export interface CreatureSpeciesNode {
  kind: 'species';
  path: string;
  basePath: string;
  dirName: string;
  depth: number;
  taxonPath: string[];
  name: string;
  aliases: string[];
  summary: string;
  imagePath: string | null;
  habitat: string;
  diet: string;
  size: string;
  danger: string;
  tags: string[];
  baseExists: boolean;
  error: string | null;
  warnings: string[];
}

export interface CreatureTaxonNode {
  kind: 'taxon';
  name: string;
  path: string;
  depth: number;
  notePath: string | null;
  noteExists: boolean;
  summary: string;
  error: string | null;
  children: CreatureNode[];
  speciesCount: number;
  taxonCount: number;
}

export type CreatureNode = CreatureTaxonNode | CreatureSpeciesNode;

export interface CreatureSnapshot {
  sectionId: string;
  levels: string[];
  tree: CreatureTaxonNode;
  species: CreatureSpeciesNode[];
  warnings: string[];
}

export interface CreateCreatureInput {
  sectionId: string;
  name: string;
  taxonPath: string[];
  summary?: string;
}

export interface CreateCreatureResult {
  path: string;
  basePath: string;
  createdTaxa: string[];
}

export interface CreateTaxonInput {
  sectionId: string;
  parentPath: string | null;
  name: string;
  summary?: string;
}

export interface CreateTaxonResult {
  path: string;
  notePath: string;
}

export interface CreateTaxonNoteInput {
  sectionId: string;
  path: string;
}

export interface CreateTaxonNoteResult {
  path: string;
  notePath: string;
  created: boolean;
}

export type MapLayerType = 'features' | 'strokes';

export interface MapLayerConfig {
  id: string;
  type: MapLayerType;
  file: string;
  visible: boolean;
  label?: string;
}

export type MapCoordinate = [number, number];

export type MapGeometryType =
  | 'Point'
  | 'MultiPoint'
  | 'LineString'
  | 'MultiLineString'
  | 'Polygon'
  | 'MultiPolygon';

export interface MapGeometry {
  type: MapGeometryType;
  coordinates: unknown;
}

export interface MapFeature {
  type: 'Feature';
  id?: string;
  geometry: MapGeometry;
  properties: Record<string, unknown>;
  [key: string]: unknown;
}

export interface MapImageTransform {
  scaleX: number;
  scaleY: number;
  offsetX: number;
  offsetY: number;
}

export interface MapImageInfo {
  path: string;
  width: number;
  height: number;
  transform: MapImageTransform;
}

export interface MapExtent {
  width: number;
  height: number;
}

export interface MapZoom {
  min: number;
  max: number;
}

export interface MapSummary {
  id: string;
  slug: string;
  title: string;
  path: string;
  mapPath: string;
  imagePath: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  extent: MapExtent;
  featureCount: number;
  pointCount: number;
  lineCount: number;
  layerCount: number;
  error: string | null;
  warnings: string[];
}

export interface MapLayer extends MapLayerConfig {
  features: MapFeature[];
  error: string | null;
}

export interface MapDetail extends MapSummary {
  type: 'image';
  image: MapImageInfo | null;
  zoom: MapZoom;
  layers: MapLayer[];
  notes: MapNotes;
}

export interface MapNotes {
  point: string;
  line: string;
  polygon: string;
}

export type MapNoteScope = keyof MapNotes;

export type MapLineLodMode = 'collapse' | 'hide';

export interface MapSnapshot {
  sectionId: string;
  maps: MapSummary[];
  primaryMapId: string | null;
  pinnedMapIds: string[];
  warnings: string[];
}

export interface PickMapImageResult {
  path: string;
  name: string;
  width: number;
  height: number;
  size: number;
}

export interface CreateMapInput {
  sectionId: string;
  name: string;
  imagePath: string;
}

export interface CreateMapResult {
  path: string;
  mapPath: string;
  slug: string;
}

export interface SaveMapLayerInput {
  sectionId: string;
  slug: string;
  layerId: string;
  features: MapFeature[];
}

export interface UpdateMapMetaInput {
  sectionId: string;
  slug: string;
  title?: string;
  zoom?: Partial<MapZoom>;
  layers?: Array<{ id: string; visible: boolean }>;
  notes?: Partial<MapNotes>;
}

export interface RenameMapInput {
  sectionId: string;
  slug: string;
  name: string;
}

export interface RenameMapResult {
  path: string;
  slug: string;
}

export interface UpdateMapOrganizationInput {
  sectionId: string;
  primaryMapId: string | null;
  pinnedMapIds: string[];
}

export type HistoryEra = 'before' | 'after' | 'future' | 'unknown';

export interface HistoryDate {
  year: number;
  month: number | null;
  day: number | null;
}

export interface HistoryEvent {
  path: string;
  relativePath: string;
  title: string;
  era: HistoryEra;
  start: HistoryDate | null;
  end: HistoryDate | null;
  types: string[];
  countries: string[];
  location: string | null;
  summary: string;
  bodyText: string;
  parentId: string | null;
  parentPath: string | null;
  parentTitle: string | null;
  color: string | null;
  id: string | null;
  large: boolean;
  childCount: number;
  error: string | null;
  warnings: string[];
}

export interface HistorySnapshot {
  events: HistoryEvent[];
  calendarPath: string;
  calendarName: string | null;
  calendarError: string | null;
  warnings: string[];
}

export interface CreateHistoryEventInput {
  sectionId: string;
  title: string;
  era: HistoryEra;
  start: HistoryDate | null;
  large?: boolean;
  parentId?: string | null;
  parentPath?: string | null;
}

export interface CreateHistoryEventResult {
  path: string;
}

export interface HistoryCalendarMonth {
  name: string;
  days: number;
}

export interface HistoryCalendarDate {
  year: number;
  month: number;
  day: number;
}

export type HistoryCalendarFrequency =
  | 'none'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly';

export type HistoryCalendarInvalidDate = 'skip' | 'roll-forward';

export interface HistoryCalendarDetails {
  title: string;
  note: string;
  color: string | null;
  start: HistoryCalendarDate;
  end: HistoryCalendarDate;
  allDay: boolean;
  startTime: string;
  endTime: string;
}

export interface HistoryCalendarRecurrence {
  frequency: HistoryCalendarFrequency;
  interval: number;
  invalidDate: HistoryCalendarInvalidDate;
  until: HistoryCalendarDate | null;
}

export interface HistoryCalendarException {
  key: string;
  replacement: HistoryCalendarDetails | null;
}

export interface HistoryCalendarEvent extends HistoryCalendarDetails {
  id: string;
  recurrence: HistoryCalendarRecurrence;
  exceptions: HistoryCalendarException[];
  raw?: Record<string, unknown>;
}

export interface HistoryCalendarHoliday {
  id: string;
  title: string;
  note: string;
  color: string | null;
  kind: 'fixed' | 'lunar';
  month: number;
  day: number;
  repeatLeap: boolean;
  invalidDate: HistoryCalendarInvalidDate;
  raw?: Record<string, unknown>;
}

export interface HistoryCalendarLeap {
  kind: 'gregorian' | 'interval' | 'none';
  interval: number;
  anchorYear: number;
  additions: Array<{ month: number; days: number }>;
  patterns: string[];
  overrides: Record<string, boolean>;
}

export interface HistoryCalendarLunarDate {
  year: number;
  month: number;
  day: number;
  leap: boolean;
}

export interface HistoryCalendarLunarAnchor {
  world: HistoryCalendarDate;
  lunar: HistoryCalendarLunarDate;
}

export interface HistoryCalendarLunar {
  anchor: HistoryCalendarLunarAnchor | null;
  cyclic: boolean;
}

export interface HistoryCalendar {
  schemaVersion: number;
  id: string;
  name: string;
  months: HistoryCalendarMonth[];
  weekdays: string[];
  weekdayOffset: number;
  leap: HistoryCalendarLeap;
  lunar: HistoryCalendarLunar;
  events: HistoryCalendarEvent[];
  holidays: HistoryCalendarHoliday[];
  raw: Record<string, unknown>;
}

export interface HistoryCalendarOccurrence extends HistoryCalendarDetails {
  id: string;
  key: string;
  source: 'event' | 'fixed-holiday' | 'lunar-holiday';
}

export interface HistoryCalendarLabels {
  lunar: string;
  lunarFull: string;
  solarTerm: string;
  festival: string;
}

export interface CreateSectionEntryResult {
  path: string;
  basePath: string;
}

export type FileContentKind = 'text' | 'image' | 'binary' | 'too-large';

export interface FileReadResult {
  path: string;
  kind: FileContentKind;
  size: number;
  mtime: number;
  content?: string;
  mime?: string;
}

export interface ExternalFileReadResult {
  path: string;
  name: string;
  kind: FileContentKind;
  size: number;
  mime: string;
  content?: string;
  preview?: string;
}

export interface SearchMatch {
  path: string;
  line: number;
  column: number;
  text: string;
}

export interface SearchResponse {
  matches: SearchMatch[];
  fileCount: number;
  truncated: boolean;
}

export type GitChangeKind =
  | 'added'
  | 'modified'
  | 'deleted'
  | 'renamed'
  | 'copied'
  | 'untracked'
  | 'conflicted'
  | 'unknown';

export interface GitChange {
  path: string;
  originalPath?: string;
  indexStatus: string;
  worktreeStatus: string;
  staged: boolean;
  unstaged: boolean;
  kind: GitChangeKind;
}

export interface GitStatusData {
  isRepo: boolean;
  branch: string | null;
  detached: boolean;
  oid: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  changes: GitChange[];
  conflictCount: number;
  operation: string | null;
}

export type GitRefKind = 'head' | 'branch' | 'tag' | 'remote' | 'other';

export interface GitRef {
  name: string;
  kind: GitRefKind;
}

export interface GitCommit {
  hash: string;
  parents: string[];
  author: string;
  email: string;
  date: string;
  subject: string;
  refs: GitRef[];
}

export interface GitBranch {
  name: string;
  current: boolean;
  upstream: string | null;
  oid: string;
}

export interface GitIdentity {
  name: string | null;
  email: string | null;
  nameSource: 'local' | 'global' | 'none';
  emailSource: 'local' | 'global' | 'none';
}

export interface GitDiff {
  text: string;
  truncated: boolean;
}

export interface GitCommitResult {
  hash: string;
  subject: string;
}

export interface RecentWorld {
  path: string;
  title: string;
  openedAt: number;
}

export interface EditorPreferences {
  fontSize: number;
  lineHeight: number;
}

export interface LayoutPreferences {
  explorerWidth: number;
  assistantWidth: number;
}

export interface GitPreferences {
  executable: string;
}

export interface TabsPreferences {
  wheelReversed: boolean;
}

export interface AppPreferences {
  editor: EditorPreferences;
  layout: LayoutPreferences;
  git: GitPreferences;
  tabs: TabsPreferences;
}

export interface PreferencesPatch {
  editor?: Partial<EditorPreferences>;
  layout?: Partial<LayoutPreferences>;
  git?: Partial<GitPreferences>;
  tabs?: Partial<TabsPreferences>;
}

export interface GitRuntimeInfo {
  version: string | null;
  executable: string;
}

export interface WindowState {
  maximized: boolean;
}

export interface AppVersions {
  app: string;
  electron: string;
  chrome: string;
  node: string;
}

export interface Bootstrap {
  world: WorldInfo | null;
  recentWorlds: RecentWorld[];
  preferences: AppPreferences;
  gitVersion: string | null;
  gitExecutable: string;
  versions: AppVersions;
  platform: string;
  lastWorldError: string | null;
}

export interface WorldChangeEvent {
  paths: string[];
  gitChanged: boolean;
}

export interface CreateEntryInput {
  parentPath: string;
  name: string;
  kind: 'file' | 'directory';
}

export interface RenameEntryInput {
  path: string;
  name: string;
}

export interface MoveEntryInput {
  path: string;
  targetParentPath: string;
}

export interface AppErrorPayload {
  code: string;
  message: string;
  detail?: string;
}

export type AppResult<T> = { ok: true; value: T } | { ok: false; error: AppErrorPayload };
