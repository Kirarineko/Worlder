import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Bug,
  ChevronsDownUp,
  ClipboardCopy,
  Copy,
  FileDiff,
  FilePlus2,
  FileText,
  FolderOpen,
  FolderPlus,
  FolderTree,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  Map as MapIcon,
  PencilLine,
  Pin,
  PinOff,
  RefreshCw,
  RotateCcw,
  Tag,
  Trash2,
  Undo2,
  X,
  XCircle
} from 'lucide-react';
import type {
  CreatureNode,
  FileNode,
  GitChange,
  GitCommit,
  HistoryEvent,
  MapSummary,
  SectionEntry,
  SectionInfo
} from '@shared/types';
import { isCardPreset } from '@shared/entries';
import { assistantAttachmentLocalPath } from '@shared/assistant';
import type { AssistantAttachment } from '@shared/assistant';
import { relativeInsideDirectory } from '@shared/paths';
import { ActivityRail } from './components/ActivityRail';
import { CreateSectionDialog } from './components/CreateSectionDialog';
import { CustomTimelineExplorer } from './components/CustomTimelineExplorer';
import { SectionEntryDialog } from './components/SectionEntryDialog';
import { AssistantSidebar } from './components/AssistantSidebar';
import { ContextMenu, type ContextMenuModel } from './components/ContextMenu';
import { CreatureDialog } from './components/CreatureDialog';
import { CreatureExplorer } from './components/CreatureExplorer';
import { CreatureOverview } from './components/CreatureOverview';
import { Dialog } from './components/Dialog';
import { DiffView } from './components/DiffView';
import { DocumentEditor } from './components/DocumentEditor';
import { ExternalFilePreview } from './components/ExternalFilePreview';
import { FileExplorer } from './components/FileExplorer';
import { GitHistoryView } from './components/GitHistoryView';
import { GitPanel } from './components/GitPanel';
import { HistoryCalendarView } from './components/HistoryCalendarView';
import { HistoryExplorer } from './components/HistoryExplorer';
import { HomeView } from './components/HomeView';
import { MapDialog } from './components/MapDialog';
import { MapExplorer } from './components/MapExplorer';
import { MapOverview } from './components/MapOverview';
import { MapWorkspace } from './components/MapWorkspace';
import { SearchPanel } from './components/SearchPanel';
import { SectionEntriesExplorer } from './components/SectionEntriesExplorer';
import { SettingsView } from './components/SettingsView';
import { StatusBar } from './components/StatusBar';
import { TabsBar } from './components/TabsBar';
import { TitleBar } from './components/TitleBar';
import { Toasts } from './components/Toasts';
import { WelcomeScreen } from './components/WelcomeScreen';
import {
  DEFAULT_EDITOR_PREFERENCES,
  DEFAULT_LAYOUT_PREFERENCES,
  DEFAULT_TABS_PREFERENCES,
  normalizeEditorPreferences
} from '@shared/preferences';
import type { EditorPreferences } from '@shared/types';
import { AssistantProvider } from './state/useAssistant';
import { useWorkspace } from './state/useWorkspace';
import type { OpenTab } from './state/types';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function relativeTaxonPath(path: string, sectionPath: string): string[] {
  if (path === sectionPath) {
    return [];
  }
  if (!path.startsWith(`${sectionPath}/`)) {
    return [];
  }
  return path
    .slice(sectionPath.length + 1)
    .split('/')
    .filter(Boolean);
}

function EmptyWorkspace({
  title,
  description,
  actionLabel,
  onAction
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="workspace-empty">
      <div className="workspace-empty-icon">
        <FileText size={28} />
      </div>
      <h2>{title}</h2>
      <p>{description}</p>
      {actionLabel && onAction && (
        <button type="button" className="button primary" onClick={onAction}>
          <FilePlus2 size={14} />
          {actionLabel}
        </button>
      )}
      <div className="workspace-empty-hint">
        <span className="kbd">Ctrl+B</span>
        <span>切换侧栏</span>
        <span className="kbd">Ctrl+Shift+F</span>
        <span>搜索全文</span>
      </div>
    </div>
  );
}

