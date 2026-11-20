import type { FileContentKind } from '@shared/types';

export type Panel = 'home' | 'section' | 'search' | 'git' | 'settings';

export interface FileTab {
  kind: 'file';
  id: string;
  path: string;
  title: string;
  fileKind: FileContentKind;
  content: string;
  dirty: boolean;
  loading: boolean;
  size: number;
  mtime: number;
  mime?: string;
  line?: number;
  mode: 'source' | 'preview';
  showProperties: boolean;
  showYamlSource: boolean;
}

export interface DiffTab {
  kind: 'diff';
  id: string;
  title: string;
  subtitle: string;
  copyValue: string;
  diff: string;
  truncated: boolean;
  loading: boolean;
}

export interface HistoryTab {
  kind: 'history';
  id: string;
  title: string;
}

export interface CalendarTab {
  kind: 'calendar';
  id: string;
  title: string;
  sectionId: string;
  calendarPath: string;
}

export interface SettingsTab {
  kind: 'settings';
  id: string;
  title: string;
}

export type OpenTab = FileTab | DiffTab | HistoryTab | CalendarTab | SettingsTab;

export interface ToastItem {
  id: number;
  message: string;
  kind: 'info' | 'success' | 'error';
}

export interface PromptRequest {
  kind: 'prompt';
  title: string;
  description?: string;
  label: string;
  initialValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  danger?: boolean;
  validate?: (value: string) => string | null;
  submit: (value: string) => Promise<void>;
}

export interface ConfirmRequest {
  kind: 'confirm';
  title: string;
  description: string;
  detail?: string;
  confirmLabel?: string;
  danger?: boolean;
  submit: () => Promise<void>;
}

export type DialogRequest = PromptRequest | ConfirmRequest;

export function isFileTab(tab: OpenTab | undefined): tab is FileTab {
  return tab?.kind === 'file';
}