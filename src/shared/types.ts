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