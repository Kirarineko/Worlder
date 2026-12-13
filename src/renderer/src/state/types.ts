import type { CreatureSnapshot, FileContentKind, SectionInfo } from '@shared/types';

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

export interface ExternalTab {
  kind: 'external';
  id: string;
  path: string;
  title: string;
  fileKind: FileContentKind;
  content: string;
  mime: string;
  size: number;
  preview?: string;
  loading: boolean;
  error: string | null;
}

export interface SettingsTab {
  kind: 'settings';
  id: string;
  title: string;
}

export type OpenTab =
  | FileTab
  | DiffTab
  | HistoryTab
  | CalendarTab
  | ExternalTab
  | SettingsTab;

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

export interface SavePromptRequest {
  kind: 'save';
  title: string;
  description: string;
  detail?: string;
  saveLabel?: string;
  discardLabel?: string;
  submit: () => Promise<void>;
  discard: () => void | Promise<void>;
}

export type DialogRequest = PromptRequest | ConfirmRequest | SavePromptRequest;

export interface CreatureDialogRequest {
  section: SectionInfo;
  snapshot: CreatureSnapshot | null;
  initialTaxonPath?: string[];
  submit: (input: {
    name: string;
    taxonPath: string[];
    summary: string;
  }) => Promise<void>;
}

export interface MapDialogRequest {
  section: SectionInfo;
  submit: (input: { name: string; imagePath: string }) => Promise<void>;
}

export function isFileTab(tab: OpenTab | undefined): tab is FileTab {
  return tab?.kind === 'file';
}