import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { app } from 'electron';
import {
  assistantProviderPreset,
  assistantRuntimeProviderId,
  isAssistantAccessMode,
  isAssistantProviderIdValid,
  isAssistantProviderKind,
  normalizeAssistantModelEntries,
  normalizeAssistantProtocol,
  normalizeAssistantProviderId,
  uniqueAssistantProviderId
} from '../shared/assistant';
import type {
  AssistantAccessMode,
  AssistantModelRef,
  AssistantProviderView,
  AssistantSettingsUpdate,
  AssistantSettingsView
} from '../shared/assistant';
import {
  DEFAULT_APP_PREFERENCES,
  mergeAppPreferences,
  normalizeAppPreferences
} from '../shared/preferences';
import type {
  AppPreferences,
  PreferencesPatch,
  RecentWorld
} from '../shared/types';
import {
  assistantKeyStorage,
  decodeAssistantKey,
  encodeAssistantKey
} from './assistant/secrets';
import type {
  AssistantRuntimeSettings,
  StoredAssistantProvider,
  StoredAssistantSettings
} from './assistant/types';

interface SettingsData {
  recentWorlds: RecentWorld[];
  preferences: AppPreferences;
  recentFiles: Record<string, string[]>;
  assistant: StoredAssistantSettings;
}

function emptySettings(): SettingsData {
  return {
    recentWorlds: [],
    preferences: {
      editor: { ...DEFAULT_APP_PREFERENCES.editor },
      layout: { ...DEFAULT_APP_PREFERENCES.layout },
      git: { ...DEFAULT_APP_PREFERENCES.git },
      tabs: { ...DEFAULT_APP_PREFERENCES.tabs }
    },
    recentFiles: {},
    assistant: { providers: [], defaultModel: null, accessMode: 'standard' }
  };
}

function normalizeModelRef(value: unknown): AssistantModelRef | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const raw = value as Record<string, unknown>;
  const providerID =
    typeof raw.providerID === 'string' ? raw.providerID.trim().slice(0, 120) : '';
  const modelID =
    typeof raw.modelID === 'string' ? raw.modelID.trim().slice(0, 160) : '';
  const variant =
    typeof raw.variant === 'string' ? raw.variant.trim().slice(0, 40) : '';
  if (!providerID || !modelID) {
    return null;
  }
  return {
    providerID,
    modelID,
    ...(variant && !variant.includes('#') ? { variant } : {})
  };
}

function normalizeStoredAssistant(value: unknown): StoredAssistantSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { providers: [], defaultModel: null, accessMode: 'standard' };
  }
  const raw = value as Record<string, unknown>;
  const seen = new Set<string>();
  const providers: StoredAssistantProvider[] = [];
  if (Array.isArray(raw.providers)) {
    for (const item of raw.providers) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        continue;
      }
      const entry = item as Record<string, unknown>;
      if (!isAssistantProviderKind(entry.kind)) {
        continue;
      }
      const preset = assistantProviderPreset(entry.kind);
      let id = normalizeAssistantProviderId(entry.id);
      if (!id || !isAssistantProviderIdValid(id)) {
        id = assistantRuntimeProviderId(entry.kind);
      }
      id = uniqueAssistantProviderId(id, seen);
      seen.add(id);
      providers.push({
        id,
        kind: entry.kind,
        protocol: normalizeAssistantProtocol(entry.kind, entry.protocol),
        name:
          typeof entry.name === 'string' && entry.name.trim()
            ? entry.name.trim().slice(0, 80)
            : preset.label,
        baseUrl:
          typeof entry.baseUrl === 'string'
            ? entry.baseUrl.trim().slice(0, 400)
            : preset.baseUrl,
        models: normalizeAssistantModelEntries(entry.models ?? entry.modelIds),
        apiKey: typeof entry.apiKey === 'string' ? entry.apiKey : '',
        apiKeyEncrypted: entry.apiKeyEncrypted === true
      });
    }
  }
  const defaultModel = normalizeModelRef(raw.defaultModel);
  const providerIds = new Set(providers.map((item) => item.id));
  return {
    providers,
    defaultModel:
      defaultModel && providerIds.has(defaultModel.providerID) ? defaultModel : null,
    accessMode: isAssistantAccessMode(raw.accessMode) ? raw.accessMode : 'standard'
  };
}

