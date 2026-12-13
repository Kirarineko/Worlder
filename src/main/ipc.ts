import { app, BrowserWindow, clipboard, dialog, ipcMain } from 'electron';
import { IPC } from '../shared/ipc';
import {
  isAssistantAccessMode,
  isAssistantProviderProtocol
} from '../shared/assistant';
import type {
  AssistantAttachment,
  AssistantModelFetchInput,
  AssistantModelRef,
  AssistantQuestionAnswer,
  AssistantSettingsUpdate
} from '../shared/assistant';
import type {
  AppErrorPayload,
  AppResult,
  Bootstrap,
  CreateCreatureInput,
  CreateEntryInput,
  CreateHistoryEventInput,
  CreateSectionInput,
  CreateSectionEntryInput,
  CreateTaxonInput,
  CreateTaxonNoteInput,
  HistoryEra,
  MapFeature,
  MoveEntryInput,
  PreferencesPatch,
  RenameEntryInput,
  RenameMapInput,
  SaveMapLayerInput,
  UpdateMapMetaInput,
  UpdateMapOrganizationInput,
  UpdateSectionEntryInput
} from '../shared/types';
import { AppError, errorMessage, toErrorPayload } from './errors';
import { detectGit } from './git';
import { describeAttachment, readAttachmentFile } from './assistant/attachments';
import type { AssistantService } from './assistant/service';
import { SettingsService } from './settings';
import type { Workspace } from './workspace';

interface IpcState {
  gitVersion: string | null;
  gitExecutable: string;
  lastWorldError: string | null;
}

interface IpcDependencies {
  workspace: Workspace;
  settings: SettingsService;
  assistant: AssistantService;
  state: IpcState;
}

type Handler<T> = (...args: unknown[]) => Promise<T> | T;

function register<T>(channel: string, handler: Handler<T>): void {
  ipcMain.handle(channel, async (_event, ...args): Promise<AppResult<T>> => {
    try {
      return { ok: true, value: await handler(...args) };
    } catch (error) {
      const payload: AppErrorPayload = toErrorPayload(error);
      console.error(`[ipc] ${channel}: ${payload.message}`);
      return { ok: false, error: payload };
    }
  });
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new AppError('INVALID_ARGUMENT', `${field} 必须是字符串`);
  }
  return value;
}

function requireStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new AppError('INVALID_ARGUMENT', `${field} 必须是字符串数组`);
  }
  return value as string[];
}

function optionalNumber(value: unknown, field: string): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  throw new AppError('INVALID_ARGUMENT', `${field} 必须是数字`);
}

function requireNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new AppError('INVALID_ARGUMENT', `${field} 必须是数字`);
  }
  return value;
}

function requireObject(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AppError('INVALID_ARGUMENT', `${field} 必须是对象`);
  }
  return value as Record<string, unknown>;
}

function requireStringArraysRecord(
  value: unknown,
  field: string
): Record<string, string[]> {
  const record = requireObject(value, field);
  const result: Record<string, string[]> = {};
  for (const [key, item] of Object.entries(record)) {
    result[key] = requireStringArray(item, `${field}.${key}`);
  }
  return result;
}

function optionalModelRef(value: unknown, field: string): AssistantModelRef | null {
  if (value === null || value === undefined) {
    return null;
  }
  const raw = requireObject(value, field);
  const variant =
    typeof raw.variant === 'string' ? raw.variant.trim().slice(0, 40) : '';
  if (variant.includes('#')) {
    throw new AppError('INVALID_ARGUMENT', `${field}.variant 不能包含 #`);
  }
  return {
    providerID: requireString(raw.providerID, `${field}.providerID`),
    modelID: requireString(raw.modelID, `${field}.modelID`),
    ...(variant ? { variant } : {})
  };
}

function modelFetchInput(value: unknown): AssistantModelFetchInput {
  const raw = requireObject(value, 'input');
  if (!isAssistantProviderProtocol(raw.protocol)) {
    throw new AppError('INVALID_ARGUMENT', '协议无效');
  }
  const providerId =
    typeof raw.providerId === 'string' ? raw.providerId.trim() : '';
  const apiKey =
    typeof raw.apiKey === 'string'
      ? raw.apiKey
      : raw.apiKey === null
        ? null
        : undefined;
  return {
    protocol: raw.protocol,
    baseUrl: requireString(raw.baseUrl, 'input.baseUrl').slice(0, 400),
    ...(providerId ? { providerId } : {}),
    ...(apiKey !== undefined ? { apiKey } : {})
  };
}

