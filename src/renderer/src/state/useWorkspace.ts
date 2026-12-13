import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type {
  AppVersions,
  Bootstrap,
  CreateCreatureInput,
  CreateCreatureResult,
  CreateHistoryEventInput,
  CreateHistoryEventResult,
  CreateSectionInput,
  CreateSectionEntryInput,
  CreateTaxonInput,
  CreateTaxonNoteInput,
  CreateTaxonNoteResult,
  CreateTaxonResult,
  CreatureSnapshot,
  FileContentKind,
  FileNode,
  GitBranch,
  GitCommit,
  GitIdentity,
  GitRuntimeInfo,
  GitStatusData,
  HistorySnapshot,
  MapDetail,
  MapFeature,
  MapNotes,
  MapSnapshot,
  MapSummary,
  PickMapImageResult,
  RecentWorld,
  SearchResponse,
  SectionEntry,
  SectionInfo,
  UpdateSectionEntryInput,
  WorldInfo
} from '@shared/types';
import { isEntryPreset } from '@shared/entries';
import { mapFeatureCounts } from '@shared/maps';
import {
  basenameWorldPath,
  dirnameWorldPath,
  validateEntryName
} from '@shared/paths';
import { flushAllSaves } from './saveRegistry';
import type {
  CreatureDialogRequest,
  DialogRequest,
  FileTab,
  MapDialogRequest,
  OpenTab,
  Panel,
  ToastItem
} from './types';
import { isFileTab } from './types';

const MAX_RECENT_FILES = 10;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function findSection(info: WorldInfo, path: string): SectionInfo | null {
  return (
    info.sections.find(
      (section) => path === section.path || path.startsWith(`${section.path}/`)
    ) ?? null
  );
}

function matchesPath(path: string, changed: string[]): boolean {
  return changed.some(
    (item) => path === item || path.startsWith(`${item}/`) || item.startsWith(`${path}/`)
  );
}

function fileTitle(info: WorldInfo | null, path: string): string {
  if (info) {
    const section = findSection(info, path);
    if (section && section.preset === 'history') {
      const remainder = path.startsWith(`${section.path}/`)
        ? path.slice(section.path.length + 1)
        : path;
      const parts = remainder.split('/');
      const fileName = parts.at(-1) ?? basenameWorldPath(path);
      if (/^(总览|概述|index)\.md$/i.test(fileName)) {
        const folder = parts.at(-2) ?? '';
        return folder.replace(/^\d{1,7}(?:_\d+)?_/, '') || folder;
      }
      return (
        fileName
          .replace(/\.md$/i, '')
          .replace(/^\d{1,7}(?:_\d+)?_/, '') || fileName
      );
    }
    if (section && section.preset === 'creature') {
      const baseFile = section.baseFile ?? '基础档案.md';
      const remainder = path.startsWith(`${section.path}/`)
        ? path.slice(section.path.length + 1)
        : path;
      const parts = remainder.split('/');
      if (parts.at(-1) === '_taxon.md' && parts.length >= 2) {
        return parts.at(-2) ?? basenameWorldPath(path);
      }
      if (parts.at(-1) === baseFile && parts.length >= 2) {
        return parts.at(-2) ?? basenameWorldPath(path);
      }
    }
    if (section && isEntryPreset(section.preset)) {
      const baseFile = section.baseFile ?? '基础档案.md';
      const remainder = path.startsWith(`${section.path}/`)
        ? path.slice(section.path.length + 1)
        : path;
      const parts = remainder.split('/');
      if (parts.length === 2 && parts[1] === baseFile) {
        return parts[0] ?? basenameWorldPath(path);
      }
    }
  }
  return basenameWorldPath(path);
}

