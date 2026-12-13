import type {
  AppPreferences,
  EditorPreferences,
  GitPreferences,
  LayoutPreferences,
  PreferencesPatch,
  TabsPreferences
} from './types';

export const DEFAULT_EDITOR_PREFERENCES: EditorPreferences = {
  fontSize: 14,
  lineHeight: 1.7
};

export const DEFAULT_LAYOUT_PREFERENCES: LayoutPreferences = {
  explorerWidth: 284,
  assistantWidth: 380
};

export const DEFAULT_GIT_PREFERENCES: GitPreferences = {
  executable: ''
};

export const DEFAULT_TABS_PREFERENCES: TabsPreferences = {
  wheelReversed: false
};

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  editor: DEFAULT_EDITOR_PREFERENCES,
  layout: DEFAULT_LAYOUT_PREFERENCES,
  git: DEFAULT_GIT_PREFERENCES,
  tabs: DEFAULT_TABS_PREFERENCES
};

export function normalizeEditorPreferences(
  value: Partial<EditorPreferences> | null | undefined
): EditorPreferences {
  const fontSize = Number(value?.fontSize);
  const lineHeight = Number(value?.lineHeight);
  return {
    fontSize: Number.isFinite(fontSize)
      ? Math.max(11, Math.min(24, Math.round(fontSize)))
      : DEFAULT_EDITOR_PREFERENCES.fontSize,
    lineHeight: Number.isFinite(lineHeight)
      ? Math.max(1.2, Math.min(2.4, Math.round(lineHeight * 100) / 100))
      : DEFAULT_EDITOR_PREFERENCES.lineHeight
  };
}

export function normalizeLayoutPreferences(
  value: Partial<LayoutPreferences> | null | undefined
): LayoutPreferences {
  const width = Number(value?.explorerWidth);
  const assistantWidth = Number(value?.assistantWidth);
  return {
    explorerWidth: Number.isFinite(width)
      ? Math.max(220, Math.min(460, Math.round(width)))
      : DEFAULT_LAYOUT_PREFERENCES.explorerWidth,
    assistantWidth: Number.isFinite(assistantWidth)
      ? Math.max(320, Math.min(560, Math.round(assistantWidth)))
      : DEFAULT_LAYOUT_PREFERENCES.assistantWidth
  };
}

export function normalizeGitPreferences(
  value: Partial<GitPreferences> | null | undefined
): GitPreferences {
  const executable =
    typeof value?.executable === 'string' ? value.executable.trim() : '';
  return {
    executable: executable.slice(0, 1000)
  };
}

export function normalizeTabsPreferences(
  value: Partial<TabsPreferences> | null | undefined
): TabsPreferences {
  return {
    wheelReversed: value?.wheelReversed === true
  };
}

export function normalizeAppPreferences(value: unknown): AppPreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {
      editor: { ...DEFAULT_EDITOR_PREFERENCES },
      layout: { ...DEFAULT_LAYOUT_PREFERENCES },
      git: { ...DEFAULT_GIT_PREFERENCES },
      tabs: { ...DEFAULT_TABS_PREFERENCES }
    };
  }
  const raw = value as Record<string, unknown>;
  const editor =
    raw.editor && typeof raw.editor === 'object' && !Array.isArray(raw.editor)
      ? (raw.editor as Partial<EditorPreferences>)
      : undefined;
  const layout =
    raw.layout && typeof raw.layout === 'object' && !Array.isArray(raw.layout)
      ? (raw.layout as Partial<LayoutPreferences>)
      : undefined;
  const git =
    raw.git && typeof raw.git === 'object' && !Array.isArray(raw.git)
      ? (raw.git as Partial<GitPreferences>)
      : undefined;
  const tabs =
    raw.tabs && typeof raw.tabs === 'object' && !Array.isArray(raw.tabs)
      ? (raw.tabs as Partial<TabsPreferences>)
      : undefined;
  return {
    editor: normalizeEditorPreferences(editor),
    layout: normalizeLayoutPreferences(layout),
    git: normalizeGitPreferences(git),
    tabs: normalizeTabsPreferences(tabs)
  };
}

export function mergeAppPreferences(
  current: AppPreferences,
  patch: PreferencesPatch | null | undefined
): AppPreferences {
  return {
    editor: normalizeEditorPreferences({
      ...current.editor,
      ...(patch?.editor ?? {})
    }),
    layout: normalizeLayoutPreferences({
      ...current.layout,
      ...(patch?.layout ?? {})
    }),
    git: normalizeGitPreferences({
      ...current.git,
      ...(patch?.git ?? {})
    }),
    tabs: normalizeTabsPreferences({
      ...current.tabs,
      ...(patch?.tabs ?? {})
    })
  };
}