function requireModelRef(value: unknown, field: string): AssistantModelRef {
  const model = optionalModelRef(value, field);
  if (!model) {
    throw new AppError('INVALID_ARGUMENT', `${field} 不能为空`);
  }
  return model;
}

function questionAnswer(value: unknown): AssistantQuestionAnswer {
  const raw = requireObject(value, 'answer');
  const answer: AssistantQuestionAnswer = {};
  for (const [key, item] of Object.entries(raw)) {
    const field = key.trim().slice(0, 80);
    if (!field) {
      continue;
    }
    if (typeof item === 'string') {
      answer[field] = item.slice(0, 10000);
      continue;
    }
    if (Array.isArray(item) && item.every((entry) => typeof entry === 'string')) {
      answer[field] = item.slice(0, 50).map((entry) => entry.slice(0, 10000));
      continue;
    }
    throw new AppError('INVALID_ARGUMENT', 'answer 必须是字符串或字符串数组');
  }
  return answer;
}

function promptAttachments(value: unknown): AssistantAttachment[] {
  if (value === null || value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new AppError('INVALID_ARGUMENT', 'files 必须是数组');
  }
  return value.slice(0, 20).map((item) => {
    const raw = requireObject(item, 'files[]');
    const path =
      typeof raw.path === 'string' && raw.path ? raw.path.slice(0, 4000) : '';
    const mime =
      typeof raw.mime === 'string' && raw.mime ? raw.mime.slice(0, 200) : '';
    const preview =
      typeof raw.preview === 'string' &&
      raw.preview.startsWith('data:image/') &&
      raw.preview.length <= 40_000_000
        ? raw.preview
        : '';
    const size =
      typeof raw.size === 'number' && Number.isFinite(raw.size) && raw.size >= 0
        ? raw.size
        : null;
    return {
      uri: requireString(raw.uri, 'files[].uri').slice(0, 4000),
      name: requireString(raw.name, 'files[].name').slice(0, 300),
      ...(path ? { path } : {}),
      ...(mime ? { mime } : {}),
      ...(size !== null ? { size } : {}),
      ...(preview ? { preview } : {})
    };
  });
}

function promptSkills(value: unknown): string[] {
  if (value === null || value === undefined) {
    return [];
  }
  return requireStringArray(value, 'skills')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 20);
}

function focusWindow(): BrowserWindow | null {
  const windows = BrowserWindow.getAllWindows();
  return windows[0] ?? null;
}

