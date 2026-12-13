import type {
  AssistantAccessMode,
  AssistantAgent,
  AssistantAttachment,
  AssistantEvent,
  AssistantModelFetchInput,
  AssistantModelRef,
  AssistantQuestionAnswer,
  AssistantRemoteModel,
  AssistantRuntimeStatus,
  AssistantSessionSnapshot,
  AssistantSessionSummary,
  AssistantSettingsUpdate,
  AssistantSettingsView,
  AssistantSkill
} from './assistant';
import type {
  Bootstrap,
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
  CreatureSnapshot,
  ExternalFileReadResult,
  FileNode,
  FileReadResult,
  GitBranch,
  GitCommit,
  GitCommitResult,
  GitDiff,
  GitIdentity,
  GitRuntimeInfo,
  GitStatusData,
  HistorySnapshot,
  MapDetail,
  MapSnapshot,
  MoveEntryInput,
  PickMapImageResult,
  RenameEntryInput,
  RenameMapInput,
  RenameMapResult,
  SaveMapLayerInput,
  SearchResponse,
  SectionEntry,
  UpdateSectionEntryInput,
  UpdateMapMetaInput,
  UpdateMapOrganizationInput,
  WorldChangeEvent,
  WorldInfo,
  AppPreferences,
  PreferencesPatch,
  WindowState
} from './types';

