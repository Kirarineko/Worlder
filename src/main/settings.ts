import { existsSync, readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { app } from 'electron';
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

interface SettingsData {
  recentWorlds: RecentWorld[];
  preferences: AppPreferences;
  recentFiles: Record<string, string[]>;
}

function emptySettings(): SettingsData {
  return {
    recentWorlds: [],
    preferences: {
      editor: { ...DEFAULT_APP_PREFERENCES.editor },
      layout: { ...DEFAULT_APP_PREFERENCES.layout }
    },
    recentFiles: {}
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
        recentFiles: normalizeRecentFiles(raw.recentFiles)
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