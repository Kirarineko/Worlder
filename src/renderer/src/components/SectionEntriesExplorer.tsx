import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronRight,
  Plus,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react';
import type { FileNode, SectionEntry, SectionInfo } from '@shared/types';
import { assetUrl } from '@shared/api';
import {
  CHARACTER_FACETS,
  CITY_FACETS,
  asString,
  filterSectionEntries,
  formatAge,
  formatBirthday,
  formatPopulation,
  formatStatus,
  formatTagline,
  getFacetValues,
  getSectionFacetValues,
  sortSectionEntries,
  type CardPreset,
  type EntryFilters,
  type NumericRange
} from '@shared/entries';
import { FileTree } from './FileTree';

interface RangeConfig {
  key: string;
  label: string;
  unit?: string;
  scale?: number;
}

interface PresetConfig {
  noun: string;
  facets: readonly { key: string; label: string }[];
  ranges: RangeConfig[];
}

const PRESET_CONFIG: Record<CardPreset, PresetConfig> = {
  character: {
    noun: '角色',
    facets: CHARACTER_FACETS,
    ranges: [{ key: 'age', label: '年龄', unit: '岁' }]
  },
  city: {
    noun: '城市',
    facets: CITY_FACETS,
    ranges: [
      { key: 'founded', label: '建城年', unit: '年' },
      { key: 'population', label: '人口', unit: '万', scale: 10_000 }
    ]
  },
  'custom-card': {
    noun: '条目',
    facets: [],
    ranges: []
  }
};

interface RangeInput {
  min: string;
  max: string;
}

interface Props {
  section: SectionInfo;
  preset: CardPreset;
  entries: SectionEntry[];
  entriesLoading: boolean;
  entriesError: string | null;
  tree: FileNode[];
  treeLoading: boolean;
  treeError: string | null;
  expanded: Set<string>;
  selectedPath: string | null;
  activePath: string | null;
  onCreateEntry: () => void;
  onRefresh: () => void;
  onOpenEntry: (entry: SectionEntry) => void;
  onSelectPath: (path: string) => void;
  onOpenFile: (path: string) => void;
  onToggleDirectory: (path: string) => void;
  onFileContextMenu: (
    event: React.MouseEvent,
    node: FileNode,
    selectedPaths?: string[]
  ) => void;
  onBlankContextMenu: (event: React.MouseEvent, parentPath: string) => void;
  onEntryContextMenu: (event: React.MouseEvent, entry: SectionEntry) => void;
  onEditEntry?: (entry: SectionEntry) => void;
  renamingPath?: string | null;
  onRenameSubmit?: (path: string, name: string) => Promise<boolean> | boolean;
  onRenameCancel?: () => void;
}

function emptyFacets(config: PresetConfig): Record<string, string[]> {
  return Object.fromEntries(config.facets.map((facet) => [facet.key, []]));
}

function emptyRanges(config: PresetConfig): Record<string, RangeInput> {
  return Object.fromEntries(
    config.ranges.map((range) => [range.key, { min: '', max: '' }])
  );
}

function parseRangeValue(value: string, scale: number): number | null {
  const text = value.trim().replace(/,/g, '');
  if (!text) {
    return null;
  }
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed * scale : null;
}

function findNode(nodes: FileNode[], path: string): FileNode | null {
  for (const node of nodes) {
    if (node.path === path) {
      return node;
    }
    if (node.children) {
      const found = findNode(node.children, path);
      if (found) {
        return found;
      }
    }
  }
  return null;
}

