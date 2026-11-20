export type SectionPreset = 'basic' | 'character' | 'city' | 'history' | 'creature' | 'map';

export interface WorldSectionConfig {
  id: string;
  preset: SectionPreset;
  title: string;
  path: string;
  order: number;
  baseFile?: string;
  calendar?: string;
  levels?: string[];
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

export interface HistoryCalendarEvent {
  title: string;
  note: string;
  color: string | null;
  start: HistoryCalendarDate;
  end: HistoryCalendarDate | null;
  allDay: boolean;
  startTime: string | null;
  endTime: string | null;
  recurrence: string | null;
}

export interface HistoryCalendarLeap {
  kind: string;
  interval: number | null;
  anchorYear: number;
  additions: Array<{ month: number; days: number }>;
  patterns: Array<string | number>;
  overrides: Record<string, unknown>;
}

export interface HistoryCalendarLunarDate {
  year: number;
  month: number;
  day: number;
  leap: boolean;
}

export interface HistoryCalendarLunar {
  anchorWorld: HistoryCalendarDate | null;
  anchorLunar: HistoryCalendarLunarDate | null;
  cyclic: boolean;
}

export interface HistoryCalendar {
  name: string;
  months: HistoryCalendarMonth[];
  weekdays: string[];
  weekdayOffset: number;
  leap: HistoryCalendarLeap;
  lunar: HistoryCalendarLunar | null;
  events: HistoryCalendarEvent[];
  holidays: HistoryCalendarEvent[];
  raw: Record<string, unknown>;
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
}

export interface AppPreferences {
  editor: EditorPreferences;
  layout: LayoutPreferences;
}

export interface PreferencesPatch {
  editor?: Partial<EditorPreferences>;
  layout?: Partial<LayoutPreferences>;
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

export interface AppErrorPayload {
  code: string;
  message: string;
  detail?: string;
}

export type AppResult<T> = { ok: true; value: T } | { ok: false; error: AppErrorPayload };