export interface WorlderApi {
  bootstrap(): Promise<Bootstrap>;
  createWorld(): Promise<WorldInfo | null>;
  openWorld(): Promise<WorldInfo | null>;
  openWorldPath(path: string): Promise<WorldInfo>;
  closeWorld(): Promise<void>;
  refreshWorld(): Promise<WorldInfo>;
  listTree(sectionId: string): Promise<FileNode[]>;
  listSectionEntries(sectionId: string): Promise<SectionEntry[]>;
  createSection(input: CreateSectionInput): Promise<WorldInfo>;
  deleteSection(sectionId: string): Promise<WorldInfo>;
  createSectionEntry(input: CreateSectionEntryInput): Promise<CreateSectionEntryResult>;
  updateSectionEntry(input: UpdateSectionEntryInput): Promise<void>;
  listCreatureTree(sectionId: string): Promise<CreatureSnapshot>;
  createCreature(input: CreateCreatureInput): Promise<CreateCreatureResult>;
  createTaxon(input: CreateTaxonInput): Promise<CreateTaxonResult>;
  createTaxonNote(input: CreateTaxonNoteInput): Promise<CreateTaxonNoteResult>;
  updateCreatureLevels(sectionId: string, levels: string[]): Promise<WorldInfo>;
  listMaps(sectionId: string): Promise<MapSnapshot>;
  readMap(sectionId: string, slug: string): Promise<MapDetail>;
  createMap(input: CreateMapInput): Promise<CreateMapResult>;
  saveMapLayer(input: SaveMapLayerInput): Promise<void>;
  updateMapMeta(input: UpdateMapMetaInput): Promise<void>;
  updateMapOrganization(input: UpdateMapOrganizationInput): Promise<WorldInfo>;
  renameMap(input: RenameMapInput): Promise<RenameMapResult>;
  pickMapImage(): Promise<PickMapImageResult | null>;
  listHistoryEvents(sectionId: string): Promise<HistorySnapshot>;
  createHistoryEvent(input: CreateHistoryEventInput): Promise<CreateHistoryEventResult>;
  readFile(path: string): Promise<FileReadResult>;
  writeFile(path: string, content: string): Promise<{ mtime: number }>;
  createEntry(input: CreateEntryInput): Promise<{ path: string }>;
  renameEntry(input: RenameEntryInput): Promise<{ path: string }>;
  moveEntry(input: MoveEntryInput): Promise<{ path: string }>;
  deleteEntry(path: string): Promise<void>;
  revealEntry(path: string): Promise<void>;
  openExternal(path: string): Promise<void>;
  revealWorld(): Promise<void>;
  copyText(text: string): Promise<void>;
  updateWorldTitle(title: string): Promise<WorldInfo>;
  updateSectionTitle(sectionId: string, title: string): Promise<WorldInfo>;
  search(query: string): Promise<SearchResponse | null>;
  cancelSearch(): Promise<void>;
  recentFiles(): Promise<string[]>;
  setRecentFiles(files: string[]): Promise<void>;
  updatePreferences(patch: PreferencesPatch): Promise<AppPreferences>;
  assistantSettings(): Promise<AssistantSettingsView>;
  assistantUpdateSettings(input: AssistantSettingsUpdate): Promise<AssistantSettingsView>;
  assistantDefaultModel(model: AssistantModelRef | null): Promise<AssistantSettingsView>;
  assistantSetAccessMode(mode: AssistantAccessMode): Promise<AssistantSettingsView>;
  assistantStatus(): Promise<AssistantRuntimeStatus>;
  assistantModels(): Promise<void>;
  assistantFetchModels(input: AssistantModelFetchInput): Promise<AssistantRemoteModel[]>;
  assistantAgents(): Promise<AssistantAgent[]>;
  assistantSkills(): Promise<AssistantSkill[]>;
  assistantPickAttachments(): Promise<AssistantAttachment[]>;
  assistantReadAttachment(path: string): Promise<ExternalFileReadResult>;
  assistantRestart(): Promise<AssistantRuntimeStatus>;
  assistantListSessions(): Promise<AssistantSessionSummary[]>;
  assistantCreateSession(
    model: AssistantModelRef | null,
    agent?: string | null
  ): Promise<AssistantSessionSummary>;
  assistantGetSession(sessionID: string): Promise<AssistantSessionSnapshot>;
  assistantDeleteSession(sessionID: string): Promise<void>;
  assistantRenameSession(
    sessionID: string,
    title: string
  ): Promise<AssistantSessionSummary>;
  assistantForkSession(sessionID: string): Promise<AssistantSessionSummary>;
  assistantPinSession(sessionID: string, pinned: boolean): Promise<void>;
  assistantSwitchAgent(sessionID: string, agent: string): Promise<void>;
  assistantPrompt(
    sessionID: string,
    text: string,
    files?: AssistantAttachment[],
    skills?: string[]
  ): Promise<void>;
  assistantInterrupt(sessionID: string): Promise<void>;
  assistantCompact(sessionID: string): Promise<void>;
  assistantSwitchModel(sessionID: string, model: AssistantModelRef): Promise<void>;
  assistantRevert(sessionID: string, messageID: string): Promise<void>;
  assistantPermissionReply(
    sessionID: string,
    requestID: string,
    decision: 'once' | 'always' | 'reject'
  ): Promise<void>;
  assistantQuestionReply(
    sessionID: string,
    questionID: string,
    answer: AssistantQuestionAnswer
  ): Promise<void>;
  assistantQuestionCancel(sessionID: string, questionID: string): Promise<void>;
  gitStatus(): Promise<GitStatusData>;
  gitLog(limit?: number): Promise<GitCommit[]>;
  gitBranches(): Promise<GitBranch[]>;
  gitStage(paths: string[]): Promise<GitStatusData>;
  gitUnstage(paths: string[]): Promise<GitStatusData>;
  gitDiscard(paths: string[]): Promise<GitStatusData>;
  gitCommit(message: string, amend: boolean): Promise<GitCommitResult>;
  gitPush(): Promise<GitStatusData>;
  gitPull(): Promise<GitStatusData>;
  gitFetch(): Promise<GitStatusData>;
  gitFileDiff(path: string, staged: boolean): Promise<GitDiff>;
  gitCommitDiff(hash: string): Promise<GitDiff>;
  gitCreateBranch(name: string): Promise<GitStatusData>;
  gitCreateBranchAt(name: string, startPoint: string): Promise<GitStatusData>;
  gitCheckoutBranch(name: string): Promise<GitStatusData>;
  gitCheckoutCommit(hash: string): Promise<GitStatusData>;
  gitTagCommit(hash: string, name: string): Promise<GitStatusData>;
  gitCherryPick(hash: string): Promise<GitStatusData>;
  gitRevert(hash: string): Promise<GitStatusData>;
  gitInit(): Promise<GitStatusData>;
  gitIdentity(): Promise<GitIdentity>;
  gitSetIdentity(name: string, email: string): Promise<GitIdentity>;
  gitSetExecutable(executable: string): Promise<GitRuntimeInfo>;
  gitPickExecutable(): Promise<string | null>;
  windowMinimize(): Promise<void>;
  windowToggleMaximize(): Promise<boolean>;
  windowClose(): Promise<void>;
  windowIsMaximized(): Promise<boolean>;
  onWorldChanged(listener: (event: WorldChangeEvent) => void): () => void;
  onGitChanged(listener: () => void): () => void;
  onBeforeClose(listener: () => void): () => void;
  onAssistantEvent(listener: (event: AssistantEvent) => void): () => void;
  onWindowState(listener: (state: WindowState) => void): () => void;
  closeReady(): void;
}

export function assetUrl(path: string): string {
  const encoded = path
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `worlder-asset://world/${encoded}`;
}
