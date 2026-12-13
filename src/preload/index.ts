import { contextBridge, ipcRenderer } from 'electron';
import type { AssistantEvent } from '../shared/assistant';
import type { WorlderApi } from '../shared/api';
import { IPC } from '../shared/ipc';
import type { AppResult, WindowState } from '../shared/types';

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const result = (await ipcRenderer.invoke(channel, ...args)) as AppResult<T>;
  if (!result.ok) {
    const error = new Error(result.error.message) as Error & {
      code?: string;
      detail?: string;
    };
    error.code = result.error.code;
    error.detail = result.error.detail;
    throw error;
  }
  return result.value;
}

const api: WorlderApi = {
  bootstrap: () => invoke(IPC.bootstrap),
  createWorld: () => invoke(IPC.createWorld),
  openWorld: () => invoke(IPC.openWorld),
  openWorldPath: (path) => invoke(IPC.openWorldPath, path),
  closeWorld: () => invoke(IPC.closeWorld),
  refreshWorld: () => invoke(IPC.refreshWorld),
  listTree: (sectionId) => invoke(IPC.listTree, sectionId),
  listSectionEntries: (sectionId) => invoke(IPC.listSectionEntries, sectionId),
  createSectionEntry: (input) => invoke(IPC.createSectionEntry, input),
  createSection: (input) => invoke(IPC.createSection, input),
  deleteSection: (sectionId) => invoke(IPC.deleteSection, sectionId),
  updateSectionEntry: (input) => invoke(IPC.updateSectionEntry, input),
  listCreatureTree: (sectionId) => invoke(IPC.listCreatureTree, sectionId),
  createCreature: (input) => invoke(IPC.createCreature, input),
  createTaxon: (input) => invoke(IPC.createTaxon, input),
  createTaxonNote: (input) => invoke(IPC.createTaxonNote, input),
  updateCreatureLevels: (sectionId, levels) =>
    invoke(IPC.updateCreatureLevels, sectionId, levels),
  listMaps: (sectionId) => invoke(IPC.listMaps, sectionId),
  readMap: (sectionId, slug) => invoke(IPC.readMap, sectionId, slug),
  createMap: (input) => invoke(IPC.createMap, input),
  saveMapLayer: (input) => invoke(IPC.saveMapLayer, input),
  updateMapMeta: (input) => invoke(IPC.updateMapMeta, input),
  updateMapOrganization: (input) => invoke(IPC.updateMapOrganization, input),
  renameMap: (input) => invoke(IPC.renameMap, input),
  pickMapImage: () => invoke(IPC.pickMapImage),
  listHistoryEvents: (sectionId) => invoke(IPC.listHistoryEvents, sectionId),
  createHistoryEvent: (input) => invoke(IPC.createHistoryEvent, input),
  readFile: (path) => invoke(IPC.readFile, path),
  writeFile: (path, content) => invoke(IPC.writeFile, path, content),
  createEntry: (input) => invoke(IPC.createEntry, input),
  renameEntry: (input) => invoke(IPC.renameEntry, input),
  moveEntry: (input) => invoke(IPC.moveEntry, input),
  deleteEntry: (path) => invoke(IPC.deleteEntry, path),
  revealEntry: (path) => invoke(IPC.revealEntry, path),
  openExternal: (path) => invoke(IPC.openExternal, path),
  revealWorld: () => invoke(IPC.revealWorld),
  copyText: (text) => invoke(IPC.copyText, text),
  updateWorldTitle: (title) => invoke(IPC.updateWorldTitle, title),
  updateSectionTitle: (sectionId, title) =>
    invoke(IPC.updateSectionTitle, sectionId, title),
  search: (query) => invoke(IPC.search, query),
  cancelSearch: () => invoke(IPC.cancelSearch),
  recentFiles: () => invoke(IPC.recentFiles),
  setRecentFiles: (files) => invoke(IPC.setRecentFiles, files),
  updatePreferences: (patch) => invoke(IPC.updatePreferences, patch),
  assistantSettings: () => invoke(IPC.assistantSettings),
  assistantUpdateSettings: (input) => invoke(IPC.assistantUpdateSettings, input),
  assistantDefaultModel: (model) => invoke(IPC.assistantDefaultModel, model),
  assistantSetAccessMode: (mode) => invoke(IPC.assistantAccessMode, mode),
  assistantStatus: () => invoke(IPC.assistantStatus),
  assistantModels: () => invoke(IPC.assistantModels),
  assistantFetchModels: (input) => invoke(IPC.assistantFetchModels, input),
  assistantAgents: () => invoke(IPC.assistantAgents),
  assistantSkills: () => invoke(IPC.assistantSkills),
  assistantPickAttachments: () => invoke(IPC.assistantPickAttachments),
  assistantReadAttachment: (path) => invoke(IPC.assistantReadAttachment, path),
  assistantRestart: () => invoke(IPC.assistantRestart),
  assistantListSessions: () => invoke(IPC.assistantListSessions),
  assistantCreateSession: (model, agent) =>
    invoke(IPC.assistantCreateSession, model, agent),
  assistantGetSession: (sessionID) => invoke(IPC.assistantGetSession, sessionID),
  assistantDeleteSession: (sessionID) => invoke(IPC.assistantDeleteSession, sessionID),
  assistantRenameSession: (sessionID, title) =>
    invoke(IPC.assistantRenameSession, sessionID, title),
  assistantForkSession: (sessionID) =>
    invoke(IPC.assistantForkSession, sessionID),
  assistantPinSession: (sessionID, pinned) =>
    invoke(IPC.assistantPinSession, sessionID, pinned),
  assistantSwitchAgent: (sessionID, agent) =>
    invoke(IPC.assistantSwitchAgent, sessionID, agent),
  assistantPrompt: (sessionID, text, files, skills) =>
    invoke(IPC.assistantPrompt, sessionID, text, files, skills),
  assistantInterrupt: (sessionID) => invoke(IPC.assistantInterrupt, sessionID),
  assistantCompact: (sessionID) => invoke(IPC.assistantCompact, sessionID),
  assistantSwitchModel: (sessionID, model) =>
    invoke(IPC.assistantSwitchModel, sessionID, model),
  assistantRevert: (sessionID, messageID) =>
    invoke(IPC.assistantRevert, sessionID, messageID),
  assistantPermissionReply: (sessionID, requestID, decision) =>
    invoke(IPC.assistantPermissionReply, sessionID, requestID, decision),
  assistantQuestionReply: (sessionID, questionID, answer) =>
    invoke(IPC.assistantQuestionReply, sessionID, questionID, answer),
  assistantQuestionCancel: (sessionID, questionID) =>
    invoke(IPC.assistantQuestionCancel, sessionID, questionID),
  gitStatus: () => invoke(IPC.gitStatus),
  gitLog: (limit) => invoke(IPC.gitLog, limit),
  gitBranches: () => invoke(IPC.gitBranches),
  gitStage: (paths) => invoke(IPC.gitStage, paths),
  gitUnstage: (paths) => invoke(IPC.gitUnstage, paths),
  gitDiscard: (paths) => invoke(IPC.gitDiscard, paths),
  gitCommit: (message, amend) => invoke(IPC.gitCommit, message, amend),
  gitPush: () => invoke(IPC.gitPush),
  gitPull: () => invoke(IPC.gitPull),
  gitFetch: () => invoke(IPC.gitFetch),
  gitFileDiff: (path, staged) => invoke(IPC.gitFileDiff, path, staged),
  gitCommitDiff: (hash) => invoke(IPC.gitCommitDiff, hash),
  gitCreateBranch: (name) => invoke(IPC.gitCreateBranch, name),
  gitCreateBranchAt: (name, startPoint) =>
    invoke(IPC.gitCreateBranchAt, name, startPoint),
  gitCheckoutBranch: (name) => invoke(IPC.gitCheckoutBranch, name),
  gitCheckoutCommit: (hash) => invoke(IPC.gitCheckoutCommit, hash),
  gitTagCommit: (hash, name) => invoke(IPC.gitTagCommit, hash, name),
  gitCherryPick: (hash) => invoke(IPC.gitCherryPick, hash),
  gitRevert: (hash) => invoke(IPC.gitRevert, hash),
  gitInit: () => invoke(IPC.gitInit),
  gitIdentity: () => invoke(IPC.gitIdentity),
  gitSetIdentity: (name, email) => invoke(IPC.gitSetIdentity, name, email),
  gitSetExecutable: (executable) => invoke(IPC.gitSetExecutable, executable),
  gitPickExecutable: () => invoke(IPC.gitPickExecutable),
  windowMinimize: () => invoke(IPC.windowMinimize),
  windowToggleMaximize: () => invoke(IPC.windowToggleMaximize),
  windowClose: () => invoke(IPC.windowClose),
  windowIsMaximized: () => invoke(IPC.windowIsMaximized),
  onWorldChanged: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, event: Parameters<typeof listener>[0]) =>
      listener(event);
    ipcRenderer.on(IPC.eventWorldChanged, handler);
    return () => ipcRenderer.removeListener(IPC.eventWorldChanged, handler);
  },
  onGitChanged: (listener) => {
    const handler = () => listener();
    ipcRenderer.on(IPC.eventGitChanged, handler);
    return () => ipcRenderer.removeListener(IPC.eventGitChanged, handler);
  },
  onBeforeClose: (listener) => {
    const handler = () => listener();
    ipcRenderer.on(IPC.eventBeforeClose, handler);
    return () => ipcRenderer.removeListener(IPC.eventBeforeClose, handler);
  },
  onAssistantEvent: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: AssistantEvent) =>
      listener(payload);
    ipcRenderer.on(IPC.eventAssistant, handler);
    return () => ipcRenderer.removeListener(IPC.eventAssistant, handler);
  },
  onWindowState: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: WindowState) =>
      listener(payload);
    ipcRenderer.on(IPC.eventWindowState, handler);
    return () => ipcRenderer.removeListener(IPC.eventWindowState, handler);
  },
  closeReady: () => {
    ipcRenderer.send(IPC.closeReady);
  }
};

contextBridge.exposeInMainWorld('worlder', api);