function EntryAvatar({ entry, preset }: { entry: SectionEntry; preset: CardPreset }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [entry.avatarPath]);

  if (preset === 'city') {
    return (
      <span className="entry-avatar city">
        <Building2 size={18} />
      </span>
    );
  }

  return (
    <span className="entry-avatar">
      <span className="entry-avatar-letter">{entry.name.trim().slice(0, 1) || '?'}</span>
      {entry.avatarPath && !failed && (
        <img
          src={assetUrl(entry.avatarPath)}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}

export function SectionEntriesExplorer({
  section,
  preset,
  entries,
  entriesLoading,
  entriesError,
  tree,
  treeLoading,
  treeError,
  expanded,
  selectedPath,
  activePath,
  onCreateEntry,
  onRefresh,
  onOpenEntry,
  onSelectPath,
  onOpenFile,
  onToggleDirectory,
  onFileContextMenu,
  onBlankContextMenu,
  onEntryContextMenu,
  onEditEntry,
  renamingPath,
  onRenameSubmit,
  onRenameCancel
}: Props) {
  const config =
    preset === 'custom-card'
      ? {
          ...PRESET_CONFIG[preset],
          noun: section.title,
          facets: (section.facetGroups ?? []).map(({ id, label }) => ({ key: id, label }))
        }
      : PRESET_CONFIG[preset];
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [facets, setFacets] = useState<Record<string, string[]>>(() => emptyFacets(config));
  const [rangeInputs, setRangeInputs] = useState<Record<string, RangeInput>>(() =>
    emptyRanges(config)
  );
  const [expandedEntry, setExpandedEntry] = useState<string | null>(null);
  const expandedForActive = useRef<string | null>(null);

  const ranges = useMemo(() => {
    const result: Record<string, NumericRange> = {};
    for (const range of config.ranges) {
      const input = rangeInputs[range.key] ?? { min: '', max: '' };
      const scale = range.scale ?? 1;
      result[range.key] = {
        min: parseRangeValue(input.min, scale),
        max: parseRangeValue(input.max, scale)
      };
    }
    return result;
  }, [config.ranges, rangeInputs]);

  const filters = useMemo<EntryFilters>(() => ({ facets, ranges }), [facets, ranges]);

  const filteredEntries = useMemo(
    () => filterSectionEntries(sortSectionEntries(entries), preset, query, filters),
    [entries, preset, query, filters]
  );

  const facetOptions = useMemo(() => {
    const result: Record<string, string[]> = {};
    const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
    for (const facet of config.facets) {
      const values = new Set<string>();
      for (const entry of entries) {
        for (const value of getSectionFacetValues(entry, facet.key, preset)) {
          values.add(value);
        }
      }
      result[facet.key] = [...values].sort((a, b) => collator.compare(a, b));
    }
    return result;
  }, [config.facets, entries, preset]);

  const activeFilterCount =
    config.facets.filter((facet) => (facets[facet.key]?.length ?? 0) > 0).length +
    config.ranges.filter((range) => {
      const value = ranges[range.key];
      return Boolean(value && (value.min !== null || value.max !== null));
    }).length;

  useEffect(() => {
    setExpandedEntry(null);
  }, [query, facets, rangeInputs]);

  useEffect(() => {
    if (!activePath || expandedForActive.current === activePath) {
      return;
    }
    const entry = entries.find(
      (item) => activePath === item.basePath || activePath.startsWith(`${item.path}/`)
    );
    if (entry) {
      expandedForActive.current = activePath;
      setExpandedEntry(entry.path);
    }
  }, [activePath, entries]);

  const toggleFacet = (key: string, value: string) => {
    setFacets((prev) => {
      const current = prev[key] ?? [];
      const next = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value];
      return { ...prev, [key]: next };
    });
  };

  const updateRange = (key: string, side: 'min' | 'max', value: string) => {
    setRangeInputs((prev) => ({
      ...prev,
      [key]: { ...(prev[key] ?? { min: '', max: '' }), [side]: value }
    }));
  };

  const resetFilters = () => {
    setFacets(emptyFacets(config));
    setRangeInputs(emptyRanges(config));
  };

  const createEntry = () => {
    setQuery('');
    resetFilters();
    onCreateEntry();
  };

  const children = useMemo(() => {
    if (!expandedEntry) {
      return [];
    }
    return findNode(tree, expandedEntry)?.children ?? [];
  }, [tree, expandedEntry]);

  const openEntry = (entry: SectionEntry) => {
    setExpandedEntry(entry.path);
    if (entry.baseExists) {
      onOpenEntry(entry);
    } else {
      onSelectPath(entry.path);
    }
  };

  const showEmpty =
    !entriesLoading && !entriesError && entries.length === 0;
  const showNoMatch =
    !entriesLoading && !entriesError && entries.length > 0 && filteredEntries.length === 0;
  const hasQuery = query.trim().length > 0;

  return (
    <div className="explorer card-explorer">
      <div className="pane-header">
        <span className="pane-title" title={section.path}>
          {section.title}
        </span>
        <span className="pane-count">{entries.length}</span>
        <span className="pane-actions">
          <button
            type="button"
            className="icon-button"
            title={`新建${config.noun}`}
            onClick={createEntry}
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            className={`icon-button ${filterOpen ? 'active' : ''}`}
            title="筛选"
            onClick={() => setFilterOpen((value) => !value)}
          >
            <SlidersHorizontal size={15} />
            {activeFilterCount > 0 && (
              <span className="filter-badge">{activeFilterCount}</span>
            )}
          </button>
          <button type="button" className="icon-button" title="刷新" onClick={onRefresh}>
            <RefreshCw size={14} />
          </button>
        </span>
      </div>

      <div className="card-search">
        <Search size={13} />
        <input
          className="card-search-input"
          value={query}
          placeholder={`搜索${config.noun}名称或别名`}
          onChange={(event) => setQuery(event.target.value)}
        />
        {query.length > 0 && (
          <button type="button" className="card-search-clear" title="清除搜索" onClick={() => setQuery('')}>
            <X size={13} />
          </button>
        )}
      </div>

      {filterOpen && (
        <div className="filter-panel">
          <div className="filter-panel-head">
            <span>筛选</span>
            {activeFilterCount > 0 && (
              <button type="button" className="text-button" onClick={resetFilters}>
                <RotateCcw size={11} />
                重置
              </button>
            )}
          </div>
          <div className="filter-panel-scroll">
            {config.facets.map((facet) => {
              const options = facetOptions[facet.key] ?? [];
              if (options.length === 0) {
                return null;
              }
              return (
                <div className="filter-group" key={facet.key}>
                  <div className="filter-label">{facet.label}</div>
                  <div className="filter-chips">
                    {options.map((value) => {
                      const active = (facets[facet.key] ?? []).includes(value);
                      return (
                        <button
                          key={value}
                          type="button"
                          className={`filter-chip ${active ? 'active' : ''}`}
                          aria-pressed={active}
                          onClick={() => toggleFacet(facet.key, value)}
                        >
                          {value}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {config.ranges.map((range) => {
              const input = rangeInputs[range.key] ?? { min: '', max: '' };
              return (
                <div className="filter-group" key={range.key}>
                  <div className="filter-label">{range.label}</div>
                  <div className="filter-range">
                    <input
                      className="input filter-range-input"
                      inputMode="decimal"
                      value={input.min}
                      placeholder="最小"
                      aria-label={`${range.label}最小值`}
                      onChange={(event) => updateRange(range.key, 'min', event.target.value)}
                    />
                    <span className="range-separator">至</span>
                    <input
                      className="input filter-range-input"
                      inputMode="decimal"
                      value={input.max}
                      placeholder="最大"
                      aria-label={`${range.label}最大值`}
                      onChange={(event) => updateRange(range.key, 'max', event.target.value)}
                    />
                    {range.unit && <span className="range-unit">{range.unit}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="card-scroll">
        {entriesLoading && entries.length === 0 && (
          <div className="explorer-empty">
            <span className="spinner" />
            <span>正在载入{config.noun}</span>
          </div>
        )}

        {entriesError && entries.length === 0 && (
          <div className="explorer-error">
            <span>{entriesError}</span>
            <button type="button" className="button small" onClick={onRefresh}>
              重试
            </button>
          </div>
        )}

        {showEmpty && (
          <div className="explorer-empty">
            <span>还没有{config.noun}</span>
            <button type="button" className="button primary small" onClick={createEntry}>
              <Plus size={12} />
              新建{config.noun}
            </button>
          </div>
        )}

        {showNoMatch && (
          <div className="explorer-empty">
            <span>没有匹配的条目</span>
            {(activeFilterCount > 0 || hasQuery) && (
              <button
                type="button"
                className="button small"
                onClick={() => {
                  setQuery('');
                  resetFilters();
                }}
              >
                清除搜索和筛选
              </button>
            )}
          </div>
        )}

        {filteredEntries.length > 0 && (
          <div className="entry-list">
            {filteredEntries.map((entry) => {
              const isExpanded = expandedEntry === entry.path;
              const isSelected =
                selectedPath === entry.path ||
                activePath === entry.basePath ||
                Boolean(activePath?.startsWith(`${entry.path}/`));
              const tagline = formatTagline(entry.data);
              const status = formatStatus(entry.data);
              const population = formatPopulation(entry.data?.population);
              const age = formatAge(entry.data);
              const birthday = formatBirthday(entry.data);
              const gender = asString(entry.data?.gender);
              const customTags =
                preset === 'custom-card'
                  ? config.facets.flatMap((facet) =>
                      getFacetValues(
                        entry.data?.tags && typeof entry.data.tags === 'object'
                          ? entry.data.tags as Record<string, unknown>
                          : null,
                        facet.key
                      ).map((value) => ({ label: facet.label, value }))
                    )
                  : [];
              const description = asString(entry.data?.description);
              return (
                <article
                  key={entry.path}
                  className={`entry-card ${isExpanded ? 'expanded' : ''} ${
                    isSelected ? 'selected' : ''
                  }`}
                >
                  <div className="entry-card-head">
                    <button
                      type="button"
                      className="entry-card-main"
                      title={entry.path}
                      onClick={() => openEntry(entry)}
                      onContextMenu={(event) => onEntryContextMenu(event, entry)}
                    >
                      <EntryAvatar entry={entry} preset={preset} />
                      <span className="entry-card-body">
                        <span className="entry-card-title">
                          <span className="entry-card-name">{entry.name}</span>
                          {preset === 'character' && gender && (
                            <span className="entry-gender">{gender}</span>
                          )}
                        </span>
                        {preset === 'custom-card' ? (
                          <>
                            <span className={`entry-card-tagline ${description ? '' : 'muted'}`}>
                              {description || '还没有填写简介'}
                            </span>
                            <span className="entry-card-custom-tags">
                              {customTags.length > 0 ? customTags.map((item, index) => (
                                <span className="entry-card-custom-tag" title={item.label} key={`${item.label}:${item.value}:${index}`}>
                                  {item.value}
                                </span>
                              )) : <span className="muted">还没有标签</span>}
                            </span>
                          </>
                        ) : preset === 'character' ? (
                          <>
                            <span className="entry-card-meta">
                              {age || birthday ? (
                                <>
                                  {age && <span>{age}</span>}
                                  {age && birthday && <span className="entry-dot">·</span>}
                                  {birthday && <span>{birthday}</span>}
                                </>
                              ) : (
                                <span className="muted">年龄和生日未填写</span>
                              )}
                            </span>
                            <span className={`entry-card-tagline ${tagline ? '' : 'muted'}`}>
                              {tagline || '还没有一句话简介'}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className={`entry-card-tagline ${tagline ? '' : 'muted'}`}>
                              {tagline || '还没有一句话简介'}
                            </span>
                            <span className="entry-card-meta">
                              {status && <span className="entry-status">{status}</span>}
                              {population && <span>{population}</span>}
                              {!status && !population && (
                                <span className="muted">地位和人口未填写</span>
                              )}
                            </span>
                          </>
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="entry-expand"
                      title={isExpanded ? '收起资料树' : '展开资料树'}
                      onClick={() => setExpandedEntry(isExpanded ? null : entry.path)}
                    >
                      {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </button>
                    {preset === 'custom-card' && onEditEntry && (
                      <button
                        type="button"
                        className="entry-expand entry-edit"
                        title="编辑卡片信息"
                        aria-label={`编辑${entry.name}`}
                        onClick={() => onEditEntry(entry)}
                      >
                        <Pencil size={13} />
                      </button>
                    )}
                  </div>

                  {entry.error && (
                    <div className="entry-card-error">
                      <AlertTriangle size={12} />
                      <span>{entry.error}</span>
                    </div>
                  )}

                  {isExpanded && (
                    <div className="entry-card-tree">
                      {treeError ? (
                        <div className="entry-tree-note error">{treeError}</div>
                      ) : treeLoading && children.length === 0 ? (
                        <div className="entry-tree-note">
                          <span className="spinner" />
                          <span>正在载入文件</span>
                        </div>
                      ) : children.length > 0 ? (
                        <FileTree
                          nodes={children}
                          expanded={expanded}
                          selectedPath={selectedPath}
                          activePath={activePath}
                          onToggleDirectory={onToggleDirectory}
                          onSelectPath={onSelectPath}
                          onOpenFile={onOpenFile}
                          onContextMenu={onFileContextMenu}
                          onBlankContextMenu={(event) => onBlankContextMenu(event, entry.path)}
                          renamingPath={renamingPath}
                          onRenameSubmit={onRenameSubmit}
                          onRenameCancel={onRenameCancel}
                        />
                      ) : (
                        <div className="entry-tree-note">这个条目文件夹还是空的</div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