export function registerIpc({ workspace, settings, assistant, state }: IpcDependencies): void {
  workspace.on('changed', (event) => {
    if (event.paths.length > 0) {
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send(IPC.eventWorldChanged, event);
      }
    }
    if (event.gitChanged) {
      for (const win of BrowserWindow.getAllWindows()) {
        win.webContents.send(IPC.eventGitChanged);
      }
    }
  });

  assistant.on('event', (event) => {
    for (const win of BrowserWindow.getAllWindows()) {
      win.webContents.send(IPC.eventAssistant, event);
    }
  });

  register(IPC.bootstrap, async (): Promise<Bootstrap> => {
    const info = workspace.world.isOpen ? await workspace.world.info() : null;
    return {
      world: info,
      recentWorlds: settings.recentWorlds(),
      preferences: settings.preferences(),
      gitVersion: state.gitVersion,
      gitExecutable: state.gitExecutable,
      versions: {
        app: app.getVersion(),
        electron: process.versions.electron ?? '',
        chrome: process.versions.chrome ?? '',
        node: process.versions.node ?? ''
      },
      platform: process.platform,
      lastWorldError: state.lastWorldError
    };
  });

  register(IPC.createWorld, async () => {
    const win = focusWindow();
    const options: Electron.OpenDialogOptions = {
      title: '选择空文件夹作为世界目录',
      buttonLabel: '创建世界',
      properties: ['openDirectory', 'createDirectory']
    };
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    await assistant.stop();
    const info = await workspace.create(result.filePaths[0] as string);
    settings.addRecent(info.root, info.title);
    state.lastWorldError = null;
    return info;
  });

  register(IPC.openWorld, async () => {
    const win = focusWindow();
    const options: Electron.OpenDialogOptions = {
      title: '打开 Worlder 世界',
      buttonLabel: '打开世界',
      properties: ['openDirectory']
    };
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    await assistant.stop();
    const info = await workspace.open(result.filePaths[0] as string);
    settings.addRecent(info.root, info.title);
    state.lastWorldError = null;
    return info;
  });

  register(IPC.openWorldPath, async (path) => {
    await assistant.stop();
    const info = await workspace.open(requireString(path, 'path'));
    settings.addRecent(info.root, info.title);
    state.lastWorldError = null;
    return info;
  });

  register(IPC.closeWorld, async () => {
    workspace.close();
    await assistant.stop();
  });

  register(IPC.refreshWorld, () => workspace.world.reload());

  register(IPC.listTree, async (sectionId) => {
    return workspace.world.listTree(requireString(sectionId, 'sectionId'));
  });

  register(IPC.listSectionEntries, async (sectionId) =>
    workspace.world.listSectionEntries(requireString(sectionId, 'sectionId'))
  );

  register(IPC.createSectionEntry, async (input) => {
    const value = requireObject(input, 'input');
    const entry: CreateSectionEntryInput = {
      sectionId: requireString(value.sectionId, 'sectionId'),
      name: requireString(value.name, 'name'),
      ...(typeof value.title === 'string' ? { title: value.title } : {}),
      ...(typeof value.description === 'string' ? { description: value.description } : {}),
      ...(typeof value.date === 'string' ? { date: value.date } : {}),
      ...(value.tags !== undefined
        ? { tags: requireStringArraysRecord(value.tags, 'tags') }
        : {})
    };
    return workspace.world.createSectionEntry(entry);
  });

  register(IPC.createSection, async (input) => {
    const value = requireObject(input, 'input');
    const section: CreateSectionInput = {
      title: requireString(value.title, 'title'),
      path: requireString(value.path, 'path'),
      icon: requireString(value.icon, 'icon'),
      preset: requireString(value.preset, 'preset') as CreateSectionInput['preset'],
      facetGroups:
        value.facetGroups === undefined
          ? []
          : requireStringArray(value.facetGroups, 'facetGroups')
    };
    return workspace.world.createSection(section);
  });

  register(IPC.deleteSection, async (sectionId) =>
    workspace.world.deleteSection(requireString(sectionId, 'sectionId'))
  );

  register(IPC.updateSectionEntry, async (input) => {
    const value = requireObject(input, 'input');
    const entry: UpdateSectionEntryInput = {
      sectionId: requireString(value.sectionId, 'sectionId'),
      path: requireString(value.path, 'path'),
      title: requireString(value.title, 'title'),
      description: requireString(value.description, 'description'),
      ...(typeof value.date === 'string' ? { date: value.date } : {}),
      tags: requireStringArraysRecord(value.tags, 'tags')
    };
    await workspace.world.updateSectionEntry(entry);
  });

  register(IPC.listCreatureTree, async (sectionId) =>
    workspace.world.listCreatureTree(requireString(sectionId, 'sectionId'))
  );

  register(IPC.createCreature, async (input) => {
    const value = requireObject(input, 'input');
    const creature: CreateCreatureInput = {
      sectionId: requireString(value.sectionId, 'sectionId'),
      name: requireString(value.name, 'name'),
      taxonPath: requireStringArray(value.taxonPath, 'taxonPath'),
      summary: typeof value.summary === 'string' ? value.summary : ''
    };
    return workspace.world.createCreature(creature);
  });

  register(IPC.createTaxon, async (input) => {
    const value = requireObject(input, 'input');
    const taxon: CreateTaxonInput = {
      sectionId: requireString(value.sectionId, 'sectionId'),
      parentPath:
        typeof value.parentPath === 'string' && value.parentPath.trim()
          ? value.parentPath
          : null,
      name: requireString(value.name, 'name'),
      summary: typeof value.summary === 'string' ? value.summary : ''
    };
    return workspace.world.createTaxon(taxon);
  });

  register(IPC.createTaxonNote, async (input) => {
    const value = requireObject(input, 'input');
    const note: CreateTaxonNoteInput = {
      sectionId: requireString(value.sectionId, 'sectionId'),
      path: requireString(value.path, 'path')
    };
    return workspace.world.createTaxonNote(note);
  });

  register(IPC.updateCreatureLevels, async (sectionId, levels) =>
    workspace.world.updateCreatureLevels(
      requireString(sectionId, 'sectionId'),
      requireStringArray(levels, 'levels')
    )
  );

  register(IPC.listHistoryEvents, async (sectionId) =>
    workspace.world.listHistoryEvents(requireString(sectionId, 'sectionId'))
  );

  register(IPC.createHistoryEvent, async (input) => {
    const value = requireObject(input, 'input');
    const eraValue = requireString(value.era, 'era');
    if (!['before', 'after', 'future', 'unknown'].includes(eraValue)) {
      throw new AppError('INVALID_ARGUMENT', 'era 无效');
    }
    let start: CreateHistoryEventInput['start'] = null;
    if (value.start !== null && value.start !== undefined) {
      const raw = requireObject(value.start, 'start');
      const year = optionalNumber(raw.year, 'start.year');
      if (year === null) {
        throw new AppError('INVALID_ARGUMENT', 'start.year 不能为空');
      }
      start = {
        year: Math.trunc(year),
        month: optionalNumber(raw.month, 'start.month'),
        day: optionalNumber(raw.day, 'start.day')
      };
      if (start.month !== null) {
        start.month = Math.trunc(start.month);
      }
      if (start.day !== null) {
        start.day = Math.trunc(start.day);
      }
    }
    const event: CreateHistoryEventInput = {
      sectionId: requireString(value.sectionId, 'sectionId'),
      title: requireString(value.title, 'title'),
      era: eraValue as HistoryEra,
      start,
      large: value.large === true,
      parentId:
        typeof value.parentId === 'string' && value.parentId.trim()
          ? value.parentId
          : null,
      parentPath:
        typeof value.parentPath === 'string' && value.parentPath.trim()
          ? value.parentPath
          : null
    };
    return workspace.world.createHistoryEvent(event);
  });

  register(IPC.listMaps, async (sectionId) =>
    workspace.world.listMaps(requireString(sectionId, 'sectionId'))
  );

  register(IPC.readMap, async (sectionId, slug) =>
    workspace.world.readMap(
      requireString(sectionId, 'sectionId'),
      requireString(slug, 'slug')
    )
  );

  register(IPC.createMap, async (input) => {
    const value = requireObject(input, 'input');
    return workspace.world.createMap({
      sectionId: requireString(value.sectionId, 'sectionId'),
      name: requireString(value.name, 'name'),
      imagePath: requireString(value.imagePath, 'imagePath')
    });
  });

  register(IPC.saveMapLayer, async (input) => {
    const value = requireObject(input, 'input');
    if (!Array.isArray(value.features)) {
      throw new AppError('INVALID_ARGUMENT', 'features 必须是数组');
    }
    const layer: SaveMapLayerInput = {
      sectionId: requireString(value.sectionId, 'sectionId'),
      slug: requireString(value.slug, 'slug'),
      layerId: requireString(value.layerId, 'layerId'),
      features: value.features as MapFeature[]
    };
    return workspace.world.saveMapLayer(layer);
  });

  register(IPC.updateMapMeta, async (input) => {
    const value = requireObject(input, 'input');
    const patch: UpdateMapMetaInput = {
      sectionId: requireString(value.sectionId, 'sectionId'),
      slug: requireString(value.slug, 'slug')
    };
    if (value.title !== undefined) {
      patch.title = requireString(value.title, 'title');
    }
    if (value.zoom !== undefined) {
      const zoom = requireObject(value.zoom, 'zoom');
      patch.zoom = {
        ...(zoom.min !== undefined ? { min: requireNumber(zoom.min, 'zoom.min') } : {}),
        ...(zoom.max !== undefined ? { max: requireNumber(zoom.max, 'zoom.max') } : {})
      };
    }
    if (value.layers !== undefined) {
      if (!Array.isArray(value.layers)) {
        throw new AppError('INVALID_ARGUMENT', 'layers 必须是数组');
      }
      patch.layers = value.layers.map((item, index) => {
        const layer = requireObject(item, `layers[${index}]`);
        return {
          id: requireString(layer.id, `layers[${index}].id`),
          visible: layer.visible !== false
        };
      });
    }
    if (value.notes !== undefined) {
      const notes = requireObject(value.notes, 'notes');
      patch.notes = {
        ...(notes.point !== undefined
          ? { point: requireString(notes.point, 'notes.point') }
          : {}),
        ...(notes.line !== undefined
          ? { line: requireString(notes.line, 'notes.line') }
          : {}),
        ...(notes.polygon !== undefined
          ? { polygon: requireString(notes.polygon, 'notes.polygon') }
          : {})
      };
    }
    return workspace.world.updateMapMeta(patch);
  });

  register(IPC.renameMap, async (input) => {
    const value = requireObject(input, 'input');
    const request: RenameMapInput = {
      sectionId: requireString(value.sectionId, 'sectionId'),
      slug: requireString(value.slug, 'slug'),
      name: requireString(value.name, 'name')
    };
    return workspace.world.renameMap(request);
  });

  register(IPC.updateMapOrganization, async (input) => {
    const value = requireObject(input, 'input');
    const request: UpdateMapOrganizationInput = {
      sectionId: requireString(value.sectionId, 'sectionId'),
      primaryMapId:
        typeof value.primaryMapId === 'string' && value.primaryMapId.trim()
          ? value.primaryMapId
          : null,
      pinnedMapIds: requireStringArray(value.pinnedMapIds, 'pinnedMapIds')
    };
    return workspace.world.updateMapOrganization(request);
  });

  register(IPC.pickMapImage, async () => {
    if (!workspace.world.isOpen) {
      throw new AppError('NO_WORLD', '尚未打开世界');
    }
    const win = focusWindow();
    const options: Electron.OpenDialogOptions = {
      title: '选择地图底图',
      buttonLabel: '选择底图',
      properties: ['openFile'],
      filters: [
        { name: '图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }
      ]
    };
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return workspace.world.mapImageInfo(result.filePaths[0] as string);
  });

  register(IPC.readFile, async (path) => workspace.world.readFile(requireString(path, 'path')));

  register(IPC.writeFile, async (path, content) =>
    workspace.world.writeFile(requireString(path, 'path'), requireString(content, 'content'))
  );

  register(IPC.createEntry, async (input) => {
    const value = requireObject(input, 'input');
    const entry: CreateEntryInput = {
      parentPath: requireString(value.parentPath, 'parentPath'),
      name: requireString(value.name, 'name'),
      kind: value.kind === 'directory' ? 'directory' : 'file'
    };
    return workspace.world.createEntry(entry);
  });

  register(IPC.renameEntry, async (input) => {
    const value = requireObject(input, 'input');
    const entry: RenameEntryInput = {
      path: requireString(value.path, 'path'),
      name: requireString(value.name, 'name')
    };
    return workspace.world.renameEntry(entry);
  });

  register(IPC.moveEntry, async (input) => {
    const value = requireObject(input, 'input');
    const entry: MoveEntryInput = {
      path: requireString(value.path, 'path'),
      targetParentPath: requireString(value.targetParentPath, 'targetParentPath')
    };
    return workspace.world.moveEntry(entry);
  });

  register(IPC.deleteEntry, async (path) =>
    workspace.world.deleteEntry(requireString(path, 'path'))
  );

  register(IPC.revealEntry, async (path) =>
    workspace.world.revealEntry(requireString(path, 'path'))
  );

  register(IPC.openExternal, async (path) =>
    workspace.world.openExternal(requireString(path, 'path'))
  );

  register(IPC.revealWorld, () => workspace.world.revealWorld());

  register(IPC.copyText, (text) => {
    const value = requireString(text, 'text');
    clipboard.writeText(value.slice(0, 1_000_000));
  });

  register(IPC.updateWorldTitle, async (title) => {
    const info = await workspace.world.updateTitle(requireString(title, 'title'));
    settings.updateTitle(info.root, info.title);
    return info;
  });

  register(IPC.updateSectionTitle, async (sectionId, title) =>
    workspace.world.updateSectionTitle(
      requireString(sectionId, 'sectionId'),
      requireString(title, 'title')
    )
  );

  register(IPC.search, (query) => workspace.search(requireString(query, 'query')));
  register(IPC.cancelSearch, () => workspace.cancelSearch());

  register(IPC.recentFiles, () =>
    workspace.world.isOpen ? settings.recentFiles(workspace.world.root) : []
  );

  register(IPC.setRecentFiles, async (files) => {
    if (!workspace.world.isOpen) {
      throw new AppError('NO_WORLD', '尚未打开世界');
    }
    settings.setRecentFiles(
      workspace.world.root,
      requireStringArray(files, 'files')
    );
  });

  register(IPC.updatePreferences, (patch) => {
    const value = requireObject(patch, 'patch');
    return settings.updatePreferences(value as PreferencesPatch);
  });

  register(IPC.windowMinimize, () => {
    focusWindow()?.minimize();
  });

  register(IPC.windowToggleMaximize, () => {
    const win = focusWindow();
    if (!win) {
      return false;
    }
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
    return win.isMaximized();
  });

  register(IPC.windowClose, () => {
    focusWindow()?.close();
  });

  register(IPC.windowIsMaximized, () => focusWindow()?.isMaximized() ?? false);

  register(IPC.assistantSettings, () => assistant.settingsView());

  register(IPC.assistantUpdateSettings, (input) => {
    const value = requireObject(input, 'input');
    return assistant.updateSettings(value as unknown as AssistantSettingsUpdate);
  });

  register(IPC.assistantDefaultModel, (model) =>
    assistant.setDefaultModel(optionalModelRef(model, 'model'))
  );

  register(IPC.assistantAccessMode, (mode) => {
    if (!isAssistantAccessMode(mode)) {
      throw new Error('访问模式无效');
    }
    return assistant.setAccessMode(mode);
  });

  register(IPC.assistantStatus, () => assistant.getStatus());
  register(IPC.assistantModels, () => assistant.refreshModels());
  register(IPC.assistantFetchModels, (input) =>
    assistant.fetchRemoteModels(modelFetchInput(input))
  );
  register(IPC.assistantAgents, () => assistant.listAgents());
  register(IPC.assistantSkills, () => assistant.listSkills());
  register(IPC.assistantPickAttachments, async () => {
    const result = await dialog.showOpenDialog({
      title: '选择要发送的文件或图片',
      properties: ['openFile', 'multiSelections']
    });
    if (result.canceled) {
      return [];
    }
    const settled = await Promise.allSettled(
      result.filePaths.slice(0, 20).map((filePath) => describeAttachment(filePath))
    );
    return settled.flatMap((item) => (item.status === 'fulfilled' ? [item.value] : []));
  });
  register(IPC.assistantReadAttachment, (path) =>
    readAttachmentFile(requireString(path, 'path'))
  );
  register(IPC.assistantRestart, () => assistant.restart());
  register(IPC.assistantListSessions, () => assistant.listSessions());
  register(IPC.assistantCreateSession, (model, agent) =>
    assistant.createSession(
      optionalModelRef(model, 'model'),
      typeof agent === 'string' && agent.trim() ? agent.trim() : null
    )
  );
  register(IPC.assistantGetSession, (sessionID) =>
    assistant.getSession(requireString(sessionID, 'sessionID'))
  );
  register(IPC.assistantDeleteSession, (sessionID) =>
    assistant.deleteSession(requireString(sessionID, 'sessionID'))
  );
  register(IPC.assistantRenameSession, (sessionID, title) =>
    assistant.renameSession(
      requireString(sessionID, 'sessionID'),
      requireString(title, 'title')
    )
  );
  register(IPC.assistantForkSession, (sessionID) =>
    assistant.forkSession(requireString(sessionID, 'sessionID'))
  );
  register(IPC.assistantPinSession, (sessionID, pinned) =>
    assistant.setSessionPinned(
      requireString(sessionID, 'sessionID'),
      Boolean(pinned)
    )
  );
  register(IPC.assistantSwitchAgent, (sessionID, agent) =>
    assistant.switchAgent(
      requireString(sessionID, 'sessionID'),
      requireString(agent, 'agent')
    )
  );
  register(IPC.assistantPrompt, (sessionID, text, files, skills) =>
    assistant.prompt(
      requireString(sessionID, 'sessionID'),
      requireString(text, 'text'),
      promptAttachments(files),
      promptSkills(skills)
    )
  );
  register(IPC.assistantInterrupt, (sessionID) =>
    assistant.interrupt(requireString(sessionID, 'sessionID'))
  );
  register(IPC.assistantCompact, (sessionID) =>
    assistant.compactContext(requireString(sessionID, 'sessionID'))
  );
  register(IPC.assistantSwitchModel, (sessionID, model) =>
    assistant.switchModel(
      requireString(sessionID, 'sessionID'),
      requireModelRef(model, 'model')
    )
  );
  register(IPC.assistantRevert, (sessionID, messageID) =>
    assistant.revert(
      requireString(sessionID, 'sessionID'),
      requireString(messageID, 'messageID')
    )
  );
  register(IPC.assistantPermissionReply, (sessionID, requestID, decision) => {
    const value = requireString(decision, 'decision');
    if (value !== 'once' && value !== 'always' && value !== 'reject') {
      throw new AppError('INVALID_ARGUMENT', 'decision 无效');
    }
    return assistant.replyPermission(
      requireString(sessionID, 'sessionID'),
      requireString(requestID, 'requestID'),
      value
    );
  });
  register(IPC.assistantQuestionReply, (sessionID, questionID, answer) =>
    assistant.replyQuestion(
      requireString(sessionID, 'sessionID'),
      requireString(questionID, 'questionID'),
      questionAnswer(answer)
    )
  );
  register(IPC.assistantQuestionCancel, (sessionID, questionID) =>
    assistant.cancelQuestion(
      requireString(sessionID, 'sessionID'),
      requireString(questionID, 'questionID')
    )
  );

  register(IPC.gitStatus, () => workspace.git.status());
  register(IPC.gitLog, async (limit) =>
    workspace.git.log(typeof limit === 'number' ? limit : 300)
  );
  register(IPC.gitBranches, () => workspace.git.branches());
  register(IPC.gitStage, async (paths) =>
    workspace.git.stage(requireStringArray(paths, 'paths'))
  );
  register(IPC.gitUnstage, async (paths) =>
    workspace.git.unstage(requireStringArray(paths, 'paths'))
  );
  register(IPC.gitDiscard, async (paths) =>
    workspace.git.discard(requireStringArray(paths, 'paths'))
  );
  register(IPC.gitCommit, async (message, amend) =>
    workspace.git.commit(requireString(message, 'message'), Boolean(amend))
  );
  register(IPC.gitPush, () => workspace.git.push());
  register(IPC.gitPull, () => workspace.git.pull());
  register(IPC.gitFetch, () => workspace.git.fetchRemote());
  register(IPC.gitFileDiff, async (path, staged) =>
    workspace.git.fileDiff(requireString(path, 'path'), Boolean(staged))
  );
  register(IPC.gitCommitDiff, async (hash) =>
    workspace.git.commitDiff(requireString(hash, 'hash'))
  );
  register(IPC.gitCreateBranch, async (name) =>
    workspace.git.createBranch(requireString(name, 'name'))
  );
  register(IPC.gitCreateBranchAt, async (name, startPoint) =>
    workspace.git.createBranchAt(
      requireString(name, 'name'),
      requireString(startPoint, 'startPoint')
    )
  );
  register(IPC.gitCheckoutBranch, async (name) =>
    workspace.git.checkoutBranch(requireString(name, 'name'))
  );
  register(IPC.gitCheckoutCommit, async (hash) =>
    workspace.git.checkoutCommit(requireString(hash, 'hash'))
  );
  register(IPC.gitTagCommit, async (hash, name) =>
    workspace.git.tagCommit(requireString(hash, 'hash'), requireString(name, 'name'))
  );
  register(IPC.gitCherryPick, async (hash) =>
    workspace.git.cherryPick(requireString(hash, 'hash'))
  );
  register(IPC.gitRevert, async (hash) =>
    workspace.git.revert(requireString(hash, 'hash'))
  );
  register(IPC.gitInit, () => workspace.git.init());
  register(IPC.gitIdentity, () => workspace.git.identity());
  register(IPC.gitSetIdentity, async (name, email) =>
    workspace.git.setIdentity(requireString(name, 'name'), requireString(email, 'email'))
  );
  register(IPC.gitSetExecutable, async (value) => {
    const executable = requireString(value, 'executable').trim().slice(0, 1000);
    const resolved = await detectGit(executable);
    settings.updatePreferences({ git: { executable } });
    state.gitVersion = resolved.version;
    state.gitExecutable = resolved.executable;
    return { version: resolved.version, executable: resolved.executable };
  });
  register(IPC.gitPickExecutable, async () => {
    const win = focusWindow();
    const options: Electron.OpenDialogOptions = {
      title: '选择 Git 可执行文件',
      buttonLabel: '使用',
      properties: ['openFile']
    };
    const result = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options);
    return result.canceled ? null : result.filePaths[0] ?? null;
  });
}

export function logStartupError(error: unknown): void {
  console.error('Startup error:', errorMessage(error));
}