function normalizeRecentFiles(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const result: Record<string, string[]> = {};
  for (const [root, files] of Object.entries(value as Record<string, unknown>)) {
    if (!Array.isArray(files)) {
      continue;
    }
    const safe = files
      .filter((item): item is string => typeof item === 'string')
      .slice(0, 10);
    if (safe.length > 0) {
      result[root] = safe;
    }
  }
  return result;
}

export class SettingsService {
  private readonly filePath: string;
  private data: SettingsData = emptySettings();
  private writeQueue: Promise<void> = Promise.resolve();

  constructor() {
    this.filePath = join(app.getPath('userData'), 'settings.json');
    this.data = this.read();
  }

  private read(): SettingsData {
    try {
      if (!existsSync(this.filePath)) {
        return emptySettings();
      }
      const raw = JSON.parse(readFileSync(this.filePath, 'utf8')) as Partial<SettingsData>;
      const recent = Array.isArray(raw.recentWorlds)
        ? raw.recentWorlds.filter(
            (item): item is RecentWorld =>
              Boolean(item) &&
              typeof item.path === 'string' &&
              typeof item.title === 'string' &&
              typeof item.openedAt === 'number' &&
              existsSync(item.path)
          )
        : [];
      return {
        recentWorlds: recent.slice(0, 8),
        preferences: normalizeAppPreferences(raw.preferences),
        recentFiles: normalizeRecentFiles(raw.recentFiles),
        assistant: normalizeStoredAssistant(raw.assistant)
      };
    } catch {
      return emptySettings();
    }
  }

  private persist(): void {
    const payload = JSON.stringify(this.data, null, 2) + '\n';
    this.writeQueue = this.writeQueue
      .then(async () => {
        await mkdir(dirname(this.filePath), { recursive: true });
        await writeFile(this.filePath, payload, 'utf8');
      })
      .catch((error) => {
        console.error('Failed to write settings', error);
      });
  }

  recentWorlds(): RecentWorld[] {
    return this.data.recentWorlds;
  }

  preferences(): AppPreferences {
    return normalizeAppPreferences(this.data.preferences);
  }

  updatePreferences(patch: PreferencesPatch): AppPreferences {
    this.data.preferences = mergeAppPreferences(this.data.preferences, patch);
    this.persist();
    return this.preferences();
  }

  assistantSettings(): AssistantSettingsView {
    const providers: AssistantProviderView[] = this.data.assistant.providers.map((provider) => ({
      id: provider.id,
      kind: provider.kind,
      protocol: provider.protocol,
      name: provider.name,
      baseUrl: provider.baseUrl,
      models: provider.models.map((model) => ({ ...model })),
      hasApiKey: Boolean(decodeAssistantKey(provider))
    }));
    return {
      providers,
      defaultModel: this.data.assistant.defaultModel,
      accessMode: this.data.assistant.accessMode,
      keyStorage: assistantKeyStorage()
    };
  }

  assistantRuntimeSettings(): AssistantRuntimeSettings {
    return {
      providers: this.data.assistant.providers.map((provider) => ({
        ...provider,
        models: provider.models.map((model) => ({ ...model })),
        resolvedApiKey: decodeAssistantKey(provider)
      })),
      defaultModel: this.data.assistant.defaultModel,
      accessMode: this.data.assistant.accessMode
    };
  }