export function useWorkspace() {
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [world, setWorld] = useState<WorldInfo | null>(null);
  const [recent, setRecent] = useState<RecentWorld[]>([]);
  const [gitVersion, setGitVersion] = useState<string | null>(null);
  const [gitExecutable, setGitExecutable] = useState('git');
  const [gitExecutablePreference, setGitExecutablePreference] = useState('');
  const [versions, setVersions] = useState<AppVersions | null>(null);
  const [platform, setPlatform] = useState<string>('win32');
  const [welcomeError, setWelcomeError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [panel, setPanel] = useState<Panel>('home');
  const [lastPanel, setLastPanel] = useState<Panel>('section');
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [tabs, setTabs] = useState<OpenTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);

  const [tree, setTree] = useState<FileNode[]>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [sectionEntries, setSectionEntries] = useState<SectionEntry[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [entriesError, setEntriesError] = useState<string | null>(null);
  const [historySnapshot, setHistorySnapshot] = useState<HistorySnapshot | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [creatureSnapshot, setCreatureSnapshot] = useState<CreatureSnapshot | null>(null);
  const [creatureLoading, setCreatureLoading] = useState(false);
  const [creatureError, setCreatureError] = useState<string | null>(null);
  const [creatureDialog, setCreatureDialog] = useState<CreatureDialogRequest | null>(null);
  const [mapSnapshot, setMapSnapshot] = useState<MapSnapshot | null>(null);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [activeMap, setActiveMap] = useState<MapDetail | null>(null);
  const [activeMapSlug, setActiveMapSlug] = useState<string | null>(null);
  const [activeMapSectionId, setActiveMapSectionId] = useState<string | null>(null);
  const [mapDetailLoading, setMapDetailLoading] = useState(false);
  const [mapDetailError, setMapDetailError] = useState<string | null>(null);
  const [mapDialog, setMapDialog] = useState<MapDialogRequest | null>(null);
  const [mapSaving, setMapSaving] = useState(false);
  const [mapUpdatedAt, setMapUpdatedAt] = useState<number | null>(null);
  const [mapRevision, setMapRevision] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selectedPath, setSelectedPath] = useState<string | null>(null);

  const [gitStatus, setGitStatus] = useState<GitStatusData | null>(null);
  const [gitLog, setGitLog] = useState<GitCommit[]>([]);
  const [gitBranches, setGitBranches] = useState<GitBranch[]>([]);
  const [gitIdentity, setGitIdentity] = useState<GitIdentity | null>(null);
  const [gitLoading, setGitLoading] = useState(false);
  const [gitError, setGitError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResponse, setSearchResponse] = useState<SearchResponse | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [recentFiles, setRecentFiles] = useState<string[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [dialog, setDialog] = useState<DialogRequest | null>(null);

  const toastSeq = useRef(0);
  const treeRequest = useRef(0);
  const entriesRequest = useRef(0);
  const historyRequest = useRef(0);
  const creatureRequest = useRef(0);
  const mapRequest = useRef(0);
  const mapDetailRequest = useRef(0);
  const mapSaveCount = useRef(0);
  const gitRequest = useRef(0);
  const searchRequest = useRef(0);
  const worldRef = useRef<WorldInfo | null>(null);
  const tabsRef = useRef<OpenTab[]>([]);
  const activeTabRef = useRef<string | null>(null);
  const activeSectionRef = useRef<string | null>(null);
  const activeMapSlugRef = useRef<string | null>(null);
  const panelRef = useRef<Panel>('home');
  const lastPanelRef = useRef<Panel>('section');
  const refreshGitRef = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    worldRef.current = world;
  }, [world]);

  useLayoutEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  useLayoutEffect(() => {
    activeTabRef.current = activeTabId;
  }, [activeTabId]);

  useEffect(() => {
    activeSectionRef.current = activeSectionId;
  }, [activeSectionId]);

  useEffect(() => {
    activeMapSlugRef.current = activeMapSlug;
  }, [activeMapSlug]);

  useEffect(() => {
    panelRef.current = panel;
  }, [panel]);

  useEffect(() => {
    lastPanelRef.current = lastPanel;
  }, [lastPanel]);

  const pushToast = useCallback((message: string, kind: ToastItem['kind'] = 'info') => {
    const id = (toastSeq.current += 1);
    setToasts((prev) => [...prev.slice(-3), { id, message, kind }]);
  }, []);

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const recordRecentFile = useCallback((path: string) => {
    const info = worldRef.current;
    if (!info) {
      return;
    }
    setRecentFiles((prev) => {
      const next = [path, ...prev.filter((item) => item !== path)].slice(
        0,
        MAX_RECENT_FILES
      );
      void window.worlder.setRecentFiles(next).catch(() => undefined);
      return next;
    });
  }, []);

  const applyWorld = useCallback((info: WorldInfo, recordAsRecent: boolean) => {
    treeRequest.current += 1;
    entriesRequest.current += 1;
    historyRequest.current += 1;
    worldRef.current = info;
    setWorld(info);
    setWelcomeError(null);
    setBusy(false);
    setActiveSectionId(
      info.sections.find((section) => section.implemented)?.id ??
        info.sections[0]?.id ??
        null
    );
    setPanel('home');
    setLastPanel('section');
    setTabs([]);
    tabsRef.current = [];
    setActiveTabId(null);
    activeTabRef.current = null;
    setExpanded(new Set());
    setSelectedPath(null);
    setTree([]);
    setTreeError(null);
    setSectionEntries([]);
    setEntriesLoading(false);
    setEntriesError(null);
    setHistorySnapshot(null);
    setHistoryLoading(false);
    setHistoryError(null);
    setMapSnapshot(null);
    setMapLoading(false);
    setMapError(null);
    setActiveMap(null);
    setActiveMapSlug(null);
    setActiveMapSectionId(null);
    setMapDetailLoading(false);
    setMapDetailError(null);
    setMapDialog(null);
    setMapSaving(false);
    setMapUpdatedAt(null);
    setMapRevision(0);
    setSearchQuery('');
    setSearchResponse(null);
    setSearchError(null);
    setGitStatus(null);
    setGitLog([]);
    setGitBranches([]);
    setGitIdentity(null);
    setGitError(null);
    setRecentFiles([]);
    setDialog(null);
    if (recordAsRecent) {
      setRecent((prev) => [
        { path: info.root, title: info.title, openedAt: Date.now() },
        ...prev.filter((item) => item.path !== info.root)
      ].slice(0, 8));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await window.worlder.bootstrap();
        if (!alive) {
          return;
        }
        setBoot(data);
        setRecent(data.recentWorlds);
        setGitVersion(data.gitVersion);
        setGitExecutable(data.gitExecutable);
        setGitExecutablePreference(data.preferences.git.executable);
        setVersions(data.versions);
        setPlatform(data.platform);
        if (data.world) {
          applyWorld(data.world, false);
        } else {
          setWelcomeError(data.lastWorldError);
        }
      } catch (error) {
        if (alive) {
          setBootError(messageOf(error));
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [applyWorld]);

  const refreshWorldInfo = useCallback(async () => {
    try {
      const info = await window.worlder.refreshWorld();
      worldRef.current = info;
      setWorld(info);
      setActiveSectionId((current) =>
        info.sections.some((section) => section.id === current)
          ? current
          : info.sections.find((section) => section.implemented)?.id ??
            info.sections[0]?.id ??
            null
      );
    } catch (error) {
      pushToast(messageOf(error), 'error');
    }
  }, [pushToast]);

  const loadTree = useCallback(async (sectionId: string) => {
    if (!worldRef.current) {
      return;
    }
    const token = (treeRequest.current += 1);
    setTreeLoading(true);
    setTreeError(null);
    try {
      const nodes = await window.worlder.listTree(sectionId);
      if (token === treeRequest.current && activeSectionRef.current === sectionId) {
        setTree(nodes);
      }
    } catch (error) {
      if (token === treeRequest.current && activeSectionRef.current === sectionId) {
        setTree([]);
        setTreeError(messageOf(error));
      }
    } finally {
      if (token === treeRequest.current) {
        setTreeLoading(false);
      }
    }
  }, []);

  const loadEntries = useCallback(async (sectionId: string) => {
    const info = worldRef.current;
    const section = info?.sections.find((item) => item.id === sectionId);
    if (!section || !isEntryPreset(section.preset)) {
      setSectionEntries([]);
      setEntriesError(null);
      return;
    }
    const token = (entriesRequest.current += 1);
    setEntriesLoading(true);
    setEntriesError(null);
    try {
      const entries = await window.worlder.listSectionEntries(sectionId);
      if (token === entriesRequest.current && activeSectionRef.current === sectionId) {
        setSectionEntries(entries);
      }
    } catch (error) {
      if (token === entriesRequest.current && activeSectionRef.current === sectionId) {
        setSectionEntries([]);
        setEntriesError(messageOf(error));
      }
    } finally {
      if (token === entriesRequest.current) {
        setEntriesLoading(false);
      }
    }
  }, []);

  const loadHistory = useCallback(async (sectionId: string) => {
    const info = worldRef.current;
    const section = info?.sections.find((item) => item.id === sectionId);
    if (!section || section.preset !== 'history') {
      setHistorySnapshot(null);
      setHistoryError(null);
      return;
    }
    const token = (historyRequest.current += 1);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const snapshot = await window.worlder.listHistoryEvents(sectionId);
      if (token === historyRequest.current && activeSectionRef.current === sectionId) {
        setHistorySnapshot(snapshot);
      }
    } catch (error) {
      if (token === historyRequest.current && activeSectionRef.current === sectionId) {
        setHistorySnapshot(null);
        setHistoryError(messageOf(error));
      }
    } finally {
      if (token === historyRequest.current) {
        setHistoryLoading(false);
      }
    }
  }, []);

  const loadCreatures = useCallback(async (sectionId: string) => {
    const info = worldRef.current;
    const section = info?.sections.find((item) => item.id === sectionId);
    if (!section || section.preset !== 'creature') {
      setCreatureSnapshot(null);
      setCreatureError(null);
      return;
    }
    const token = (creatureRequest.current += 1);
    setCreatureLoading(true);
    setCreatureError(null);
    try {
      const snapshot = await window.worlder.listCreatureTree(sectionId);
      if (token === creatureRequest.current && activeSectionRef.current === sectionId) {
        setCreatureSnapshot(snapshot);
      }
    } catch (error) {
      if (token === creatureRequest.current && activeSectionRef.current === sectionId) {
        setCreatureSnapshot(null);
        setCreatureError(messageOf(error));
      }
    } finally {
      if (token === creatureRequest.current) {
        setCreatureLoading(false);
      }
    }
  }, []);

  const loadMaps = useCallback(async (sectionId: string) => {
    const info = worldRef.current;
    const section = info?.sections.find((item) => item.id === sectionId);
    if (!section || section.preset !== 'map') {
      setMapSnapshot(null);
      setMapError(null);
      return;
    }
    const token = (mapRequest.current += 1);
    setMapLoading(true);
    setMapError(null);
    try {
      const snapshot = await window.worlder.listMaps(sectionId);
      if (token === mapRequest.current && activeSectionRef.current === sectionId) {
        setMapSnapshot(snapshot);
        const currentSlug = activeMapSlugRef.current;
        if (currentSlug && !snapshot.maps.some((map) => map.slug === currentSlug)) {
          setActiveMapSlug(null);
          setActiveMap(null);
          setActiveMapSectionId(null);
        }
      }
    } catch (error) {
      if (token === mapRequest.current && activeSectionRef.current === sectionId) {
        setMapSnapshot(null);
        setMapError(messageOf(error));
      }
    } finally {
      if (token === mapRequest.current) {
        setMapLoading(false);
      }
    }
  }, []);

  const loadMapDetail = useCallback(async (sectionId: string, slug: string) => {
    const token = (mapDetailRequest.current += 1);
    setMapDetailLoading(true);
    setMapDetailError(null);
    try {
      const detail = await window.worlder.readMap(sectionId, slug);
      if (token === mapDetailRequest.current) {
        setActiveMap(detail);
        setActiveMapSlug(detail.slug);
        setActiveMapSectionId(sectionId);
        setMapUpdatedAt(null);
        setMapRevision((value) => value + 1);
      }
    } catch (error) {
      if (token === mapDetailRequest.current) {
        setActiveMap(null);
        setMapDetailError(messageOf(error));
      }
    } finally {
      if (token === mapDetailRequest.current) {
        setMapDetailLoading(false);
      }
    }
  }, []);

  const reloadActiveMap = useCallback(async () => {
    if (activeMapSectionId && activeMapSlug) {
      await loadMapDetail(activeMapSectionId, activeMapSlug);
    }
  }, [activeMapSectionId, activeMapSlug, loadMapDetail]);

  const selectMap = useCallback(
    async (sectionId: string, slug: string) => {
      setPanel('section');
      setLastPanel('section');
      setActiveSectionId(sectionId);
      setActiveTabId(null);
      setSelectedPath(null);
      await loadMapDetail(sectionId, slug);
    },
    [loadMapDetail]
  );

  const saveMapLayer = useCallback(
    async (
      sectionId: string,
      slug: string,
      layerId: string,
      features: MapFeature[]
    ): Promise<void> => {
      mapSaveCount.current += 1;
      setMapSaving(true);
      try {
        await window.worlder.saveMapLayer({
          sectionId,
          slug,
          layerId,
          features
        });
        const counts = mapFeatureCounts(features);
        setMapUpdatedAt(Date.now());
        setActiveMap((prev) => {
          if (!prev || prev.slug !== slug) {
            return prev;
          }
          let total = 0;
          let points = 0;
          let lines = 0;
          for (const layer of prev.layers) {
            if (layer.id === layerId) {
              total += counts.total;
              points += counts.points;
              lines += counts.lines;
            } else {
              total += layer.features.length;
              for (const feature of layer.features) {
                if (
                  feature.geometry.type === 'Point' ||
                  feature.geometry.type === 'MultiPoint'
                ) {
                  points += 1;
                } else {
                  lines += 1;
                }
              }
            }
          }
          return {
            ...prev,
            layers: prev.layers.map((layer) =>
              layer.id === layerId ? { ...layer, features } : layer
            ),
            featureCount: total,
            pointCount: points,
            lineCount: lines
          };
        });
      } catch (error) {
        pushToast(`地图保存失败: ${messageOf(error)}`, 'error');
        throw error;
      } finally {
        mapSaveCount.current = Math.max(0, mapSaveCount.current - 1);
        setMapSaving(mapSaveCount.current > 0);
      }
    },
    [pushToast]
  );

  const updateMapMeta = useCallback(
    async (
      sectionId: string,
      slug: string,
      patch: {
        title?: string;
        zoom?: { min?: number; max?: number };
        layers?: Array<{ id: string; visible: boolean }>;
        notes?: Partial<MapNotes>;
      }
    ): Promise<void> => {
      await window.worlder.updateMapMeta({ sectionId, slug, ...patch });
      setMapUpdatedAt(Date.now());
      setActiveMap((prev) => {
        if (!prev || prev.slug !== slug) {
          return prev;
        }
        return {
          ...prev,
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          zoom: {
            min: patch.zoom?.min ?? prev.zoom.min,
            max: patch.zoom?.max ?? prev.zoom.max
          },
          layers: patch.layers
            ? prev.layers.map((layer) => {
                const change = patch.layers?.find((item) => item.id === layer.id);
                return change ? { ...layer, visible: change.visible } : layer;
              })
            : prev.layers,
          notes: {
            point: patch.notes?.point ?? prev.notes?.point ?? '',
            line: patch.notes?.line ?? prev.notes?.line ?? '',
            polygon: patch.notes?.polygon ?? prev.notes?.polygon ?? ''
          }
        };
      });
    },
    []
  );

  const updateMapOrganization = useCallback(
    async (
      sectionId: string,
      primaryMapId: string | null,
      pinnedMapIds: string[]
    ): Promise<void> => {
      await window.worlder.updateMapOrganization({
        sectionId,
        primaryMapId,
        pinnedMapIds
      });
      await refreshWorldInfo();
      await loadMaps(sectionId);
    },
    [loadMaps, refreshWorldInfo]
  );

  const askCreateMap = useCallback(
    (section: SectionInfo) => {
      setMapDialog({
        section,
        submit: async ({ name, imagePath }) => {
          const created = await window.worlder.createMap({
            sectionId: section.id,
            name,
            imagePath
          });
          await refreshWorldInfo();
          await loadMaps(section.id);
          await loadMapDetail(section.id, created.slug);
          setActiveSectionId(section.id);
          setPanel('section');
          setLastPanel('section');
          setActiveTabId(null);
          setSelectedPath(null);
          pushToast(`已新建地图 ${name}`, 'success');
        }
      });
    },
    [loadMapDetail, loadMaps, pushToast, refreshWorldInfo]
  );

  const askRenameMap = useCallback(
    (section: SectionInfo, map: MapSummary) => {
      setDialog({
        kind: 'prompt',
        title: '重命名地图',
        description: '地图目录和标题会一起更新, 已有关联通过稳定 ID 保留.',
        label: '地图名称',
        initialValue: map.title,
        confirmLabel: '重命名',
        validate: (value) => validateEntryName(value.trim()),
        submit: async (value) => {
          const renamed = await window.worlder.renameMap({
            sectionId: section.id,
            slug: map.slug,
            name: value.trim()
          });
          await refreshWorldInfo();
          await loadMaps(section.id);
          if (activeMapSlug === map.slug) {
            await loadMapDetail(section.id, renamed.slug);
          }
          pushToast(`已重命名为 ${value.trim()}`, 'success');
        }
      });
    },
    [activeMapSlug, loadMapDetail, loadMaps, pushToast, refreshWorldInfo]
  );

  const closeMapDialog = useCallback(() => setMapDialog(null), []);

  useEffect(() => {
    if (world && activeSectionId && panel !== 'search' && panel !== 'git') {
      const section = world.sections.find((item) => item.id === activeSectionId);
      if (section?.preset === 'history') {
        void loadHistory(activeSectionId);
        setSectionEntries([]);
        setEntriesError(null);
      } else if (section?.preset === 'creature') {
        setCreatureSnapshot((prev) =>
          prev && prev.sectionId !== activeSectionId ? null : prev
        );
        void loadCreatures(activeSectionId);
        setSectionEntries([]);
        setEntriesError(null);
        setHistorySnapshot(null);
        setHistoryError(null);
      } else if (section?.preset === 'map') {
        void loadMaps(activeSectionId);
        if (activeMapSectionId === activeSectionId && activeMapSlug) {
          void loadMapDetail(activeSectionId, activeMapSlug);
        }
        setSectionEntries([]);
        setEntriesError(null);
        setHistorySnapshot(null);
        setHistoryError(null);
        setCreatureSnapshot(null);
        setCreatureError(null);
      } else {
        void loadTree(activeSectionId);
        if (section && isEntryPreset(section.preset)) {
          void loadEntries(activeSectionId);
        } else {
          setSectionEntries([]);
          setEntriesError(null);
        }
        setHistorySnapshot(null);
        setHistoryError(null);
        setCreatureSnapshot(null);
        setCreatureError(null);
      }
    }
  }, [
    world?.root,
    panel,
    activeSectionId,
    activeMapSectionId,
    activeMapSlug,
    loadTree,
    loadEntries,
    loadHistory,
    loadCreatures,
    loadMaps,
    loadMapDetail
  ]);

  const refreshCurrentEntries = useCallback(async () => {
    const sectionId = activeSectionRef.current;
    if (!sectionId) {
      return;
    }
    const section = worldRef.current?.sections.find((item) => item.id === sectionId);
    if (section && isEntryPreset(section.preset)) {
      await loadEntries(sectionId);
    } else if (section?.preset === 'history') {
      await loadHistory(sectionId);
    } else if (section?.preset === 'creature') {
      await loadCreatures(sectionId);
    } else if (section?.preset === 'map') {
      await loadMaps(sectionId);
    }
  }, [loadCreatures, loadEntries, loadHistory, loadMaps]);

  const refreshGit = useCallback(async () => {
    if (!worldRef.current) {
      return;
    }
    const token = (gitRequest.current += 1);
    setGitLoading(true);
    setGitError(null);
    try {
      const status = await window.worlder.gitStatus();
      const [log, branches, identity] = await Promise.all([
        window.worlder.gitLog(300),
        window.worlder.gitBranches(),
        window.worlder.gitIdentity()
      ]);
      if (token !== gitRequest.current) {
        return;
      }
      setGitStatus(status);
      setGitLog(log);
      setGitBranches(branches);
      setGitIdentity(identity);
    } catch (error) {
      if (token === gitRequest.current) {
        setGitError(messageOf(error));
      }
    } finally {
      if (token === gitRequest.current) {
        setGitLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    refreshGitRef.current = refreshGit;
  }, [refreshGit]);

  useEffect(() => {
    if (!world?.root) {
      return;
    }
    void refreshGit();
  }, [world?.root, refreshGit]);

  useEffect(() => {
    if (!world?.root) {
      return;
    }
    const offWorld = window.worlder.onWorldChanged((event) => {
      if (event.paths.includes('worlder.json')) {
        void refreshWorldInfo();
      }
      const sectionId = activeSectionRef.current;
      if (sectionId) {
        const section = worldRef.current?.sections.find((item) => item.id === sectionId);
        if (section?.preset === 'history') {
          void loadHistory(sectionId);
        } else if (section?.preset === 'creature') {
          void loadCreatures(sectionId);
        } else if (section?.preset === 'map') {
          void loadMaps(sectionId);
        } else {
          void loadTree(sectionId);
          if (section && isEntryPreset(section.preset)) {
            void loadEntries(sectionId);
          }
        }
      }
      if (event.paths.length > 0) {
        void refreshWorldInfo();
      }
      for (const tab of tabsRef.current) {
        if (tab.kind !== 'file' || tab.dirty || tab.loading) {
          continue;
        }
        if (!matchesPath(tab.path, event.paths)) {
          continue;
        }
        void window.worlder
          .readFile(tab.path)
          .then((result) => {
            setTabs((prev) =>
              prev.map((item) =>
                item.kind === 'file' && item.id === tab.id
                  ? {
                      ...item,
                      content: result.content ?? item.content,
                      fileKind: result.kind,
                      size: result.size,
                      mtime: result.mtime,
                      mime: result.mime
                    }
                  : item
              )
            );
          })
          .catch(() => undefined);
      }
    });
    const offGit = window.worlder.onGitChanged(() => {
      void refreshGitRef.current();
    });
    return () => {
      offWorld();
      offGit();
    };
  }, [
    world?.root,
    loadTree,
    loadEntries,
    loadHistory,
    loadCreatures,
    loadMaps,
    refreshWorldInfo
  ]);

  useEffect(() => {
    if (
      !world?.root ||
      panel !== 'git' ||
      !gitStatus?.isRepo ||
      !gitStatus.upstream
    ) {
      return;
    }
    let alive = true;
    let running = false;
    const checkRemote = async () => {
      if (running) {
        return;
      }
      running = true;
      try {
        const status = await window.worlder.gitFetch();
        if (alive) {
          setGitStatus(status);
        }
      } catch {
        // Automatic remote checks stay silent; manual pull still reports errors.
      } finally {
        running = false;
      }
    };
    void checkRemote();
    const timer = window.setInterval(() => void checkRemote(), 60_000);
    const onFocus = () => void checkRemote();
    window.addEventListener('focus', onFocus);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [gitStatus?.isRepo, gitStatus?.upstream, panel, world?.root]);

  useEffect(() => {
    if (!world?.root) {
      setRecentFiles([]);
      return;
    }
    let alive = true;
    void window.worlder
      .recentFiles()
      .then((files) => {
        if (alive) {
          setRecentFiles(files.slice(0, MAX_RECENT_FILES));
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [world?.root]);

  useEffect(() => {
    const token = (searchRequest.current += 1);
    const query = world?.root ? searchQuery.trim() : '';
    if (!query) {
      setSearchResponse(null);
      setSearchLoading(false);
      setSearchError(null);
      return;
    }
    setSearchLoading(true);
    setSearchError(null);
    let started = false;
    const timer = setTimeout(() => {
      started = true;
      void window.worlder
        .search(query)
        .then((response) => {
          if (response && token === searchRequest.current) {
            setSearchResponse(response);
          }
        })
        .catch((error) => {
          if (token === searchRequest.current) {
            setSearchResponse(null);
            setSearchError(messageOf(error));
          }
        })
        .finally(() => {
          if (token === searchRequest.current) {
            setSearchLoading(false);
          }
        });
    }, 240);
    return () => {
      searchRequest.current += 1;
      clearTimeout(timer);
      if (started) {
        void window.worlder.cancelSearch().catch(() => undefined);
      }
    };
  }, [searchQuery, world?.root]);

  const revealPath = useCallback((path: string) => {
    const parts = path.split('/');
    const directories: string[] = [];
    for (let index = 1; index < parts.length; index += 1) {
      directories.push(parts.slice(0, index).join('/'));
    }
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const directory of directories) {
        next.add(directory);
      }
      return next;
    });
  }, []);

  const openFile = useCallback(
    async (path: string, line?: number) => {
      const info = worldRef.current;
      if (!info) {
        return;
      }
      const existing = tabs.find((tab) => isFileTab(tab) && tab.path === path);
      if (existing && existing.kind === 'file') {
        setActiveTabId(existing.id);
        setSelectedPath(path);
        revealPath(path);
        if (line) {
          setTabs((prev) =>
            prev.map((tab) =>
              tab.kind === 'file' && tab.path === path ? { ...tab, line } : tab
            )
          );
        }
        if (panelRef.current === 'home') {
          const section = findSection(info, path);
          if (section) {
            setPanel('section');
            setActiveSectionId(section.id);
          }
        }
        recordRecentFile(path);
        return;
      }

      const section = findSection(info, path);
      if (section) {
        setActiveSectionId(section.id);
        if (panelRef.current === 'home' || panelRef.current === 'settings') {
          setPanel('section');
          setLastPanel('section');
        }
      }

      const id = `file:${path}`;
      const tab: FileTab = {
        kind: 'file',
        id,
        path,
        title: fileTitle(info, path),
        fileKind: 'text',
        content: '',
        dirty: false,
        loading: true,
        size: 0,
        mtime: 0,
        line,
        mode: 'source',
        showProperties: false,
        showYamlSource: false
      };
      setTabs((prev) => (prev.some((item) => item.id === id) ? prev : [...prev, tab]));
      setActiveTabId(id);
      setSelectedPath(path);
      revealPath(path);
      recordRecentFile(path);

      try {
        const result = await window.worlder.readFile(path);
        setTabs((prev) =>
          prev.map((item) =>
            item.kind === 'file' && item.id === id
              ? {
                  ...item,
                  loading: false,
                  fileKind: result.kind,
                  content: result.content ?? '',
                  size: result.size,
                  mtime: result.mtime,
                  mime: result.mime,
                  dirty: false
                }
              : item
          )
        );
      } catch (error) {
        setTabs((prev) => prev.filter((item) => item.id !== id));
        if (activeTabRef.current === id) {
          setActiveTabId(null);
        }
        pushToast(messageOf(error), 'error');
      }
    },
    [pushToast, recordRecentFile, revealPath, tabs]
  );

  const openExternalFile = useCallback(
    async (input: {
      path: string;
      name: string;
      mime?: string;
      preview?: string;
    }) => {
      const id = `external:${input.path}`;
      const existing = tabsRef.current.find(
        (tab) => tab.kind === 'external' && tab.path === input.path
      );
      if (existing) {
        setActiveTabId(existing.id);
        if (panelRef.current === 'home' || panelRef.current === 'settings') {
          setPanel('section');
          setLastPanel('section');
        }
        return;
      }
      const tab: OpenTab = {
        kind: 'external',
        id,
        path: input.path,
        title: input.name,
        fileKind: 'text',
        content: '',
        mime: input.mime ?? '',
        size: 0,
        ...(input.preview ? { preview: input.preview } : {}),
        loading: true,
        error: null
      };
      setTabs((prev) => (prev.some((item) => item.id === id) ? prev : [...prev, tab]));
      setActiveTabId(id);
      if (panelRef.current === 'home' || panelRef.current === 'settings') {
        setPanel('section');
        setLastPanel('section');
      }
      try {
        const result = await window.worlder.assistantReadAttachment(input.path);
        setTabs((prev) =>
          prev.map((item) =>
            item.kind === 'external' && item.id === id
              ? {
                  ...item,
                  title: result.name || item.title,
                  fileKind: result.kind,
                  content: result.content ?? '',
                  mime: result.mime,
                  size: result.size,
                  preview: result.preview,
                  loading: false,
                  error: null
                }
              : item
          )
        );
      } catch (error) {
        setTabs((prev) =>
          prev.map((item) =>
            item.kind === 'external' && item.id === id
              ? { ...item, loading: false, error: messageOf(error) }
              : item
          )
        );
      }
    },
    []
  );

  const updateFileContent = useCallback((path: string, content: string) => {
    setTabs((prev) =>
      prev.map((tab) =>
        tab.kind === 'file' && tab.path === path
          ? { ...tab, content, dirty: true }
          : tab
      )
    );
  }, []);

  const setFileMode = useCallback((path: string, mode: FileTab['mode']) => {
    setTabs((prev) =>
      prev.map((tab) =>
        tab.kind === 'file' && tab.path === path ? { ...tab, mode } : tab
      )
    );
  }, []);

  const setFileProperties = useCallback((path: string, show: boolean) => {
    setTabs((prev) =>
      prev.map((tab) =>
        tab.kind === 'file' && tab.path === path
          ? { ...tab, showProperties: show, line: undefined }
          : tab
      )
    );
  }, []);

  const setFileYamlSource = useCallback((path: string, show: boolean) => {
    setTabs((prev) =>
      prev.map((tab) =>
        tab.kind === 'file' && tab.path === path
          ? { ...tab, showYamlSource: show }
          : tab
      )
    );
  }, []);

  const saveFile = useCallback(
    async (path: string, content: string): Promise<boolean> => {
      try {
        const result = await window.worlder.writeFile(path, content);
        setTabs((prev) =>
          prev.map((tab) =>
            tab.kind === 'file' && tab.path === path
              ? {
                  ...tab,
                  mtime: result.mtime,
                  dirty: tab.content !== content
                }
              : tab
          )
        );
        return true;
      } catch (error) {
        pushToast(`保存失败: ${messageOf(error)}`, 'error');
        return false;
      }
    },
    [pushToast]
  );

  const saveCalendarFile = useCallback(
    async (path: string, content: string): Promise<void> => {
      const openTab = tabsRef.current.find(
        (tab) => tab.kind === 'file' && tab.path === path
      );
      if (openTab?.kind === 'file' && openTab.dirty) {
        throw new Error('date.json 还有未保存的修改, 请先保存或关闭该标签页');
      }
      const result = await window.worlder.writeFile(path, content);
      const size = new TextEncoder().encode(content).length;
      setTabs((prev) =>
        prev.map((tab) =>
          tab.kind === 'file' && tab.path === path
            ? {
                ...tab,
                content,
                size,
                mtime: result.mtime,
                dirty: false,
                loading: false,
                fileKind: 'text'
              }
            : tab
        )
      );
      const sectionId = activeSectionRef.current;
      if (sectionId) {
        await loadHistory(sectionId);
      }
    },
    [loadHistory]
  );

  const flushWorkspace = useCallback(async (): Promise<boolean> => {
    if (!(await flushAllSaves())) {
      pushToast('保存失败, 操作已取消', 'error');
      return false;
    }
    for (const tab of tabsRef.current) {
      if (
        tab.kind === 'file' &&
        tab.fileKind === 'text' &&
        tab.dirty &&
        !tab.loading
      ) {
        const ok = await saveFile(tab.path, tab.content);
        if (!ok) {
          return false;
        }
      }
    }
    return true;
  }, [pushToast, saveFile]);

  const activateTab = useCallback(
    (id: string) => {
      const tab = tabs.find((item) => item.id === id);
      if (!tab) {
        return;
      }
      setActiveTabId(id);
      if (tab.kind === 'file') {
        setSelectedPath(tab.path);
        revealPath(tab.path);
        const info = worldRef.current;
        const section = info ? findSection(info, tab.path) : null;
        if (section) {
          setActiveSectionId(section.id);
        }
        if (panelRef.current === 'home' || panelRef.current === 'settings') {
          setPanel('section');
          setLastPanel('section');
        }
      }
      if (tab.kind === 'settings') {
        setPanel('settings');
        setLastPanel('settings');
      } else if (tab.kind === 'calendar') {
        setActiveSectionId(tab.sectionId);
        setPanel('section');
        setLastPanel('section');
      } else if (panelRef.current === 'home') {
        setPanel(lastPanelRef.current);
      }
    },
    [revealPath, tabs]
  );

  const removeTabs = useCallback((ids: Set<string>) => {
    const currentTabs = tabsRef.current;
    const next = currentTabs.filter((tab) => !ids.has(tab.id));
    setTabs(next);
    const activeId = activeTabRef.current;
    if (activeId && ids.has(activeId)) {
      const index = currentTabs.findIndex((tab) => tab.id === activeId);
      const fallback = next[Math.min(Math.max(index, 0), next.length - 1)];
      setActiveTabId(fallback?.id ?? null);
    }
    if (
      currentTabs.some((tab) => ids.has(tab.id) && tab.kind === 'settings') &&
      !next.some((tab) => tab.kind === 'settings') &&
      panelRef.current === 'settings'
    ) {
      setPanel(lastPanelRef.current === 'settings' ? 'section' : lastPanelRef.current);
    }
  }, []);

  const closeTab = useCallback(
    (id: string) => {
      const closing = tabsRef.current.find((tab) => tab.id === id);
      if (!closing) {
        return;
      }
      if (closing.kind !== 'file' || !closing.dirty) {
        removeTabs(new Set([id]));
        return;
      }
      setDialog({
        kind: 'save',
        title: '保存更改?',
        description: `"${closing.title}" 有未保存的更改.`,
        detail: '保存更改会写入磁盘, 放弃更改会直接关闭标签页, 取消会保留当前标签页.',
        saveLabel: '保存更改',
        discardLabel: '放弃更改',
        submit: async () => {
          const ok = await saveFile(closing.path, closing.content);
          if (!ok) {
            throw new Error('保存失败');
          }
          removeTabs(new Set([id]));
        },
        discard: () => removeTabs(new Set([id]))
      });
    },
    [removeTabs, saveFile]
  );

  const closeOtherTabs = useCallback(
    (id: string) => {
      const currentTabs = tabsRef.current;
      if (!currentTabs.some((tab) => tab.id === id)) {
        return;
      }
      const closing = currentTabs.filter((tab) => tab.id !== id);
      const ids = new Set(closing.map((tab) => tab.id));
      const dirty = closing.filter((tab) => tab.kind === 'file' && tab.dirty);
      if (dirty.length === 0) {
        setActiveTabId(id);
        removeTabs(ids);
        return;
      }
      setDialog({
        kind: 'save',
        title: '关闭其他标签页?',
        description: `${dirty.length} 个标签页有未保存的更改.`,
        detail: '保存全部更改会写入磁盘, 放弃更改会直接关闭其他标签页, 取消会保留全部标签页.',
        saveLabel: '保存全部更改',
        discardLabel: '放弃更改',
        submit: async () => {
          if (!(await flushWorkspace())) {
            throw new Error('保存失败');
          }
          setActiveTabId(id);
          removeTabs(ids);
        },
        discard: () => {
          setActiveTabId(id);
          removeTabs(ids);
        }
      });
    },
    [flushWorkspace, removeTabs]
  );

  const closeAllTabs = useCallback(() => {
    const currentTabs = tabsRef.current;
    if (currentTabs.length === 0) {
      return;
    }
    const ids = new Set(currentTabs.map((tab) => tab.id));
    const dirty = currentTabs.filter((tab) => tab.kind === 'file' && tab.dirty);
    if (dirty.length === 0) {
      removeTabs(ids);
      return;
    }
    setDialog({
      kind: 'save',
      title: '关闭全部标签页?',
      description: `${dirty.length} 个标签页有未保存的更改.`,
      detail: '保存全部更改会写入磁盘, 放弃更改会直接关闭全部标签页, 取消会保留全部标签页.',
      saveLabel: '保存全部更改',
      discardLabel: '放弃更改',
      submit: async () => {
        if (!(await flushWorkspace())) {
          throw new Error('保存失败');
        }
        removeTabs(ids);
      },
      discard: () => removeTabs(ids)
    });
  }, [flushWorkspace, removeTabs]);

  const goHome = useCallback(() => {
    if (panelRef.current !== 'home') {
      setLastPanel(panelRef.current);
    }
    setPanel('home');
  }, []);

  const toggleHome = useCallback(() => {
    if (panelRef.current === 'home') {
      const target = lastPanelRef.current;
      setPanel(target === 'home' || target === 'settings' ? 'section' : target);
    } else {
      setLastPanel(panelRef.current);
      setPanel('home');
    }
  }, []);

  const selectSection = useCallback(
    (sectionId: string) => {
      if (panelRef.current === 'section' && activeSectionRef.current === sectionId) {
        goHome();
        return;
      }
      setPanel('section');
      setLastPanel('section');
      setActiveSectionId(sectionId);
      setSelectedPath(null);
      const target = worldRef.current?.sections.find((item) => item.id === sectionId);
      if (target?.preset === 'map') {
        setActiveTabId(null);
      } else {
        const tab = tabs.find((item) => item.id === activeTabRef.current);
        if (tab?.kind === 'settings') {
          const fileTab = tabs.find((item) => item.kind === 'file');
          setActiveTabId(fileTab?.id ?? null);
        }
      }
    },
    [goHome, tabs]
  );

  const openSearch = useCallback(() => {
    setLastPanel('search');
    setPanel('search');
  }, []);

  const openGit = useCallback(() => {
    setLastPanel('git');
    setPanel('git');
    void refreshGit();
  }, [refreshGit]);

  const openSettings = useCallback(() => {
    setLastPanel('settings');
    setPanel('settings');
    setTabs((prev) => {
      if (prev.some((tab) => tab.kind === 'settings')) {
        return prev;
      }
      return [...prev, { kind: 'settings', id: 'settings', title: '设置' }];
    });
    setActiveTabId('settings');
  }, []);

  const openHistory = useCallback(() => {
    setTabs((prev) => {
      if (prev.some((tab) => tab.kind === 'history')) {
        return prev;
      }
      return [...prev, { kind: 'history', id: 'history', title: 'Git 历史' }];
    });
    setActiveTabId('history');
  }, []);

  const openFileDiff = useCallback(
    async (path: string, staged: boolean) => {
      const id = `diff:file:${staged ? 'staged' : 'worktree'}:${path}`;
      const existing = tabs.find((tab) => tab.id === id);
      if (existing) {
        setActiveTabId(id);
        return;
      }
      const tab: OpenTab = {
        kind: 'diff',
        id,
        title: basenameWorldPath(path),
        subtitle: staged ? '已暂存' : '工作区',
        copyValue: path,
        diff: '',
        truncated: false,
        loading: true
      };
      setTabs((prev) => [...prev, tab]);
      setActiveTabId(id);
      try {
        const result = await window.worlder.gitFileDiff(path, staged);
        setTabs((prev) =>
          prev.map((item) =>
            item.id === id && item.kind === 'diff'
              ? { ...item, diff: result.text, truncated: result.truncated, loading: false }
              : item
          )
        );
      } catch (error) {
        setTabs((prev) => prev.filter((item) => item.id !== id));
        pushToast(messageOf(error), 'error');
      }
    },
    [pushToast, tabs]
  );

  const openCommitDiff = useCallback(
    async (hash: string, subject: string) => {
      const id = `diff:commit:${hash}`;
      const existing = tabs.find((tab) => tab.id === id);
      if (existing) {
        setActiveTabId(id);
        return;
      }
      const tab: OpenTab = {
        kind: 'diff',
        id,
        title: subject || hash.slice(0, 7),
        subtitle: hash.slice(0, 7),
        copyValue: hash,
        diff: '',
        truncated: false,
        loading: true
      };
      setTabs((prev) => [...prev, tab]);
      setActiveTabId(id);
      try {
        const result = await window.worlder.gitCommitDiff(hash);
        setTabs((prev) =>
          prev.map((item) =>
            item.id === id && item.kind === 'diff'
              ? { ...item, diff: result.text, truncated: result.truncated, loading: false }
              : item
          )
        );
      } catch (error) {
        setTabs((prev) => prev.filter((item) => item.id !== id));
        pushToast(messageOf(error), 'error');
      }
    },
    [pushToast, tabs]
  );

  const updateWorldTitle = useCallback(
    async (title: string) => {
      try {
        const info = await window.worlder.updateWorldTitle(title);
        worldRef.current = info;
        setWorld(info);
        setRecent((prev) =>
          prev.map((item) =>
            item.path === info.root ? { ...item, title: info.title } : item
          )
        );
        pushToast('世界标题已更新', 'success');
        return true;
      } catch (error) {
        pushToast(messageOf(error), 'error');
        return false;
      }
    },
    [pushToast]
  );

  const updateSectionTitle = useCallback(
    async (sectionId: string, title: string) => {
      try {
        const info = await window.worlder.updateSectionTitle(sectionId, title);
        worldRef.current = info;
        setWorld(info);
        pushToast('板块名称已更新', 'success');
        return true;
      } catch (error) {
        pushToast(messageOf(error), 'error');
        return false;
      }
    },
    [pushToast]
  );

  const updateCreatureLevels = useCallback(
    async (sectionId: string, levels: string[]) => {
      try {
        const info = await window.worlder.updateCreatureLevels(sectionId, levels);
        worldRef.current = info;
        setWorld(info);
        await loadCreatures(sectionId);
        pushToast('分类层级已更新', 'success');
        return true;
      } catch (error) {
        pushToast(messageOf(error), 'error');
        return false;
      }
    },
    [loadCreatures, pushToast]
  );

  const createWorld = useCallback(async () => {
    if (busy) {
      return;
    }
    if (!(await flushWorkspace())) {
      return;
    }
    setBusy(true);
    try {
      const info = await window.worlder.createWorld();
      if (info) {
        applyWorld(info, true);
        pushToast('世界已创建', 'success');
        if (info.sections[0]) {
          setActiveSectionId(info.sections[0].id);
        }
      }
    } catch (error) {
      pushToast(messageOf(error), 'error');
    } finally {
      setBusy(false);
    }
  }, [applyWorld, busy, flushWorkspace, pushToast]);

  const openWorld = useCallback(async () => {
    if (busy) {
      return;
    }
    if (!(await flushWorkspace())) {
      return;
    }
    setBusy(true);
    try {
      const info = await window.worlder.openWorld();
      if (info) {
        applyWorld(info, true);
        pushToast(`已打开 ${info.title}`, 'success');
      }
    } catch (error) {
      pushToast(messageOf(error), 'error');
    } finally {
      setBusy(false);
    }
  }, [applyWorld, busy, flushWorkspace, pushToast]);

  const openRecentWorld = useCallback(
    async (path: string) => {
      if (busy) {
        return;
      }
      if (!(await flushWorkspace())) {
        return;
      }
      setBusy(true);
      try {
        const info = await window.worlder.openWorldPath(path);
        applyWorld(info, true);
        pushToast(`已打开 ${info.title}`, 'success');
      } catch (error) {
        pushToast(messageOf(error), 'error');
      } finally {
        setBusy(false);
      }
    },
    [applyWorld, busy, flushWorkspace, pushToast]
  );

  const closeWorld = useCallback(async () => {
    if (!(await flushWorkspace())) {
      return;
    }
    try {
      await window.worlder.closeWorld();
    } catch (error) {
      pushToast(messageOf(error), 'error');
      return;
    }
    treeRequest.current += 1;
    entriesRequest.current += 1;
    setWorld(null);
    worldRef.current = null;
    setTabs([]);
    setActiveTabId(null);
    setActiveSectionId(null);
    setPanel('home');
    setRecentFiles([]);
    setSectionEntries([]);
    setEntriesError(null);
    setGitStatus(null);
    setGitLog([]);
    setGitBranches([]);
    setGitIdentity(null);
  }, [flushWorkspace, pushToast]);

  const updateEntryTitleInTabs = useCallback(
    (oldPath: string, newPath: string, newName: string) => {
      const activeBefore = activeTabId;
      let activeAfter = activeBefore;
      const nextTabs = tabs.map((tab) => {
        if (tab.kind !== 'file') {
          return tab;
        }
        const exact = tab.path === oldPath;
        const nested = tab.path.startsWith(`${oldPath}/`);
        if (!exact && !nested) {
          return tab;
        }
        const suffix = tab.path.slice(oldPath.length);
        const nextPath = `${newPath}${suffix}`;
        const nextId = `file:${nextPath}`;
        if (activeBefore === tab.id) {
          activeAfter = nextId;
        }
        return {
          ...tab,
          id: nextId,
          path: nextPath,
          title: fileTitle(worldRef.current, nextPath) || newName
        };
      });
      setTabs(nextTabs);
      setActiveTabId(activeAfter);
      setRecentFiles((prev) => {
        const next = prev.map((path) =>
          path === oldPath || path.startsWith(`${oldPath}/`)
            ? `${newPath}${path.slice(oldPath.length)}`
            : path
        );
        void window.worlder.setRecentFiles(next).catch(() => undefined);
        return next;
      });
    },
    [activeTabId, tabs]
  );

  const reloadOpenFiles = useCallback(async (paths: string[]) => {
    for (const tab of tabsRef.current) {
      if (tab.kind !== 'file' || !matchesPath(tab.path, paths)) {
        continue;
      }
      try {
        const result = await window.worlder.readFile(tab.path);
        setTabs((prev) =>
          prev.map((item) =>
            item.kind === 'file' && item.id === tab.id
              ? {
                  ...item,
                  content: result.content ?? item.content,
                  fileKind: result.kind,
                  size: result.size,
                  mtime: result.mtime,
                  mime: result.mime,
                  dirty: false
                }
              : item
          )
        );
      } catch {
        // File may have been removed by the operation.
      }
    }
  }, []);

  const createEntry = useCallback(
    async (parentPath: string, name: string, kind: 'file' | 'directory') => {
      try {
        const created = await window.worlder.createEntry({ parentPath, name, kind });
        setExpanded((prev) => new Set(prev).add(parentPath));
        const currentSection = activeSectionRef.current;
        if (currentSection) {
          await loadTree(currentSection);
        }
        await refreshCurrentEntries();
        await refreshWorldInfo();
        if (kind === 'file') {
          await openFile(created.path);
        } else {
          setSelectedPath(created.path);
        }
        pushToast(kind === 'file' ? '已新建文档' : '已新建文件夹', 'success');
      } catch (error) {
        pushToast(messageOf(error), 'error');
      }
    },
    [loadTree, openFile, pushToast, refreshCurrentEntries, refreshWorldInfo]
  );

  const renameEntry = useCallback(
    async (path: string, name: string): Promise<boolean> => {
      if (!(await flushWorkspace())) {
        return false;
      }
      try {
        const result = await window.worlder.renameEntry({ path, name });
        updateEntryTitleInTabs(path, result.path, name);
        setSelectedPath(result.path);
        setExpanded((prev) => {
          const next = new Set<string>();
          for (const item of prev) {
            if (item === path || item.startsWith(`${path}/`)) {
              next.add(`${result.path}${item.slice(path.length)}`);
            } else {
              next.add(item);
            }
          }
          return next;
        });
        const currentSection = activeSectionRef.current;
        if (currentSection) {
          await loadTree(currentSection);
        }
        await refreshCurrentEntries();
        await refreshWorldInfo();
        pushToast('已重命名', 'success');
        return true;
      } catch (error) {
        pushToast(messageOf(error), 'error');
        return false;
      }
    },
    [
      flushWorkspace,
      loadTree,
      pushToast,
      refreshCurrentEntries,
      refreshWorldInfo,
      updateEntryTitleInTabs
    ]
  );

  const moveEntry = useCallback(
    async (path: string, targetParentPath: string) => {
      if (!(await flushWorkspace())) {
        return;
      }
      try {
        const result = await window.worlder.moveEntry({ path, targetParentPath });
        updateEntryTitleInTabs(path, result.path, basenameWorldPath(result.path));
        setSelectedPath(result.path);
        setExpanded((prev) => {
          const next = new Set<string>();
          for (const item of prev) {
            if (item === path || item.startsWith(`${path}/`)) {
              next.add(`${result.path}${item.slice(path.length)}`);
            } else {
              next.add(item);
            }
          }
          next.add(targetParentPath);
          return next;
        });
        const currentSection = activeSectionRef.current;
        if (currentSection) {
          await loadTree(currentSection);
        }
        await refreshCurrentEntries();
        await refreshWorldInfo();
        pushToast('已移动', 'success');
      } catch (error) {
        pushToast(messageOf(error), 'error');
      }
    },
    [
      flushWorkspace,
      loadTree,
      pushToast,
      refreshCurrentEntries,
      refreshWorldInfo,
      updateEntryTitleInTabs
    ]
  );

  const deleteEntry = useCallback(
    async (path: string) => {
      if (!(await flushWorkspace())) {
        return;
      }
      try {
        await window.worlder.deleteEntry(path);
        const nextTabs = tabs.filter(
          (tab) =>
            !(
              tab.kind === 'file' &&
              (tab.path === path || tab.path.startsWith(`${path}/`))
            )
        );
        if (nextTabs.length !== tabs.length) {
          setTabs(nextTabs);
          if (activeTabId && !nextTabs.some((tab) => tab.id === activeTabId)) {
            setActiveTabId(nextTabs[nextTabs.length - 1]?.id ?? null);
          }
        }
        setRecentFiles((prev) => {
          const next = prev.filter(
            (item) => item !== path && !item.startsWith(`${path}/`)
          );
          void window.worlder.setRecentFiles(next).catch(() => undefined);
          return next;
        });
        setExpanded((prev) => {
          const next = new Set<string>();
          for (const item of prev) {
            if (item !== path && !item.startsWith(`${path}/`)) {
              next.add(item);
            }
          }
          return next;
        });
        setSelectedPath(null);
        const currentSection = activeSectionRef.current;
        if (currentSection) {
          await loadTree(currentSection);
        }
        await refreshCurrentEntries();
        await refreshWorldInfo();
        pushToast('已移到回收站', 'success');
      } catch (error) {
        pushToast(messageOf(error), 'error');
      }
    },
    [
      activeTabId,
      flushWorkspace,
      loadTree,
      pushToast,
      refreshCurrentEntries,
      refreshWorldInfo,
      tabs
    ]
  );

  const deletePaths = useCallback(
    async (paths: string[]) => {
      if (paths.length === 0 || !(await flushWorkspace())) {
        return;
      }
      const unique = [...new Set(paths)].sort(
        (left, right) => left.length - right.length
      );
      const roots = unique.filter(
        (path) =>
          !unique.some(
            (other) => other !== path && path.startsWith(`${other}/`)
          )
      );
      const removed = (value: string) =>
        roots.some((root) => value === root || value.startsWith(`${root}/`));
      try {
        for (const path of roots) {
          await window.worlder.deleteEntry(path);
        }
        const nextTabs = tabsRef.current.filter(
          (tab) => !(tab.kind === 'file' && removed(tab.path))
        );
        if (nextTabs.length !== tabsRef.current.length) {
          setTabs(nextTabs);
          if (activeTabId && !nextTabs.some((tab) => tab.id === activeTabId)) {
            setActiveTabId(nextTabs[nextTabs.length - 1]?.id ?? null);
          }
        }
        setRecentFiles((prev) => {
          const next = prev.filter((item) => !removed(item));
          void window.worlder.setRecentFiles(next).catch(() => undefined);
          return next;
        });
        setExpanded((prev) => {
          const next = new Set<string>();
          for (const item of prev) {
            if (!removed(item)) {
              next.add(item);
            }
          }
          return next;
        });
        setSelectedPath(null);
        const currentSection = activeSectionRef.current;
        if (currentSection) {
          await loadTree(currentSection);
        }
        await refreshCurrentEntries();
        await refreshWorldInfo();
        pushToast(`已删除 ${roots.length} 项`, 'success');
      } catch (error) {
        pushToast(messageOf(error), 'error');
      }
    },
    [
      activeTabId,
      flushWorkspace,
      loadTree,
      pushToast,
      refreshCurrentEntries,
      refreshWorldInfo
    ]
  );

  const askDeletePaths = useCallback(
    (paths: string[]) => {
      if (paths.length === 0) {
        return;
      }
      setDialog({
        kind: 'confirm',
        title: '删除所选项目',
        description: `将 ${paths.length} 个项目移到回收站?`,
        detail: '文件夹内的所有内容也会一起移入回收站.',
        confirmLabel: '移到回收站',
        danger: true,
        submit: async () => {
          await deletePaths(paths);
        }
      });
    },
    [deletePaths]
  );

  const askCreateEntry = useCallback(
    (parentPath: string, kind: 'file' | 'directory') => {
      setDialog({
        kind: 'prompt',
        title: kind === 'file' ? '新建文档' : '新建文件夹',
        description: `位置: ${parentPath}`,
        label: '名称',
        placeholder: kind === 'file' ? '未命名.md' : '新文件夹',
        confirmLabel: '创建',
        validate: (value) => validateEntryName(value),
        submit: async (value) => {
          await createEntry(parentPath, value, kind);
        }
      });
    },
    [createEntry]
  );

  const createSectionEntry = useCallback(
    async (input: Omit<CreateSectionEntryInput, 'sectionId'> & { sectionId: string }) => {
      const created = await window.worlder.createSectionEntry(input);
      await loadTree(input.sectionId);
      await loadEntries(input.sectionId);
      await refreshWorldInfo();
      setSelectedPath(created.path);
      await openFile(created.basePath);
      const section = worldRef.current?.sections.find((item) => item.id === input.sectionId);
      const noun =
        section?.preset === 'character'
          ? '角色'
          : section?.preset === 'city'
            ? '城市'
            : section?.preset === 'custom-timeline'
              ? '事件'
              : '条目';
      pushToast(`已新建${noun} ${input.name}`, 'success');
      return created;
    },
    [loadEntries, loadTree, openFile, pushToast, refreshWorldInfo]
  );

  const createSection = useCallback(
    async (input: CreateSectionInput) => {
      if (!(await flushWorkspace())) {
        throw new Error('保存失败, 已取消新建板块');
      }
      const info = await window.worlder.createSection(input);
      worldRef.current = info;
      setWorld(info);
      const created = info.sections.find((item) => item.path === input.path);
      if (!created) {
        throw new Error('板块创建成功, 但无法读取板块信息');
      }
      selectSection(created.id);
      pushToast(`已新建板块 ${created.title}`, 'success');
      return created;
    },
    [flushWorkspace, pushToast, selectSection]
  );

  const deleteSection = useCallback(
    async (sectionId: string) => {
      if (!(await flushWorkspace())) {
        throw new Error('保存失败, 已取消删除板块');
      }
      const section = worldRef.current?.sections.find((item) => item.id === sectionId);
      if (!section) {
        throw new Error('找不到这个板块');
      }
      const info = await window.worlder.deleteSection(sectionId);
      const removedPath = `${section.path}/`;
      const removedTabs = new Set(
        tabsRef.current
          .filter((tab) => tab.kind === 'file' && tab.path.startsWith(removedPath))
          .map((tab) => tab.id)
      );
      removeTabs(removedTabs);
      worldRef.current = info;
      setWorld(info);
      const fallback = info.sections.find((item) => item.implemented)?.id ?? info.sections[0]?.id ?? null;
      if (activeSectionRef.current === sectionId) {
        setActiveSectionId(fallback);
        if (fallback) {
          setPanel('section');
          setLastPanel('section');
        } else {
          setPanel('home');
        }
      }
      setRecentFiles((current) => {
        const next = current.filter((path) => !path.startsWith(removedPath));
        void window.worlder.setRecentFiles(next).catch(() => undefined);
        return next;
      });
      setTree([]);
      setSectionEntries([]);
      setSelectedPath(null);
      setExpanded(new Set());
      pushToast(`已删除板块 ${section.title}`, 'success');
    },
    [flushWorkspace, pushToast, removeTabs]
  );

  const askDeleteSection = useCallback(
    (section: SectionInfo) => {
      setDialog({
        kind: 'confirm',
        title: '删除自定义板块',
        description: `将删除“${section.title}”板块及其目录中的全部内容.`,
        detail: '板块目录会移到系统回收站, 可以从回收站恢复. 内置板块不能删除.',
        confirmLabel: '移到回收站',
        danger: true,
        submit: async () => {
          await deleteSection(section.id);
        }
      });
    },
    [deleteSection]
  );

  const updateSectionEntry = useCallback(
    async (input: UpdateSectionEntryInput) => {
      if (!(await flushWorkspace())) {
        throw new Error('保存失败, 已取消更新卡片');
      }
      await window.worlder.updateSectionEntry(input);
      const section = worldRef.current?.sections.find((item) => item.id === input.sectionId);
      const baseFile = section?.baseFile ?? '基础档案.md';
      await reloadOpenFiles([`${input.path}/${baseFile}`]);
      await loadEntries(input.sectionId);
      await refreshWorldInfo();
      pushToast('卡片信息已更新', 'success');
    },
    [flushWorkspace, loadEntries, pushToast, refreshWorldInfo, reloadOpenFiles]
  );

  const askCreateSectionEntry = useCallback(
    (section: SectionInfo) => {
      const noun = section.preset === 'character' ? '角色' : '城市';
      setDialog({
        kind: 'prompt',
        title: `新建${noun}`,
        description: `将创建 ${section.path}/名称/${section.baseFile ?? '基础档案.md'}`,
        label: `${noun}名`,
        placeholder: section.preset === 'character' ? '例如 浅紫' : '例如 星月湾',
        confirmLabel: '创建',
        validate: (value) => validateEntryName(value),
        submit: async (value) => {
          await createSectionEntry({ sectionId: section.id, name: value });
        }
      });
    },
    [createSectionEntry]
  );

  const createCreature = useCallback(
    async (input: CreateCreatureInput): Promise<CreateCreatureResult> => {
      const created = await window.worlder.createCreature(input);
      if (activeSectionRef.current === input.sectionId) {
        await loadCreatures(input.sectionId);
      }
      await refreshWorldInfo();
      setSelectedPath(created.path);
      await openFile(created.basePath);
      pushToast(`已新建物种 ${input.name}`, 'success');
      return created;
    },
    [loadCreatures, openFile, pushToast, refreshWorldInfo]
  );

  const createTaxon = useCallback(
    async (input: CreateTaxonInput): Promise<CreateTaxonResult> => {
      const created = await window.worlder.createTaxon(input);
      if (activeSectionRef.current === input.sectionId) {
        await loadCreatures(input.sectionId);
      }
      await refreshWorldInfo();
      setSelectedPath(created.path);
      await openFile(created.notePath);
      pushToast(`已新建分类 ${input.name}`, 'success');
      return created;
    },
    [loadCreatures, openFile, pushToast, refreshWorldInfo]
  );

  const createTaxonNote = useCallback(
    async (input: CreateTaxonNoteInput): Promise<CreateTaxonNoteResult> => {
      const note = await window.worlder.createTaxonNote(input);
      if (activeSectionRef.current === input.sectionId) {
        await loadCreatures(input.sectionId);
      }
      await refreshWorldInfo();
      setSelectedPath(note.path);
      await openFile(note.notePath);
      pushToast(note.created ? '已创建分类说明' : '已打开分类说明', 'success');
      return note;
    },
    [loadCreatures, openFile, pushToast, refreshWorldInfo]
  );

  const askCreateCreature = useCallback(
    async (section: SectionInfo, initialTaxonPath?: string[]) => {
      let snapshot = creatureSnapshot;
      if (
        activeSectionRef.current !== section.id ||
        !snapshot ||
        snapshot.sectionId !== section.id
      ) {
        try {
          snapshot = await window.worlder.listCreatureTree(section.id);
        } catch (error) {
          pushToast(messageOf(error), 'error');
          snapshot = null;
        }
      }
      setCreatureDialog({
        section,
        snapshot,
        initialTaxonPath,
        submit: async (input) => {
          await createCreature({
            sectionId: section.id,
            name: input.name,
            taxonPath: input.taxonPath,
            summary: input.summary
          });
        }
      });
    },
    [createCreature, creatureSnapshot, pushToast]
  );

  const askCreateTaxon = useCallback(
    (section: SectionInfo, parentPath: string) => {
      setDialog({
        kind: 'prompt',
        title: '新建分类',
        description: `位置: ${parentPath || section.path}`,
        label: '分类名',
        placeholder: '例如 猫科',
        confirmLabel: '创建',
        validate: (value) => validateEntryName(value),
        submit: async (value) => {
          await createTaxon({
            sectionId: section.id,
            parentPath: parentPath || null,
            name: value
          });
        }
      });
    },
    [createTaxon]
  );

  const closeCreatureDialog = useCallback(() => setCreatureDialog(null), []);

  const createHistoryEvent = useCallback(
    async (input: CreateHistoryEventInput): Promise<CreateHistoryEventResult> => {
      try {
        const created = await window.worlder.createHistoryEvent(input);
        await loadHistory(input.sectionId);
        await refreshWorldInfo();
        await openFile(created.path);
        pushToast(`已新建事件 ${input.title}`, 'success');
        return created;
      } catch (error) {
        pushToast(messageOf(error), 'error');
        throw error;
      }
    },
    [loadHistory, openFile, pushToast, refreshWorldInfo]
  );

  const openCalendar = useCallback((section: SectionInfo) => {
    const id = `calendar:${section.id}`;
    setPanel('section');
    setLastPanel('section');
    setActiveSectionId(section.id);
    setTabs((prev) => {
      if (prev.some((tab) => tab.id === id)) {
        return prev;
      }
      return [
        ...prev,
        {
          kind: 'calendar' as const,
          id,
          title: '日历',
          sectionId: section.id,
          calendarPath: `${section.path}/${section.calendar ?? 'date.json'}`
        }
      ];
    });
    setActiveTabId(id);
  }, []);

  const askRenameEntry = useCallback(
    (path: string, name: string) => {
      setDialog({
        kind: 'prompt',
        title: '重命名',
        description: dirnameWorldPath(path) || '/',
        label: '新名称',
        initialValue: name,
        confirmLabel: '重命名',
        validate: (value) => validateEntryName(value),
        submit: async (value) => {
          await renameEntry(path, value);
        }
      });
    },
    [renameEntry]
  );

  const askDeleteEntry = useCallback(
    (path: string, name: string, isDirectory: boolean) => {
      setDialog({
        kind: 'confirm',
        title: isDirectory ? '删除文件夹' : '删除文件',
        description: `将 ${name} 移到回收站?`,
        detail: '文件夹内的所有内容也会一起移入回收站。',
        confirmLabel: '移到回收站',
        danger: true,
        submit: async () => {
          await deleteEntry(path);
        }
      });
    },
    [deleteEntry]
  );

  const stagePaths = useCallback(
    async (paths: string[]) => {
      if (!(await flushWorkspace())) {
        return;
      }
      try {
        const status = await window.worlder.gitStage(paths);
        setGitStatus(status);
        setGitError(null);
      } catch (error) {
        pushToast(messageOf(error), 'error');
      }
    },
    [flushWorkspace, pushToast]
  );

  const unstagePaths = useCallback(
    async (paths: string[]) => {
      try {
        const status = await window.worlder.gitUnstage(paths);
        setGitStatus(status);
        setGitError(null);
      } catch (error) {
        pushToast(messageOf(error), 'error');
      }
    },
    [pushToast]
  );

  const discardPaths = useCallback(
    async (paths: string[]) => {
      if (!(await flushWorkspace())) {
        return;
      }
      try {
        const status = await window.worlder.gitDiscard(paths);
        setGitStatus(status);
        setGitError(null);
        await reloadOpenFiles(paths);
        const currentSection = activeSectionRef.current;
        if (currentSection) {
          await loadTree(currentSection);
        }
        pushToast('已丢弃更改', 'success');
      } catch (error) {
        pushToast(messageOf(error), 'error');
      }
    },
    [flushWorkspace, loadTree, pushToast, reloadOpenFiles]
  );

  const askDiscardPaths = useCallback(
    (paths: string[], label: string) => {
      setDialog({
        kind: 'confirm',
        title: '丢弃更改',
        description: label,
        detail: '未提交的内容会丢失。这个操作不能撤销。',
        confirmLabel: '丢弃更改',
        danger: true,
        submit: async () => {
          await discardPaths(paths);
        }
      });
    },
    [discardPaths]
  );

  const commitChanges = useCallback(
    async (message: string, amend: boolean): Promise<boolean> => {
      if (!(await flushWorkspace())) {
        return false;
      }
      try {
        const result = await window.worlder.gitCommit(message, amend);
        await refreshGit();
        pushToast(`已提交 ${result.hash.slice(0, 7)}`, 'success');
        return true;
      } catch (error) {
        pushToast(messageOf(error), 'error');
        return false;
      }
    },
    [flushWorkspace, pushToast, refreshGit]
  );

  const pushChanges = useCallback(async (): Promise<boolean> => {
    if (!(await flushWorkspace())) {
      return false;
    }
    try {
      const status = await window.worlder.gitPush();
      setGitStatus(status);
      await refreshGit();
      pushToast('已推送到远程', 'success');
      return true;
    } catch (error) {
      pushToast(messageOf(error), 'error');
      return false;
    }
  }, [flushWorkspace, pushToast, refreshGit]);

  const pullChanges = useCallback(async (): Promise<boolean> => {
    if (!(await flushWorkspace())) {
      return false;
    }
    try {
      const status = await window.worlder.gitPull();
      setGitStatus(status);
      await refreshGit();
      const openPaths = tabsRef.current
        .filter((tab) => tab.kind === 'file')
        .map((tab) => tab.path);
      await reloadOpenFiles(openPaths);
      const currentSection = activeSectionRef.current;
      if (currentSection) {
        await loadTree(currentSection);
      }
      await refreshCurrentEntries();
      await refreshWorldInfo();
      pushToast('已拉取远程更改', 'success');
      return true;
    } catch (error) {
      pushToast(messageOf(error), 'error');
      return false;
    }
  }, [
    flushWorkspace,
    loadTree,
    pushToast,
    refreshCurrentEntries,
    refreshGit,
    refreshWorldInfo,
    reloadOpenFiles
  ]);

  const createBranch = useCallback(
    async (name: string): Promise<boolean> => {
      try {
        const status = await window.worlder.gitCreateBranch(name);
        setGitStatus(status);
        await refreshGit();
        const currentSection = activeSectionRef.current;
        if (currentSection) {
          await loadTree(currentSection);
        }
        pushToast(`已创建分支 ${name}`, 'success');
        return true;
      } catch (error) {
        pushToast(messageOf(error), 'error');
        return false;
      }
    },
    [loadTree, pushToast, refreshGit]
  );

  const askCreateBranch = useCallback(() => {
    setDialog({
      kind: 'prompt',
      title: '新建分支',
      description: '基于当前 HEAD 创建并切换',
      label: '分支名',
      placeholder: 'feature/新分支',
      confirmLabel: '创建',
      validate: (value) => (value.trim() ? null : '分支名不能为空'),
      submit: async (value) => {
        await createBranch(value);
      }
    });
  }, [createBranch]);

  const refreshAfterWorktreeChange = useCallback(async () => {
    const nextTabs = tabsRef.current.filter((tab) => tab.kind !== 'file');
    setTabs(nextTabs);
    if (
      activeTabRef.current &&
      !nextTabs.some((tab) => tab.id === activeTabRef.current)
    ) {
      setActiveTabId(nextTabs[nextTabs.length - 1]?.id ?? null);
    }
    await refreshGit();
    const currentSection = activeSectionRef.current;
    if (currentSection) {
      await loadTree(currentSection);
    }
    await refreshCurrentEntries();
  }, [loadTree, refreshCurrentEntries, refreshGit]);

  const askCreateBranchAt = useCallback(
    (hash: string, subject: string) => {
      setDialog({
        kind: 'prompt',
        title: '从提交创建分支',
        description: `${subject || hash.slice(0, 7)} · ${hash.slice(0, 7)}`,
        label: '分支名',
        placeholder: 'feature/新分支',
        confirmLabel: '创建并切换',
        validate: (value) => (value.trim() ? null : '分支名不能为空'),
        submit: async (value) => {
          if (!(await flushWorkspace())) {
            throw new Error('保存失败, 操作已取消');
          }
          const status = await window.worlder.gitCreateBranchAt(value, hash);
          setGitStatus(status);
          await refreshAfterWorktreeChange();
          pushToast(`已创建分支 ${value}`, 'success');
        }
      });
    },
    [flushWorkspace, pushToast, refreshAfterWorktreeChange]
  );

  const askTagCommit = useCallback(
    (hash: string, subject: string) => {
      setDialog({
        kind: 'prompt',
        title: '打标签',
        description: `${subject || hash.slice(0, 7)} · ${hash.slice(0, 7)}`,
        label: '标签名',
        placeholder: 'v1.0',
        confirmLabel: '创建标签',
        validate: (value) => {
          const name = value.trim();
          if (!name) {
            return '标签名不能为空';
          }
          if (name.startsWith('-')) {
            return '标签名不能以短横线开头';
          }
          return null;
        },
        submit: async (value) => {
          const status = await window.worlder.gitTagCommit(hash, value);
          setGitStatus(status);
          await refreshGit();
          pushToast(`已创建标签 ${value.trim()}`, 'success');
        }
      });
    },
    [pushToast, refreshGit]
  );

  const askCheckoutCommit = useCallback(
    (hash: string, subject: string) => {
      setDialog({
        kind: 'confirm',
        title: '检出提交',
        description: `${subject || hash.slice(0, 7)} · ${hash.slice(0, 7)}`,
        detail: '会进入分离 HEAD 状态, 适合查看旧版本。需要继续创作时请切回分支。',
        confirmLabel: '检出',
        submit: async () => {
          if (!(await flushWorkspace())) {
            throw new Error('保存失败, 操作已取消');
          }
          const status = await window.worlder.gitCheckoutCommit(hash);
          setGitStatus(status);
          await refreshAfterWorktreeChange();
          pushToast('已检出提交', 'success');
        }
      });
    },
    [flushWorkspace, pushToast, refreshAfterWorktreeChange]
  );

  const askCherryPick = useCallback(
    (hash: string, subject: string) => {
      setDialog({
        kind: 'confirm',
        title: 'Cherry-pick',
        description: `把 ${subject || hash.slice(0, 7)} 应用到当前分支?`,
        detail: '可能会产生冲突, 冲突时需要手动解决。',
        confirmLabel: 'Cherry-pick',
        submit: async () => {
          if (!(await flushWorkspace())) {
            throw new Error('保存失败, 操作已取消');
          }
          const status = await window.worlder.gitCherryPick(hash);
          setGitStatus(status);
          await refreshAfterWorktreeChange();
          pushToast('Cherry-pick 完成', 'success');
        }
      });
    },
    [flushWorkspace, pushToast, refreshAfterWorktreeChange]
  );

  const askRevertCommit = useCallback(
    (hash: string, subject: string) => {
      setDialog({
        kind: 'confirm',
        title: 'Revert',
        description: `创建一个撤销 ${subject || hash.slice(0, 7)} 的新提交?`,
        detail: '不会改写历史, 会新增一个反向提交。',
        confirmLabel: 'Revert',
        submit: async () => {
          if (!(await flushWorkspace())) {
            throw new Error('保存失败, 操作已取消');
          }
          const status = await window.worlder.gitRevert(hash);
          setGitStatus(status);
          await refreshAfterWorktreeChange();
          pushToast('Revert 完成', 'success');
        }
      });
    },
    [flushWorkspace, pushToast, refreshAfterWorktreeChange]
  );

  const checkoutBranch = useCallback(
    async (name: string): Promise<boolean> => {
      if (!(await flushWorkspace())) {
        return false;
      }
      try {
        const status = await window.worlder.gitCheckoutBranch(name);
        setGitStatus(status);
        const nextTabs = tabs.filter((tab) => tab.kind !== 'file');
        setTabs(nextTabs);
        if (activeTabId && !nextTabs.some((tab) => tab.id === activeTabId)) {
          setActiveTabId(nextTabs[nextTabs.length - 1]?.id ?? null);
        }
        await refreshGit();
        const currentSection = activeSectionRef.current;
        if (currentSection) {
          await loadTree(currentSection);
        }
        await refreshCurrentEntries();
        pushToast(`已切换到 ${name}`, 'success');
        return true;
      } catch (error) {
        pushToast(messageOf(error), 'error');
        return false;
      }
    },
    [
      activeTabId,
      flushWorkspace,
      loadTree,
      pushToast,
      refreshCurrentEntries,
      refreshGit,
      tabs
    ]
  );

  const initializeGit = useCallback(async (): Promise<boolean> => {
    try {
      const status = await window.worlder.gitInit();
      setGitStatus(status);
      await refreshGit();
      pushToast('Git 仓库已初始化', 'success');
      return true;
    } catch (error) {
      pushToast(messageOf(error), 'error');
      return false;
    }
  }, [pushToast, refreshGit]);

  const setGitIdentityAction = useCallback(
    async (name: string, email: string): Promise<boolean> => {
      try {
        const identity = await window.worlder.gitSetIdentity(name, email);
        setGitIdentity(identity);
        pushToast('Git 身份已保存', 'success');
        return true;
      } catch (error) {
        pushToast(messageOf(error), 'error');
        return false;
      }
    },
    [pushToast]
  );

  const setGitExecutableAction = useCallback(
    async (executable: string): Promise<GitRuntimeInfo> => {
      const value = executable.trim();
      const info = await window.worlder.gitSetExecutable(value);
      setGitVersion(info.version);
      setGitExecutable(info.executable);
      setGitExecutablePreference(value);
      if (info.version) {
        pushToast(`Git 已切换为 ${info.executable}`, 'success');
        if (worldRef.current) {
          void refreshGitRef.current();
        }
      } else {
        pushToast('没有检测到 Git, 请检查路径', 'error');
      }
      return info;
    },
    [pushToast]
  );

  const openDiffForChange = useCallback(
    (path: string, staged: boolean) => {
      void openFileDiff(path, staged);
    },
    [openFileDiff]
  );

  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? null;
  const activeSection =
    world?.sections.find((section) => section.id === activeSectionId) ?? null;

  return {
    boot,
    bootError,
    world,
    recent,
    gitVersion,
    gitExecutable,
    gitExecutablePreference,
    versions,
    platform,
    welcomeError,
    busy,
    panel,
    activeSectionId,
    activeSection,
    tabs,
    activeTab,
    activeTabId,
    tree,
    treeLoading,
    treeError,
    sectionEntries,
    entriesLoading,
    entriesError,
    historySnapshot,
    historyLoading,
    historyError,
    creatureSnapshot,
    creatureLoading,
    creatureError,
    creatureDialog,
    mapSnapshot,
    mapLoading,
    mapError,
    activeMap,
    activeMapSlug,
    mapDetailLoading,
    mapDetailError,
    mapDialog,
    mapSaving,
    mapUpdatedAt,
    mapRevision,
    expanded,
    selectedPath,
    gitStatus,
    gitLog,
    gitBranches,
    gitIdentity,
    gitLoading,
    gitError,
    searchQuery,
    searchResponse,
    searchLoading,
    searchError,
    recentFiles,
    toasts,
    dialog,
    setDialog,
    closeDialog: () => setDialog(null),
    pushToast,
    removeToast,
    setPanel,
    setActiveSectionId,
    setSelectedPath,
    setExpanded,
    setSearchQuery,
    setTabs,
    setActiveTabId,
    goHome,
    toggleHome,
    selectSection,
    openSearch,
    openGit,
    openSettings,
    openHistory,
    openFile,
    openExternalFile,
    activateTab,
    loadTree,
    loadEntries,
    loadHistory,
    loadCreatures,
    loadMaps,
    loadMapDetail,
    reloadActiveMap,
    selectMap,
    saveMapLayer,
    updateMapMeta,
    updateMapOrganization,
    askCreateMap,
    askRenameMap,
    closeMapDialog,
    closeTab,
    closeOtherTabs,
    closeAllTabs,
    updateFileContent,
    saveFile,
    flushWorkspace,
    saveCalendarFile,
    setFileMode,
    setFileProperties,
    setFileYamlSource,
    createWorld,
    openWorld,
    openRecentWorld,
    closeWorld,
    updateWorldTitle,
    updateSectionTitle,
    updateCreatureLevels,
    createSection,
    deleteSection,
    askDeleteSection,
    createEntry,
    createSectionEntry,
    updateSectionEntry,
    createCreature,
    createTaxon,
    createTaxonNote,
    askCreateCreature,
    askCreateTaxon,
    closeCreatureDialog,
    createHistoryEvent,
    openCalendar,
    renameEntry,
    moveEntry,
    deleteEntry,
    deletePaths,
    askCreateEntry,
    askCreateSectionEntry,
    askRenameEntry,
    askDeleteEntry,
    askDeletePaths,
    stagePaths,
    unstagePaths,
    discardPaths,
    askDiscardPaths,
    commitChanges,
    pushChanges,
    pullChanges,
    createBranch,
    askCreateBranch,
    askCreateBranchAt,
    askTagCommit,
    askCheckoutCommit,
    askCherryPick,
    askRevertCommit,
    checkoutBranch,
    initializeGit,
    setGitIdentity: setGitIdentityAction,
    setGitExecutable: setGitExecutableAction,
    refreshGit,
    refreshWorldInfo,
    openFileDiff,
    openCommitDiff,
    openDiffForChange
  };
}

export type WorkspaceController = ReturnType<typeof useWorkspace>;

export type { FileContentKind };
