import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const context = vi.hoisted(() => ({ userData: '' }));

vi.mock('electron', () => ({
  app: {
    getPath: () => context.userData
  }
}));

import { SettingsService } from '../src/main/settings';

let dirs: string[] = [];

beforeEach(async () => {
  const dir = await mkdtemp(join(tmpdir(), 'worlder-settings-'));
  dirs.push(dir);
  context.userData = dir;
});

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('SettingsService', () => {
  it('stores preferences in settings.json', async () => {
    const service = new SettingsService();
    expect(service.preferences().editor.fontSize).toBe(14);

    service.updatePreferences({
      editor: { fontSize: 18, lineHeight: 2 },
      layout: { explorerWidth: 320 }
    });
    await vi.waitFor(() => {
      expect(existsSync(join(context.userData, 'settings.json'))).toBe(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 30));

    const raw = JSON.parse(
      await readFile(join(context.userData, 'settings.json'), 'utf8')
    ) as {
      preferences: {
        editor: { fontSize: number; lineHeight: number };
        layout: { explorerWidth: number };
        git: { executable: string };
        tabs: { wheelReversed: boolean };
      };
    };
    expect(raw.preferences.editor).toEqual({ fontSize: 18, lineHeight: 2 });
    expect(raw.preferences.layout.explorerWidth).toBe(320);
    expect(raw.preferences.git.executable).toBe('');
    expect(raw.preferences.tabs.wheelReversed).toBe(false);

    const reopened = new SettingsService();
    expect(reopened.preferences().editor.fontSize).toBe(18);
    expect(reopened.preferences().layout.explorerWidth).toBe(320);
    expect(reopened.preferences().git.executable).toBe('');
    expect(reopened.preferences().tabs.wheelReversed).toBe(false);
  });

  it('stores recent files per world and keeps them after restart', async () => {
    const service = new SettingsService();
    service.setRecentFiles('C:/worlds/one', ['基础/欢迎.md', '基础/地理/星月湾.md']);
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(service.recentFiles('C:/worlds/one')).toEqual([
      '基础/欢迎.md',
      '基础/地理/星月湾.md'
    ]);

    const reopened = new SettingsService();
    expect(reopened.recentFiles('C:/worlds/one')).toEqual([
      '基础/欢迎.md',
      '基础/地理/星月湾.md'
    ]);
    expect(reopened.recentFiles('C:/worlds/two')).toEqual([]);
  });
});