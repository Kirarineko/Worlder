import { describe, expect, it } from 'vitest';
import {
  DEFAULT_APP_PREFERENCES,
  mergeAppPreferences,
  normalizeAppPreferences,
  normalizeEditorPreferences,
  normalizeGitPreferences,
  normalizeLayoutPreferences,
  normalizeTabsPreferences
} from '../src/shared/preferences';

describe('preferences', () => {
  it('normalizes editor size and line height', () => {
    expect(normalizeEditorPreferences({ fontSize: 99, lineHeight: 0.2 })).toEqual({
      fontSize: 24,
      lineHeight: 1.2
    });
    expect(normalizeEditorPreferences({ fontSize: 18, lineHeight: 2.05 })).toEqual({
      fontSize: 18,
      lineHeight: 2.05
    });
  });

  it('normalizes explorer width', () => {
    expect(normalizeLayoutPreferences({ explorerWidth: 100 }).explorerWidth).toBe(220);
    expect(normalizeLayoutPreferences({ explorerWidth: 999 }).explorerWidth).toBe(460);
    expect(normalizeLayoutPreferences({ assistantWidth: 100 }).assistantWidth).toBe(320);
    expect(normalizeLayoutPreferences({ assistantWidth: 999 }).assistantWidth).toBe(560);
  });

  it('falls back to defaults for invalid settings', () => {
    expect(normalizeAppPreferences(null)).toEqual({
      editor: DEFAULT_APP_PREFERENCES.editor,
      layout: DEFAULT_APP_PREFERENCES.layout,
      git: DEFAULT_APP_PREFERENCES.git,
      tabs: DEFAULT_APP_PREFERENCES.tabs
    });
    expect(normalizeAppPreferences({ editor: 'bad', layout: [] })).toEqual({
      editor: DEFAULT_APP_PREFERENCES.editor,
      layout: DEFAULT_APP_PREFERENCES.layout,
      git: DEFAULT_APP_PREFERENCES.git,
      tabs: DEFAULT_APP_PREFERENCES.tabs
    });
  });

  it('normalizes tab scrolling preferences', () => {
    expect(normalizeTabsPreferences(undefined)).toEqual({ wheelReversed: false });
    expect(normalizeTabsPreferences({ wheelReversed: true })).toEqual({
      wheelReversed: true
    });
    expect(normalizeTabsPreferences({ wheelReversed: 'yes' } as never)).toEqual({
      wheelReversed: false
    });
  });

  it('normalizes the git executable path', () => {
    expect(normalizeGitPreferences({ executable: '  /usr/bin/git  ' })).toEqual({
      executable: '/usr/bin/git'
    });
    expect(normalizeGitPreferences({ executable: '' })).toEqual({ executable: '' });
    expect(normalizeGitPreferences(undefined)).toEqual({ executable: '' });
  });

  it('merges only known preference fields', () => {
    const next = mergeAppPreferences(DEFAULT_APP_PREFERENCES, {
      editor: { fontSize: 16 },
      layout: { explorerWidth: 320 },
      git: { executable: 'C:/Git/cmd/git.exe' },
      tabs: { wheelReversed: true },
      unknown: true
    } as never);
    expect(next.editor.fontSize).toBe(16);
    expect(next.editor.lineHeight).toBe(1.7);
    expect(next.layout.explorerWidth).toBe(320);
    expect(next.git.executable).toBe('C:/Git/cmd/git.exe');
    expect(next.tabs.wheelReversed).toBe(true);
    expect('unknown' in next).toBe(false);
  });
});