export default function App() {
  const ws = useWorkspace();
  const [contextMenu, setContextMenu] = useState<ContextMenuModel | null>(null);
  const [inlineRenamePath, setInlineRenamePath] = useState<string | null>(null);
  const [cursor, setCursor] = useState<{ line: number; column: number } | null>(null);
  const [editorPreferences, setEditorPreferences] = useState<EditorPreferences>({
    ...DEFAULT_EDITOR_PREFERENCES
  });
  const [explorerWidth, setExplorerWidth] = useState(
    DEFAULT_LAYOUT_PREFERENCES.explorerWidth
  );
  const [assistantWidth, setAssistantWidth] = useState(
    DEFAULT_LAYOUT_PREFERENCES.assistantWidth
  );
  const [tabsWheelReversed, setTabsWheelReversed] = useState(
    DEFAULT_TABS_PREFERENCES.wheelReversed
  );
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [createSectionOpen, setCreateSectionOpen] = useState(false);
  const [sectionEntryDialog, setSectionEntryDialog] = useState<{
    section: SectionInfo;
    entry: SectionEntry | null;
  } | null>(null);
  const [resizing, setResizing] = useState(false);
  const widthRef = useRef(explorerWidth);
  widthRef.current = explorerWidth;
  const preferencesRef = useRef(editorPreferences);
  preferencesRef.current = editorPreferences;

  const world = ws.world;
  const section =
    world?.sections.find((item) => item.id === ws.activeSectionId) ??
    world?.sections.find((item) => item.implemented) ??
    world?.sections[0] ??
    null;
  const cardPreset = section && isCardPreset(section.preset) ? section.preset : null;
  const cardNoun =
    cardPreset === 'character'
      ? '角色'
      : cardPreset === 'city'
        ? '城市'
        : cardPreset === 'custom-card'
          ? section?.title ?? '条目'
          : null;

  useEffect(() => {
    setCursor(null);
  }, [ws.activeTabId]);

  useEffect(() => {
    if (!ws.boot) {
      return;
    }
    const preferences = ws.boot.preferences;
    preferencesRef.current = preferences.editor;
    setEditorPreferences(preferences.editor);
    setExplorerWidth(preferences.layout.explorerWidth);
    setAssistantWidth(preferences.layout.assistantWidth);
    setTabsWheelReversed(preferences.tabs.wheelReversed);
  }, [ws.boot]);

  useEffect(() => {
    if (typeof window.worlder.onBeforeClose !== 'function') {
      return;
    }
    return window.worlder.onBeforeClose(() => {
      void ws.flushWorkspace().finally(() => {
        window.worlder.closeReady();
      });
    });
  }, [ws.flushWorkspace]);

  useEffect(() => {
    setContextMenu(null);
  }, [ws.panel, world?.root, ws.activeTabId]);

  useEffect(() => {
    setInlineRenamePath(null);
  }, [ws.activeSectionId, ws.panel, world?.root]);

  useEffect(() => {
    if (!resizing) {
      return;
    }
    const move = (event: PointerEvent) => {
      const railWidth =
        Number.parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue('--rail-narrow')
        ) || 56;
      const next = Math.max(220, Math.min(460, event.clientX - railWidth));
      setExplorerWidth(next);
    };
    const up = () => {
      setResizing(false);
      void window.worlder
        .updatePreferences({ layout: { explorerWidth: widthRef.current } })
        .catch((error) => {
          ws.pushToast(messageOf(error), 'error');
        });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [resizing, ws.pushToast]);

  const copyText = useCallback(
    async (text: string) => {
      try {
        await window.worlder.copyText(text);
        ws.pushToast('已复制', 'success');
      } catch (error) {
        ws.pushToast(messageOf(error), 'error');
      }
    },
    [ws.pushToast]
  );

  const revealEntry = useCallback(
    (path: string) => {
      void window.worlder.revealEntry(path).catch((error) => {
        ws.pushToast(messageOf(error), 'error');
      });
    },
    [ws.pushToast]
  );

  const openEntry = useCallback(
    (path: string) => {
      void window.worlder.openExternal(path).catch((error) => {
        ws.pushToast(messageOf(error), 'error');
      });
    },
    [ws.pushToast]
  );

  const openAssistantAttachment = useCallback(
    (attachment: AssistantAttachment) => {
      const absolute = assistantAttachmentLocalPath(attachment);
      if (!absolute || !world) {
        return;
      }
      const relative = relativeInsideDirectory(world.root, absolute);
      if (relative) {
        void ws.openFile(relative);
        return;
      }
      void ws.openExternalFile({
        path: absolute,
        name: attachment.name,
        ...(attachment.mime ? { mime: attachment.mime } : {}),
        ...(attachment.preview ? { preview: attachment.preview } : {})
      });
    },
    [world, ws]
  );

  const persistPreferences = useCallback(
    (patch: Parameters<typeof window.worlder.updatePreferences>[0]) => {
      void window.worlder.updatePreferences(patch).catch((error) => {
        ws.pushToast(messageOf(error), 'error');
      });
    },
    [ws.pushToast]
  );

  const openAssistantSettings = useCallback(() => {
    ws.openSettings();
    window.setTimeout(() => {
      document.querySelector('.assistant-settings')?.scrollIntoView({ block: 'start' });
    }, 160);
  }, [ws.openSettings]);

  const updateEditorPreferences = useCallback(
    (patch: Partial<EditorPreferences>) => {
      const next = normalizeEditorPreferences({
        ...preferencesRef.current,
        ...patch
      });
      preferencesRef.current = next;
      setEditorPreferences(next);
      persistPreferences({ editor: next });
    },
    [persistPreferences]
  );

  const resetEditorPreferences = useCallback(() => {
    const next = { ...DEFAULT_EDITOR_PREFERENCES };
    preferencesRef.current = next;
    setEditorPreferences(next);
    persistPreferences({ editor: next });
  }, [persistPreferences]);

  const updateTabsWheelReversed = useCallback(
    (wheelReversed: boolean) => {
      setTabsWheelReversed(wheelReversed);
      persistPreferences({ tabs: { wheelReversed } });
    },
    [persistPreferences]
  );

  const revealWorld = useCallback(() => {
    void window.worlder.revealWorld().catch((error) => {
      ws.pushToast(messageOf(error), 'error');
    });
  }, [ws.pushToast]);

  const handleCursor = useCallback((line: number | null, column: number | null) => {
    setCursor(line && column ? { line, column } : null);
  }, []);

  const openNodeMenu = useCallback(
    (
      event: React.MouseEvent,
      node: FileNode,
      selectedPaths?: string[],
      inlineRename = false
    ) => {
      event.preventDefault();
      event.stopPropagation();
      const primary: ContextMenuModel['primary'] = [];
      const secondary: ContextMenuModel['primary'] = [];
      const paths =
        selectedPaths && selectedPaths.length > 0 ? selectedPaths : [node.path];

      if (paths.length > 1) {
        primary.push({
          label: `删除 ${paths.length} 个项目`,
          icon: Trash2,
          danger: true,
          onSelect: () => ws.askDeletePaths(paths)
        });
        secondary.push({
          label: '复制路径',
          icon: Copy,
          onSelect: () => void copyText(paths.join('\n'))
        });
        setContextMenu({ x: event.clientX, y: event.clientY, primary, secondary });
        return;
      }

      if (node.kind === 'file') {
        primary.push(
          { label: '打开', icon: FileText, onSelect: () => void ws.openFile(node.path) },
          {
            label: '重命名',
            icon: PencilLine,
            onSelect: () => {
              if (inlineRename) {
                setInlineRenamePath(node.path);
              } else {
                ws.askRenameEntry(node.path, node.name);
              }
            }
          },
          { label: '复制路径', icon: Copy, onSelect: () => void copyText(node.path) },
          {
            label: '删除',
            icon: Trash2,
            danger: true,
            onSelect: () => ws.askDeleteEntry(node.path, node.name, false)
          }
        );
        secondary.push(
          { label: '在系统中显示', icon: FolderOpen, onSelect: () => revealEntry(node.path) }
        );
      } else {
        primary.push(
          {
            label: '新建文档',
            icon: FilePlus2,
            onSelect: () => ws.askCreateEntry(node.path, 'file')
          },
          {
            label: '新建文件夹',
            icon: FolderPlus,
            onSelect: () => ws.askCreateEntry(node.path, 'directory')
          },
          {
            label: '重命名',
            icon: PencilLine,
            onSelect: () => {
              if (inlineRename) {
                setInlineRenamePath(node.path);
              } else {
                ws.askRenameEntry(node.path, node.name);
              }
            }
          },
          {
            label: '删除',
            icon: Trash2,
            danger: true,
            onSelect: () => ws.askDeleteEntry(node.path, node.name, true)
          }
        );
        secondary.push(
          { label: '在系统中显示', icon: FolderOpen, onSelect: () => revealEntry(node.path) },
          { label: '复制路径', icon: Copy, onSelect: () => void copyText(node.path) },
          {
            label: '收起文件夹',
            icon: ChevronsDownUp,
            onSelect: () =>
              ws.setExpanded((prev) => {
                const next = new Set(prev);
                next.delete(node.path);
                return next;
              })
          }
        );
      }

      setContextMenu({ x: event.clientX, y: event.clientY, primary, secondary });
    },
    [copyText, revealEntry, ws]
  );

  const openEntryMenu = useCallback(
    (event: React.MouseEvent, entry: SectionEntry) => {
      event.preventDefault();
      event.stopPropagation();
      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        primary: [
          {
            label: '打开',
            icon: FileText,
            disabled: !entry.baseExists,
            onSelect: () => void ws.openFile(entry.basePath)
          },
          {
            label: '新建文档',
            icon: FilePlus2,
            onSelect: () => ws.askCreateEntry(entry.path, 'file')
          },
          {
            label: '重命名',
            icon: PencilLine,
            onSelect: () => ws.askRenameEntry(entry.path, entry.dirName)
          },
          {
            label: '删除',
            icon: Trash2,
            danger: true,
            onSelect: () => ws.askDeleteEntry(entry.path, entry.dirName, true)
          }
        ],
        secondary: [
          {
            label: '新建文件夹',
            icon: FolderPlus,
            onSelect: () => ws.askCreateEntry(entry.path, 'directory')
          },
          {
            label: '复制路径',
            icon: Copy,
            onSelect: () => void copyText(entry.path)
          },
          {
            label: '在系统中显示',
            icon: FolderOpen,
            onSelect: () => revealEntry(entry.path)
          }
        ]
      });
    },
    [copyText, revealEntry, ws]
  );

  const openCreatureNodeMenu = useCallback(
    (event: React.MouseEvent, node: CreatureNode) => {
      event.preventDefault();
      event.stopPropagation();
      if (!section || section.preset !== 'creature') {
        return;
      }
      const primary: ContextMenuModel['primary'] = [];
      const secondary: ContextMenuModel['primary'] = [];
      if (node.kind === 'taxon') {
        primary.push(
          {
            label: '新建物种',
            icon: Bug,
            onSelect: () =>
              void ws.askCreateCreature(section, relativeTaxonPath(node.path, section.path))
          }
        );
        if (node.depth < 6) {
          primary.push({
            label: '新建子分类',
            icon: FolderTree,
            onSelect: () => ws.askCreateTaxon(section, node.path)
          });
        }
        primary.push(
          {
            label: '重命名',
            icon: PencilLine,
            onSelect: () => ws.askRenameEntry(node.path, node.name)
          },
          {
            label: '删除分类',
            icon: Trash2,
            danger: true,
            onSelect: () => ws.askDeleteEntry(node.path, node.name, true)
          }
        );
        secondary.push(
          {
            label: '复制路径',
            icon: Copy,
            onSelect: () => void copyText(node.path)
          },
          {
            label: '在系统中显示',
            icon: FolderOpen,
            onSelect: () => revealEntry(node.path)
          }
        );
      } else {
        primary.push(
          {
            label: '打开基础档案',
            icon: FileText,
            disabled: !node.baseExists,
            onSelect: () => void ws.openFile(node.basePath)
          },
          {
            label: '重命名',
            icon: PencilLine,
            onSelect: () => ws.askRenameEntry(node.path, node.dirName)
          },
          {
            label: '删除物种',
            icon: Trash2,
            danger: true,
            onSelect: () => ws.askDeleteEntry(node.path, node.dirName, true)
          }
        );
        secondary.push(
          {
            label: '复制路径',
            icon: Copy,
            onSelect: () => void copyText(node.path)
          },
          {
            label: '在系统中显示',
            icon: FolderOpen,
            onSelect: () => revealEntry(node.path)
          }
        );
      }
      setContextMenu({ x: event.clientX, y: event.clientY, primary, secondary });
    },
    [copyText, revealEntry, section, ws]
  );

  const openCreatureBlankMenu = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (!section || section.preset !== 'creature') {
        return;
      }
      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        primary: [
          {
            label: '新建物种',
            icon: Bug,
            onSelect: () => void ws.askCreateCreature(section)
          },
          {
            label: '新建顶级分类',
            icon: FolderTree,
            onSelect: () => ws.askCreateTaxon(section, '')
          },
          {
            label: '刷新',
            icon: RefreshCw,
            onSelect: () => void ws.loadCreatures(section.id)
          }
        ],
        secondary: []
      });
    },
    [section, ws]
  );

  const openMapMenu = useCallback(
    (event: React.MouseEvent, map: MapSummary) => {
      event.preventDefault();
      event.stopPropagation();
      if (!section || section.preset !== 'map') {
        return;
      }
      const snapshot = ws.mapSnapshot;
      const primaryMapId = snapshot?.primaryMapId ?? null;
      const pinnedMapIds = snapshot?.pinnedMapIds ?? [];
      const isPrimary = primaryMapId === map.id;
      const isPinned = pinnedMapIds.includes(map.id);
      const primary: ContextMenuModel['primary'] = [
        {
          label: '打开地图',
          icon: MapIcon,
          onSelect: () => void ws.selectMap(section.id, map.slug)
        }
      ];
      if (!isPrimary) {
        primary.push({
          label: isPinned ? '取消置顶' : '置顶',
          icon: isPinned ? PinOff : Pin,
          onSelect: () =>
            void ws.updateMapOrganization(
              section.id,
              primaryMapId,
              isPinned
                ? pinnedMapIds.filter((id) => id !== map.id)
                : [...pinnedMapIds, map.id]
            )
        });
      }
      primary.push(
        {
          label: '重命名',
          icon: PencilLine,
          onSelect: () => ws.askRenameMap(section, map)
        },
        {
          label: '删除地图',
          icon: Trash2,
          danger: true,
          onSelect: () => ws.askDeleteEntry(map.path, map.title, true)
        }
      );
      const secondary: ContextMenuModel['primary'] = [
        {
          label: '复制路径',
          icon: Copy,
          onSelect: () => void copyText(map.path)
        },
        {
          label: '在系统中显示',
          icon: FolderOpen,
          onSelect: () => revealEntry(map.path)
        },
        {
          label: '刷新',
          icon: RefreshCw,
          onSelect: () => void ws.loadMaps(section.id)
        }
      ];
      if (isPrimary) {
        secondary.push({
          label: '取消主地图',
          icon: MapIcon,
          onSelect: () =>
            void ws.updateMapOrganization(section.id, null, pinnedMapIds)
        });
      } else {
        secondary.push({
          label: '设置为主地图',
          icon: MapIcon,
          onSelect: () =>
            void ws.updateMapOrganization(
              section.id,
              map.id,
              pinnedMapIds.filter((id) => id !== map.id)
            )
        });
      }
      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        primary,
        secondary
      });
    },
    [copyText, revealEntry, section, ws]
  );

  const openHistoryEventMenu = useCallback(
    (event: React.MouseEvent, historyEvent: HistoryEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const isOverview = historyEvent.path.endsWith('/总览.md');
      const targetPath = isOverview
        ? historyEvent.path.slice(0, -'/总览.md'.length)
        : historyEvent.path;
      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        primary: [
          {
            label: '打开',
            icon: FileText,
            onSelect: () => void ws.openFile(historyEvent.path)
          },
          {
            label: '重命名',
            icon: PencilLine,
            onSelect: () =>
              ws.askRenameEntry(
                targetPath,
                isOverview
                  ? historyEvent.title
                  : historyEvent.path.split('/').pop() ?? historyEvent.title
              )
          },
          {
            label: '删除',
            icon: Trash2,
            danger: true,
            onSelect: () =>
              ws.askDeleteEntry(
                targetPath,
                historyEvent.title,
                isOverview
              )
          }
        ],
        secondary: [
          {
            label: '复制路径',
            icon: Copy,
            onSelect: () => void copyText(historyEvent.path)
          },
          {
            label: '在系统中显示',
            icon: FolderOpen,
            onSelect: () => revealEntry(historyEvent.path)
          }
        ]
      });
    },
    [copyText, revealEntry, ws]
  );

  const openBlankMenu = useCallback(
    (event: React.MouseEvent, parentPath: string) => {
      event.preventDefault();
      event.stopPropagation();
      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        primary: [
          {
            label: '新建文档',
            icon: FilePlus2,
            onSelect: () => ws.askCreateEntry(parentPath, 'file')
          },
          {
            label: '新建文件夹',
            icon: FolderPlus,
            onSelect: () => ws.askCreateEntry(parentPath, 'directory')
          },
          {
            label: '刷新',
            icon: RefreshCw,
            onSelect: () => {
              if (ws.activeSectionId) {
                void ws.loadTree(ws.activeSectionId);
              }
            }
          }
        ],
        secondary: [
          {
            label: '全部折叠',
            icon: ChevronsDownUp,
            onSelect: () => ws.setExpanded(new Set())
          },
          {
            label: '在系统中显示板块',
            icon: FolderOpen,
            onSelect: () => {
              if (section) {
                revealEntry(section.path);
              }
            }
          }
        ]
      });
    },
    [revealEntry, section, ws]
  );

  const openGitChangeMenu = useCallback(
    (event: React.MouseEvent, change: GitChange, staged: boolean) => {
      event.preventDefault();
      event.stopPropagation();
      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        primary: [
          {
            label: '打开差异',
            icon: FileDiff,
            onSelect: () => ws.openDiffForChange(change.path, staged)
          },
          staged
            ? {
                label: '取消暂存',
                icon: ArrowDownToLine,
                onSelect: () => void ws.unstagePaths([change.path])
              }
            : {
                label: '暂存',
                icon: ArrowUpFromLine,
                onSelect: () => void ws.stagePaths([change.path])
              },
          {
            label: '丢弃',
            icon: RotateCcw,
            danger: true,
            onSelect: () =>
              ws.askDiscardPaths([change.path], `丢弃 ${change.path} 的更改?`)
          },
          { label: '复制路径', icon: Copy, onSelect: () => void copyText(change.path) }
        ],
        secondary: [
          {
            label: '在系统中显示',
            icon: FolderOpen,
            onSelect: () => revealEntry(change.path)
          }
        ]
      });
    },
    [copyText, revealEntry, ws]
  );

  const openCommitMenu = useCallback(
    (event: React.MouseEvent, commit: GitCommit) => {
      event.preventDefault();
      event.stopPropagation();
      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        primary: [
          {
            label: '打开差异',
            icon: FileDiff,
            onSelect: () => ws.openCommitDiff(commit.hash, commit.subject)
          },
          {
            label: '复制哈希',
            icon: Copy,
            onSelect: () => void copyText(commit.hash)
          },
          {
            label: '创建分支',
            icon: GitBranch,
            onSelect: () => ws.askCreateBranchAt(commit.hash, commit.subject)
          },
          {
            label: '打标签',
            icon: Tag,
            onSelect: () => ws.askTagCommit(commit.hash, commit.subject)
          }
        ],
        secondary: [
          {
            label: '检出此提交',
            icon: GitCommitHorizontal,
            onSelect: () => ws.askCheckoutCommit(commit.hash, commit.subject)
          },
          {
            label: 'Cherry-pick',
            icon: GitMerge,
            onSelect: () => ws.askCherryPick(commit.hash, commit.subject)
          },
          {
            label: 'Revert',
            icon: Undo2,
            onSelect: () => ws.askRevertCommit(commit.hash, commit.subject)
          },
          {
            label: '复制提交信息',
            icon: ClipboardCopy,
            onSelect: () => void copyText(commit.subject)
          }
        ]
      });
    },
    [copyText, ws]
  );

  const openTabMenu = useCallback(
    (event: React.MouseEvent, tab: OpenTab) => {
      event.preventDefault();
      event.stopPropagation();
      const primary: ContextMenuModel['primary'] = [
        { label: '关闭', icon: X, onSelect: () => ws.closeTab(tab.id) },
        { label: '关闭其他', icon: XCircle, onSelect: () => ws.closeOtherTabs(tab.id) },
        { label: '关闭全部', icon: XCircle, onSelect: () => ws.closeAllTabs() }
      ];
      if (tab.kind === 'file') {
        primary.push({
          label: '复制路径',
          icon: Copy,
          onSelect: () => void copyText(tab.path)
        });
      }
      if (tab.kind === 'external') {
        primary.push({
          label: '复制路径',
          icon: Copy,
          onSelect: () => void copyText(tab.path)
        });
      }
      if (tab.kind === 'calendar') {
        primary.push({
          label: '打开 date.json',
          icon: FileText,
          onSelect: () => void ws.openFile(tab.calendarPath)
        });
        primary.push({
          label: '复制路径',
          icon: Copy,
          onSelect: () => void copyText(tab.calendarPath)
        });
      }
      const secondary: ContextMenuModel['primary'] = [];
      if (tab.kind === 'file') {
        secondary.push({
          label: '在系统中显示',
          icon: FolderOpen,
          onSelect: () => revealEntry(tab.path)
        });
      }
      if (tab.kind === 'calendar') {
        secondary.push({
          label: '在系统中显示',
          icon: FolderOpen,
          onSelect: () => revealEntry(tab.calendarPath)
        });
      }
      setContextMenu({ x: event.clientX, y: event.clientY, primary, secondary });
    },
    [copyText, revealEntry, ws]
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (ws.dialog || !world) {
        return;
      }
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && event.shiftKey && key === 'a') {
        event.preventDefault();
        setAssistantOpen((value) => !value);
        return;
      }
      if (mod && !event.shiftKey && key === 'b') {
        event.preventDefault();
        ws.toggleHome();
        return;
      }
      if (mod && event.shiftKey && key === 'f') {
        event.preventDefault();
        ws.openSearch();
        return;
      }
      if (mod && event.shiftKey && key === 'g') {
        event.preventDefault();
        ws.openGit();
        return;
      }
      if (mod && key === ',') {
        event.preventDefault();
        ws.openSettings();
        return;
      }
      if (mod && key === 'w' && ws.activeTabId) {
        event.preventDefault();
        ws.closeTab(ws.activeTabId);
        return;
      }
      if (mod && key === 's') {
        const handled = event.defaultPrevented;
        event.preventDefault();
        const tab = ws.activeTab;
        if (!handled && tab?.kind === 'file' && tab.dirty && !tab.loading) {
          void ws.saveFile(tab.path, tab.content);
        }
        return;
      }
      if (event.altKey && !mod && /^[1-9]$/.test(event.key)) {
        const target = world.sections.filter((item) => item.implemented)[
          Number(event.key) - 1
        ];
        if (target) {
          event.preventDefault();
          ws.selectSection(target.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [world, ws]);

  const requestSectionEntry = useCallback(
    (target: SectionInfo, entry: SectionEntry | null = null) => {
      setSectionEntryDialog({ section: target, entry });
    },
    []
  );

  const activeTab = ws.activeTab;
  const workspaceContent = useMemo(() => {
    if (!world) {
      return null;
    }
    if (ws.panel === 'home') {
      return (
        <HomeView
          world={world}
          section={section}
          recentFiles={ws.recentFiles}
          gitStatus={ws.gitStatus}
          onOpenSection={() => {
            if (section) {
              ws.selectSection(section.id);
            }
          }}
          onOpenFile={(path) => void ws.openFile(path)}
          onCreateEntry={() => {
            if (!section) {
              return;
            }
            if (section.preset === 'custom-card' || section.preset === 'custom-timeline') {
              requestSectionEntry(section);
            } else if (isCardPreset(section.preset)) {
              ws.askCreateSectionEntry(section);
            } else if (section.preset === 'history') {
              ws.openCalendar(section);
            } else if (section.preset === 'creature') {
              void ws.askCreateCreature(section);
            } else if (section.preset === 'map') {
              ws.askCreateMap(section);
            } else {
              ws.askCreateEntry(section.path, 'file');
            }
          }}
          onOpenGit={ws.openGit}
          onOpenSettings={ws.openSettings}
          onOpenWorld={ws.openWorld}
          onRevealWorld={revealWorld}
        />
      );
    }
    if (activeTab?.kind === 'external') {
      return (
        <ExternalFilePreview
          key={activeTab.id}
          tab={activeTab}
          editorFontSize={editorPreferences.fontSize}
          editorLineHeight={editorPreferences.lineHeight}
        />
      );
    }
    if (section?.preset === 'map') {
      const map = ws.activeMap;
      if (map) {
        return (
          <MapWorkspace
            key={`${map.id}:${ws.mapRevision}`}
            detail={map}
            maps={ws.mapSnapshot?.maps ?? []}
            sections={world.sections}
            saving={ws.mapSaving}
            updatedAt={ws.mapUpdatedAt}
            onSaveLayer={(layerId, features) =>
              ws.saveMapLayer(section.id, map.slug, layerId, features)
            }
            onOpenDoc={(path) => void ws.openFile(path)}
            onOpenMap={(slug) => void ws.selectMap(section.id, slug)}
            onUpdateNotes={(notes) =>
              ws.updateMapMeta(section.id, map.slug, { notes })
            }
            onRefresh={() => void ws.reloadActiveMap()}
          />
        );
      }
      if (ws.activeMapSlug && ws.mapDetailLoading) {
        return (
          <div className="workspace-empty">
            <span className="spinner" />
            <h2>正在打开地图</h2>
            <p>读取底图和图层数据。</p>
          </div>
        );
      }
      if (ws.activeMapSlug && ws.mapDetailError) {
        return (
          <EmptyWorkspace
            title="无法打开地图"
            description={ws.mapDetailError}
            actionLabel="重试"
            onAction={() => void ws.reloadActiveMap()}
          />
        );
      }
      return (
        <MapOverview
          section={section}
          snapshot={ws.mapSnapshot}
          loading={ws.mapLoading}
          error={ws.mapError}
          onCreateMap={() => ws.askCreateMap(section)}
          onOpenMap={(slug) => void ws.selectMap(section.id, slug)}
          onRefresh={() => void ws.loadMaps(section.id)}
          onMapMenu={openMapMenu}
        />
      );
    }
    if (!activeTab) {
      if (ws.panel === 'git') {
        return (
          <EmptyWorkspace
            title="Git 面板已经打开"
            description="点击一个提交或文件查看差异, 或者从左侧打开文档。"
          />
        );
      }
      if (ws.panel === 'search') {
        return (
          <EmptyWorkspace
            title="搜索整个世界"
            description="在左侧输入关键词, 点击结果即可在编辑器中打开。"
          />
        );
      }
      if (section?.preset === 'creature') {
        return (
          <CreatureOverview
            section={section}
            snapshot={ws.creatureSnapshot}
            loading={ws.creatureLoading}
            error={ws.creatureError}
            onOpenFile={(path) => void ws.openFile(path)}
            onCreateCreature={() => void ws.askCreateCreature(section)}
            onRefresh={() => void ws.loadCreatures(section.id)}
          />
        );
      }
      if (section?.preset === 'custom-timeline') {
        return (
          <EmptyWorkspace
            title={`${section.title}板块`}
            description="从左侧时间线选择事件, 或新建一项并填写日期."
            actionLabel="新建事件"
            onAction={() => requestSectionEntry(section)}
          />
        );
      }
      if (cardPreset && section && cardNoun) {
        return (
          <EmptyWorkspace
            title={`${section.title}板块`}
            description={`从左侧选择${cardNoun}, 或新建一个${cardNoun}后打开基础档案。`}
            actionLabel={`新建${cardNoun}`}
            onAction={() =>
              cardPreset === 'custom-card'
                ? requestSectionEntry(section)
                : ws.askCreateSectionEntry(section)
            }
          />
        );
      }
      if (section?.preset === 'history') {
        return (
          <EmptyWorkspace
            title={`${section.title}板块`}
            description="从左侧时间线选择事件, 或新建事件后打开文档。"
            actionLabel="打开日历"
            onAction={() => ws.openCalendar(section)}
          />
        );
      }
      return (
        <EmptyWorkspace
          title={section ? `${section.title}板块` : '这个板块还没有文档'}
          description="新建一个 Markdown 文档, 或从左侧文件树打开已有文件。"
          actionLabel={section ? '新建文档' : undefined}
          onAction={section ? () => ws.askCreateEntry(section.path, 'file') : undefined}
        />
      );
    }
    if (activeTab.kind === 'file') {
      return (
        <DocumentEditor
          key={activeTab.id}
          tab={activeTab}
          onChange={(content) => ws.updateFileContent(activeTab.path, content)}
          onSave={ws.saveFile}
          onMode={(mode) => ws.setFileMode(activeTab.path, mode)}
          onSetProperties={(show) => ws.setFileProperties(activeTab.path, show)}
          onSetYamlSource={(show) => ws.setFileYamlSource(activeTab.path, show)}
          onCursor={handleCursor}
          onReveal={revealEntry}
          onOpenExternal={openEntry}
          onOpenPath={(path) => void ws.openFile(path)}
          editorFontSize={editorPreferences.fontSize}
          editorLineHeight={editorPreferences.lineHeight}
        />
      );
    }
    if (activeTab.kind === 'diff') {
      return <DiffView tab={activeTab} onCopy={copyText} />;
    }
    if (activeTab.kind === 'history') {
      return (
        <GitHistoryView
          commits={ws.gitLog}
          loading={ws.gitLoading}
          error={ws.gitError}
          onOpenCommit={(hash, subject) => ws.openCommitDiff(hash, subject)}
          onCommitMenu={openCommitMenu}
          onRefresh={() => void ws.refreshGit()}
        />
      );
    }
    if (activeTab.kind === 'calendar') {
      return (
        <HistoryCalendarView
          tab={activeTab}
          onOpenFile={(path) => void ws.openFile(path)}
          onSaveCalendar={ws.saveCalendarFile}
          onToast={ws.pushToast}
        />
      );
    }
    return (
      <SettingsView
        world={world}
        versions={ws.versions}
        platform={ws.platform}
        gitVersion={ws.gitVersion}
        gitExecutable={ws.gitExecutable}
        gitExecutablePreference={ws.gitExecutablePreference}
        gitStatus={ws.gitStatus}
        identity={ws.gitIdentity}
        onUpdateWorldTitle={ws.updateWorldTitle}
        onUpdateSectionTitle={ws.updateSectionTitle}
        onDeleteSection={(sectionId) => {
          const target = world.sections.find((item) => item.id === sectionId);
          if (target) {
            ws.askDeleteSection(target);
          }
        }}
        onUpdateCreatureLevels={ws.updateCreatureLevels}
        onRevealWorld={revealWorld}
        onOpenWorld={ws.openWorld}
        onCloseWorld={() => void ws.closeWorld()}
        onOpenGit={ws.openGit}
        onInitGit={ws.initializeGit}
        onSetIdentity={ws.setGitIdentity}
        onSetGitExecutable={ws.setGitExecutable}
        editorFontSize={editorPreferences.fontSize}
        editorLineHeight={editorPreferences.lineHeight}
        onEditorFontSizeChange={(fontSize) => updateEditorPreferences({ fontSize })}
        onEditorLineHeightChange={(lineHeight) =>
          updateEditorPreferences({ lineHeight })
        }
        onResetEditorPreferences={resetEditorPreferences}
        tabsWheelReversed={tabsWheelReversed}
        onTabsWheelReversedChange={updateTabsWheelReversed}
      />
    );
  }, [
    activeTab,
    copyText,
    handleCursor,
    openCommitMenu,
    openEntry,
    openMapMenu,
    requestSectionEntry,
    revealEntry,
    section,
    tabsWheelReversed,
    updateTabsWheelReversed,
    world,
    ws
  ]);

  const explorer = useMemo(() => {
    if (!world) {
      return null;
    }
    if (ws.panel === 'search') {
      return (
        <SearchPanel
          query={ws.searchQuery}
          onQueryChange={ws.setSearchQuery}
          response={ws.searchResponse}
          loading={ws.searchLoading}
          error={ws.searchError}
          onOpen={(path, line) => void ws.openFile(path, line)}
        />
      );
    }
    if (ws.panel === 'git') {
      return (
        <GitPanel
          world={world}
          gitVersion={ws.gitVersion}
          status={ws.gitStatus}
          log={ws.gitLog}
          branches={ws.gitBranches}
          identity={ws.gitIdentity}
          loading={ws.gitLoading}
          error={ws.gitError}
          onRefresh={() => void ws.refreshGit()}
          onStage={(paths) => void ws.stagePaths(paths)}
          onUnstage={(paths) => void ws.unstagePaths(paths)}
          onDiscard={(paths, label) => ws.askDiscardPaths(paths, label)}
          onCommit={ws.commitChanges}
          onPush={ws.pushChanges}
          onPull={ws.pullChanges}
          onOpenDiff={ws.openDiffForChange}
          onChangeMenu={openGitChangeMenu}
          onOpenCommit={(hash, subject) => ws.openCommitDiff(hash, subject)}
          onCommitMenu={openCommitMenu}
          onOpenHistory={() => {
            ws.openHistory();
            void ws.refreshGit();
          }}
          onCreateBranch={ws.askCreateBranch}
          onCheckoutBranch={(name) => void ws.checkoutBranch(name)}
          onOpenSettings={ws.openSettings}
          onInitGit={() => void ws.initializeGit()}
        />
      );
    }
    if (section && section.preset === 'map') {
      return (
        <MapExplorer
          key={section.id}
          section={section}
          snapshot={ws.mapSnapshot}
          loading={ws.mapLoading}
          error={ws.mapError}
          activeMap={ws.activeMap}
          activeSlug={ws.activeMapSlug}
          onSelectMap={(slug) => void ws.selectMap(section.id, slug)}
          onCreateMap={() => ws.askCreateMap(section)}
          onRefresh={() => void ws.loadMaps(section.id)}
          onMapMenu={openMapMenu}
          onToggleLayer={(layerId, visible) => {
            const active = ws.activeMap;
            if (active) {
              void ws.updateMapMeta(section.id, active.slug, {
                layers: [{ id: layerId, visible }]
              });
            }
          }}
        />
      );
    }
    if (section && section.preset === 'history') {
      return (
        <HistoryExplorer
          key={section.id}
          section={section}
          snapshot={ws.historySnapshot}
          loading={ws.historyLoading}
          error={ws.historyError}
          activePath={activeTab?.kind === 'file' ? activeTab.path : null}
          selectedPath={ws.selectedPath}
          onSelectPath={ws.setSelectedPath}
          onOpenEvent={(event) => void ws.openFile(event.path)}
          onCreateEvent={ws.createHistoryEvent}
          onRefresh={() => {
            if (ws.activeSectionId) {
              void ws.loadHistory(ws.activeSectionId);
            }
          }}
          onOpenCalendar={() => ws.openCalendar(section)}
          onEventMenu={openHistoryEventMenu}
        />
      );
    }
    if (section?.preset === 'custom-timeline') {
      return (
        <CustomTimelineExplorer
          key={section.id}
          section={section}
          entries={ws.sectionEntries}
          loading={ws.entriesLoading}
          error={ws.entriesError}
          onCreate={() => requestSectionEntry(section)}
          onRefresh={() => void ws.loadEntries(section.id)}
          onOpenEntry={(entry) => void ws.openFile(entry.basePath)}
          onEditEntry={(entry) => requestSectionEntry(section, entry)}
        />
      );
    }
    if (section && section.preset === 'creature') {
      return (
        <CreatureExplorer
          key={section.id}
          section={section}
          snapshot={ws.creatureSnapshot}
          loading={ws.creatureLoading}
          error={ws.creatureError}
          activePath={activeTab?.kind === 'file' ? activeTab.path : null}
          selectedPath={ws.selectedPath}
          onOpenFile={(path) => void ws.openFile(path)}
          onSelectPath={ws.setSelectedPath}
          onCreateCreature={(initialTaxonPath) =>
            void ws.askCreateCreature(section, initialTaxonPath)
          }
          onCreateTaxon={(parentPath) => ws.askCreateTaxon(section, parentPath)}
          onCreateTaxonNote={(node) =>
            void ws.createTaxonNote({ sectionId: section.id, path: node.path })
          }
          onRefresh={() => void ws.loadCreatures(section.id)}
          onNodeMenu={openCreatureNodeMenu}
          onBlankMenu={openCreatureBlankMenu}
        />
      );
    }
    if (section && isCardPreset(section.preset)) {
      return (
        <SectionEntriesExplorer
          key={section.id}
          section={section}
          preset={section.preset}
          entries={ws.sectionEntries}
          entriesLoading={ws.entriesLoading}
          entriesError={ws.entriesError}
          tree={ws.tree}
          treeLoading={ws.treeLoading}
          treeError={ws.treeError}
          expanded={ws.expanded}
          selectedPath={ws.selectedPath}
          activePath={activeTab?.kind === 'file' ? activeTab.path : null}
          onCreateEntry={() => ws.askCreateSectionEntry(section)}
          onRefresh={() => {
            if (ws.activeSectionId) {
              void ws.loadTree(ws.activeSectionId);
              void ws.loadEntries(ws.activeSectionId);
            }
          }}
          onOpenEntry={(entry) => void ws.openFile(entry.basePath)}
          onSelectPath={ws.setSelectedPath}
          onOpenFile={(path) => void ws.openFile(path)}
          onToggleDirectory={(path) =>
            ws.setExpanded((prev) => {
              const next = new Set(prev);
              if (next.has(path)) {
                next.delete(path);
              } else {
                next.add(path);
              }
              return next;
            })
          }
          onFileContextMenu={(event, node, paths) =>
            openNodeMenu(event, node, paths, true)
          }
          onBlankContextMenu={openBlankMenu}
          onEntryContextMenu={openEntryMenu}
          onEditEntry={(entry) => requestSectionEntry(section, entry)}
          renamingPath={inlineRenamePath}
          onRenameSubmit={async (path, name) => {
            const ok = await ws.renameEntry(path, name);
            if (ok) {
              setInlineRenamePath(null);
            }
            return ok;
          }}
          onRenameCancel={() => setInlineRenamePath(null)}
        />
      );
    }
    if (section) {
      return (
        <FileExplorer
          section={section}
          tree={ws.tree}
          loading={ws.treeLoading}
          error={ws.treeError}
          expanded={ws.expanded}
          selectedPath={ws.selectedPath}
          activePath={activeTab?.kind === 'file' ? activeTab.path : null}
          onToggleDirectory={(path) =>
            ws.setExpanded((prev) => {
              const next = new Set(prev);
              if (next.has(path)) {
                next.delete(path);
              } else {
                next.add(path);
              }
              return next;
            })
          }
          onSelectPath={ws.setSelectedPath}
          onOpenFile={(path) => void ws.openFile(path)}
          onContextMenu={(event, node, paths) =>
            openNodeMenu(event, node, paths, true)
          }
          onBlankContextMenu={openBlankMenu}
          onMoveEntry={(path, targetParentPath) =>
            void ws.moveEntry(path, targetParentPath)
          }
          onNewFile={(parentPath) => ws.askCreateEntry(parentPath, 'file')}
          onNewFolder={(parentPath) => ws.askCreateEntry(parentPath, 'directory')}
          onRefresh={() => {
            if (ws.activeSectionId) {
              void ws.loadTree(ws.activeSectionId);
            }
          }}
          onCollapseAll={() => ws.setExpanded(new Set())}
          renamingPath={inlineRenamePath}
          onRenameSubmit={async (path, name) => {
            const ok = await ws.renameEntry(path, name);
            if (ok) {
              setInlineRenamePath(null);
            }
            return ok;
          }}
          onRenameCancel={() => setInlineRenamePath(null)}
        />
      );
    }
    return null;
  }, [
    activeTab,
    openBlankMenu,
    openCommitMenu,
    openCreatureBlankMenu,
    openCreatureNodeMenu,
    openEntryMenu,
    openGitChangeMenu,
    openHistoryEventMenu,
    openMapMenu,
    openNodeMenu,
    inlineRenamePath,
    requestSectionEntry,
    section,
    world,
    ws
  ]);

  const changeCount = ws.gitStatus
    ? new Set(ws.gitStatus.changes.map((change) => change.path)).size
    : 0;
  const showExplorer = Boolean(world);

  return (
    <AssistantProvider worldRoot={world?.root ?? null}>
      <div className={`app platform-${ws.platform}${resizing ? ' resizing' : ''}`}>
      <TitleBar
        world={world}
        activeTab={activeTab}
        activeSectionTitle={ws.panel === 'section' ? section?.title ?? null : null}
        panel={ws.panel}
        platform={ws.platform}
        onToggleHome={() => {
          if (world) {
            ws.toggleHome();
          }
        }}
        onOpenSearch={() => world && ws.openSearch()}
        onOpenGit={() => world && ws.openGit()}
        onOpenSettings={() => world && ws.openSettings()}
        assistantOpen={assistantOpen}
        onToggleAssistant={() => setAssistantOpen((value) => !value)}
      />

      {world ? (
        <>
          <div
            className="app-body"
            style={{ '--explorer-width': `${explorerWidth}px` } as React.CSSProperties}
          >
            <ActivityRail
              world={world}
              wide={ws.panel === 'home'}
              panel={ws.panel}
              activeSectionId={ws.activeSectionId}
              changeCount={changeCount}
              onSelectSection={ws.selectSection}
              onGoHome={ws.toggleHome}
              onOpenSearch={ws.openSearch}
              onCreateSection={() => setCreateSectionOpen(true)}
              onOpenGit={ws.openGit}
              onOpenSettings={ws.openSettings}
            />
            {showExplorer && (
              <div
                className="explorer-shell"
                style={{ width: explorerWidth }}
                inert={ws.panel === 'home'}
                aria-hidden={ws.panel === 'home'}
              >
                {explorer}
                <div
                  className="explorer-resizer"
                  role="separator"
                  aria-orientation="vertical"
                  onPointerDown={(event) => {
                    event.preventDefault();
                    setResizing(true);
                  }}
                />
              </div>
            )}
            <main className="workspace">
              {ws.panel !== 'home' && (
                <TabsBar
                  tabs={ws.tabs}
                  activeTabId={ws.activeTabId}
                  wheelReversed={tabsWheelReversed}
                  onActivate={ws.activateTab}
                  onClose={ws.closeTab}
                  onContextMenu={openTabMenu}
                />
              )}
              <div className={`workspace-content ${ws.panel === 'home' ? 'home' : ''}`}>
                {workspaceContent}
              </div>
            </main>
            {assistantOpen && (
              <AssistantSidebar
                width={assistantWidth}
                onWidthChange={setAssistantWidth}
                onWidthCommit={(nextWidth) => {
                  setAssistantWidth(nextWidth);
                  persistPreferences({ layout: { assistantWidth: nextWidth } });
                }}
                onClose={() => setAssistantOpen(false)}
                onOpenSettings={openAssistantSettings}
                onOpenAttachment={openAssistantAttachment}
              />
            )}
          </div>
          <StatusBar
            world={world}
            gitStatus={ws.gitStatus}
            activeTab={activeTab}
            cursor={cursor}
            onOpenGit={ws.openGit}
          />
        </>
      ) : (
        <WelcomeScreen
          loading={!ws.boot && !ws.bootError}
          error={ws.bootError ?? ws.welcomeError}
          recent={ws.recent}
          busy={ws.busy}
          gitVersion={ws.gitVersion}
          versions={ws.versions}
          onCreate={() => void ws.createWorld()}
          onOpen={() => void ws.openWorld()}
          onOpenRecent={(path) => void ws.openRecentWorld(path)}
        />
      )}

      <ContextMenu menu={contextMenu} onClose={() => setContextMenu(null)} />
      <Dialog request={ws.dialog} onClose={ws.closeDialog} />
      <CreatureDialog request={ws.creatureDialog} onClose={ws.closeCreatureDialog} />
      <MapDialog request={ws.mapDialog} onClose={ws.closeMapDialog} />
      {createSectionOpen && (
        <CreateSectionDialog
          onClose={() => setCreateSectionOpen(false)}
          onCreate={async (input) => {
            await ws.createSection(input);
          }}
        />
      )}
      {sectionEntryDialog && (
        <SectionEntryDialog
          key={sectionEntryDialog.entry?.path ?? 'new-entry'}
          section={sectionEntryDialog.section}
          entry={sectionEntryDialog.entry}
          onClose={() => setSectionEntryDialog(null)}
          onCreate={async (input) => {
            await ws.createSectionEntry(input);
          }}
          onUpdate={ws.updateSectionEntry}
        />
      )}
      <Toasts toasts={ws.toasts} onRemove={ws.removeToast} />
      </div>
    </AssistantProvider>
  );
}