  updateAssistantSettings(input: AssistantSettingsUpdate): AssistantSettingsView {
    const existing = new Map(
      this.data.assistant.providers.map((provider) => [provider.id, provider])
    );
    const seen = new Set<string>();
    const providers: StoredAssistantProvider[] = [];
    const rawProviders = Array.isArray(input?.providers) ? input.providers : [];
    for (const item of rawProviders) {
      if (!item || typeof item !== 'object' || !isAssistantProviderKind(item.kind)) {
        continue;
      }
      let id = normalizeAssistantProviderId(item.id);
      if (!id) {
        id = assistantRuntimeProviderId(item.kind);
      }
      if (!isAssistantProviderIdValid(id)) {
        throw new Error(`提供商 ID 无效: ${id}`);
      }
      if (seen.has(id)) {
        throw new Error(`提供商 ID 重复: ${id}`);
      }
      seen.add(id);
      const preset = assistantProviderPreset(item.kind);
      const previousId = normalizeAssistantProviderId(item.previousId);
      const previous =
        (previousId ? existing.get(previousId) : undefined) ?? existing.get(id);
      let apiKey = previous?.apiKey ?? '';
      let apiKeyEncrypted = previous?.apiKeyEncrypted ?? false;
      if (item.apiKey === null) {
        apiKey = '';
        apiKeyEncrypted = false;
      } else if (typeof item.apiKey === 'string' && item.apiKey.trim()) {
        const encoded = encodeAssistantKey(item.apiKey.trim());
        apiKey = encoded.apiKey;
        apiKeyEncrypted = encoded.apiKeyEncrypted;
      }
      providers.push({
        id,
        kind: item.kind,
        protocol: normalizeAssistantProtocol(item.kind, item.protocol),
        name:
          typeof item.name === 'string' && item.name.trim()
            ? item.name.trim().slice(0, 80)
            : preset.label,
        baseUrl:
          typeof item.baseUrl === 'string'
            ? item.baseUrl.trim().slice(0, 400)
            : preset.baseUrl,
        models: normalizeAssistantModelEntries(item.models),
        apiKey,
        apiKeyEncrypted
      });
    }
    const providerIds = new Set(providers.map((item) => item.id));
    const requestedModel = normalizeModelRef(input?.defaultModel);
    this.data.assistant = {
      ...this.data.assistant,
      providers,
      defaultModel:
        requestedModel && providerIds.has(requestedModel.providerID) ? requestedModel : null
    };
    this.persist();
    return this.assistantSettings();
  }

  setAssistantDefaultModel(model: AssistantModelRef | null): AssistantSettingsView {
    const normalized = normalizeModelRef(model);
    const providerIds = new Set(
      this.data.assistant.providers.map((item) => item.id)
    );
    this.data.assistant.defaultModel =
      normalized && providerIds.has(normalized.providerID) ? normalized : null;
    this.persist();
    return this.assistantSettings();
  }

  setAssistantAccessMode(mode: AssistantAccessMode): AssistantSettingsView {
    this.data.assistant.accessMode = isAssistantAccessMode(mode) ? mode : 'standard';
    this.persist();
    return this.assistantSettings();
  }

  recentFiles(root: string): string[] {
    return [...(this.data.recentFiles[root] ?? [])];
  }

  setRecentFiles(root: string, files: string[]): void {
    const safe = [...new Set(files)]
      .filter((item) => typeof item === 'string' && item.length > 0)
      .slice(0, 10);
    if (safe.length === 0) {
      delete this.data.recentFiles[root];
    } else {
      this.data.recentFiles[root] = safe;
    }
    this.persist();
  }

  addRecent(path: string, title: string): void {
    const next = this.data.recentWorlds.filter((item) => item.path !== path);
    next.unshift({ path, title, openedAt: Date.now() });
    this.data.recentWorlds = next.slice(0, 8);
    this.persist();
  }

  updateTitle(path: string, title: string): void {
    const entry = this.data.recentWorlds.find((item) => item.path === path);
    if (!entry) {
      return;
    }
    entry.title = title;
    entry.openedAt = Date.now();
    this.persist();
  }
}