import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FilePlus2,
  FileText,
  FolderTree,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react';
import type {
  CreatureNode,
  CreatureSnapshot,
  CreatureSpeciesNode,
  CreatureTaxonNode,
  SectionInfo
} from '@shared/types';
import { assetUrl } from '@shared/api';
import {
  CREATURE_FACETS,
  creatureAncestorPaths,
  creatureFacetOptions,
  creatureSpeciesMatchesFacets,
  creatureSpeciesMatchesQuery,
  filterCreatureTree,
  type CreatureFacetFilters
} from '@shared/creatures';

interface Props {
  section: SectionInfo;
  snapshot: CreatureSnapshot | null;
  loading: boolean;
  error: string | null;
  activePath: string | null;
  selectedPath: string | null;
  onOpenFile: (path: string) => void;
  onSelectPath: (path: string) => void;
  onCreateCreature: (initialTaxonPath?: string[]) => void;
  onCreateTaxon: (parentPath: string) => void;
  onCreateTaxonNote: (node: CreatureTaxonNode) => void;
  onRefresh: () => void;
  onNodeMenu: (event: React.MouseEvent, node: CreatureNode) => void;
  onBlankMenu: (event: React.MouseEvent) => void;
}

function collectTaxonPaths(node: CreatureTaxonNode): string[] {
  const result: string[] = [];
  const visit = (current: CreatureTaxonNode): void => {
    for (const child of current.children) {
      if (child.kind === 'taxon') {
        result.push(child.path);
        visit(child);
      }
    }
  };
  visit(node);
  return result;
}

function SpeciesMark({ node }: { node: CreatureSpeciesNode }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [node.imagePath]);

  return (
    <span className="creature-species-mark">
      {node.imagePath && !failed ? (
        <img
          src={assetUrl(node.imagePath)}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="creature-species-letter">
          {node.name.trim().slice(0, 1) || '?'}
        </span>
      )}
    </span>
  );
}

export function CreatureExplorer({
  section,
  snapshot,
  loading,
  error,
  activePath,
  selectedPath,
  onOpenFile,
  onSelectPath,
  onCreateCreature,
  onCreateTaxon,
  onCreateTaxonNote,
  onRefresh,
  onNodeMenu,
  onBlankMenu
}: Props) {
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [facetFilters, setFacetFilters] = useState<CreatureFacetFilters>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [noticeOpen, setNoticeOpen] = useState(false);

  const species = snapshot?.species ?? [];
  const invalidCount = species.filter((item) => !item.baseExists).length;
  const warnings = useMemo(() => {
    if (!snapshot) {
      return [];
    }
    return [
      ...snapshot.warnings,
      ...snapshot.species.flatMap((item) => [
        ...item.warnings.map((warning) => `${item.name}: ${warning}`),
        ...(item.error ? [`${item.name}: ${item.error}`] : [])
      ])
    ];
  }, [snapshot]);

  const hasQuery = query.trim().length > 0;
  const activeFacetCount = Object.values(facetFilters).filter(
    (values) => (values?.length ?? 0) > 0
  ).length;
  const filtering = hasQuery || activeFacetCount > 0;

  const filteredTree = useMemo(() => {
    if (!snapshot) {
      return null;
    }
    if (!filtering) {
      return snapshot.tree;
    }
    return filterCreatureTree(
      snapshot.tree,
      (item) =>
        creatureSpeciesMatchesQuery(item, query) &&
        creatureSpeciesMatchesFacets(item, facetFilters)
    );
  }, [facetFilters, filtering, query, snapshot]);

  const visibleCount = useMemo(() => {
    if (!filteredTree) {
      return 0;
    }
    const count = (node: CreatureTaxonNode): number =>
      node.children.reduce(
        (total, child) =>
          total +
          (child.kind === 'species' ? 1 : count(child)),
        0
      );
    return count(filteredTree);
  }, [filteredTree]);

  const facetOptions = useMemo(() => creatureFacetOptions(species), [species]);

  useEffect(() => {
    if (!activePath) {
      return;
    }
    const ancestors = creatureAncestorPaths(activePath, section.path);
    if (ancestors.length <= 1) {
      return;
    }
    setExpanded((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const path of ancestors) {
        if (path !== section.path && !next.has(path)) {
          next.add(path);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activePath, section.path]);

  const toggle = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const expandAll = () => {
    if (!snapshot) {
      return;
    }
    setExpanded(new Set(collectTaxonPaths(snapshot.tree)));
  };

  const resetFilters = () => {
    setQuery('');
    setFacetFilters({});
  };

  const toggleFacet = (key: keyof CreatureFacetFilters, value: string) => {
    setFacetFilters((prev) => {
      const current = prev[key] ?? [];
      const next = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value];
      return { ...prev, [key]: next };
    });
  };

  const openSpecies = (node: CreatureSpeciesNode) => {
    onSelectPath(node.path);
    if (node.baseExists) {
      onOpenFile(node.basePath);
    }
  };

  const renderSpecies = (node: CreatureSpeciesNode) => {
    const active = activePath === node.basePath || Boolean(activePath?.startsWith(`${node.path}/`));
    const selected = selectedPath === node.path || active;
    const summary = !node.baseExists
      ? '基础档案缺失'
      : node.error
        ? '基础档案解析失败'
        : node.summary || node.habitat;
    return (
      <div
        className={`creature-row species${selected ? ' selected' : ''}${
          active ? ' active' : ''
        }${node.baseExists ? '' : ' invalid'}`}
        key={node.path}
        style={{ paddingLeft: 6 + Math.max(0, node.depth - 1) * 13 }}
      >
        <button
          type="button"
          className="creature-row-main"
          title={node.summary || node.path}
          onClick={() => openSpecies(node)}
          onContextMenu={(event) => onNodeMenu(event, node)}
        >
          <SpeciesMark node={node} />
          <span className="creature-row-text">
            <span className="creature-row-name">{node.name}</span>
            {summary && <span className="creature-row-summary">{summary}</span>}
          </span>
          {(node.warnings.length > 0 || node.error || !node.baseExists) && (
            <span className="creature-row-warning">
              <AlertTriangle size={11} />
            </span>
          )}
        </button>
      </div>
    );
  };

  const renderTaxon = (node: CreatureTaxonNode) => {
    const open = filtering || expanded.has(node.path);
    const selected = selectedPath === node.path;
    return (
      <div className="creature-branch" key={node.path}>
        <div
          className={`creature-row taxon${selected ? ' selected' : ''}`}
          style={{ paddingLeft: 4 + Math.max(0, node.depth - 1) * 13 }}
        >
          <button
            type="button"
            className="creature-row-main"
            title={node.summary || node.path}
            onClick={() => {
              onSelectPath(node.path);
              toggle(node.path);
            }}
            onContextMenu={(event) => onNodeMenu(event, node)}
          >
            <span className="creature-row-chevron">
              {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </span>
            <span className="creature-row-icon">
              <FolderTree size={13} />
            </span>
            <span className="creature-row-text">
              <span className="creature-row-name">{node.name}</span>
            </span>
            {node.speciesCount > 0 && (
              <span className="creature-row-count">{node.speciesCount}</span>
            )}
            {node.error && (
              <span className="creature-row-warning">
                <AlertTriangle size={11} />
              </span>
            )}
          </button>
          {node.noteExists && node.notePath ? (
            <button
              type="button"
              className="creature-row-action"
              title="打开分类说明"
              onClick={() => onOpenFile(node.notePath as string)}
            >
              <FileText size={12} />
            </button>
          ) : (
            <button
              type="button"
              className="creature-row-action"
              title="新建分类说明"
              onClick={() => onCreateTaxonNote(node)}
            >
              <FilePlus2 size={12} />
            </button>
          )}
        </div>
        {open && node.children.length > 0 && (
          <div className="creature-children">
            {node.children.map((child) =>
              child.kind === 'species' ? renderSpecies(child) : renderTaxon(child)
            )}
          </div>
        )}
      </div>
    );
  };

  const treeNodes = filteredTree?.children ?? [];
  const showEmpty = !loading && !error && species.length === 0;
  const showNoMatch = filtering && !loading && !error && visibleCount === 0;

  return (
    <div className="explorer creature-explorer">
      <div className="pane-header">
        <span className="pane-title" title={section.path}>
          {section.title}
        </span>
        <span
          className="pane-count"
          title={
            !snapshot
              ? `${section.entryCount} 个物种`
              : invalidCount > 0
                ? `${species.length} 个物种目录, 其中 ${invalidCount} 个待修复`
                : `${species.length} 个物种`
          }
        >
          {snapshot ? species.length : section.entryCount}
        </span>
        <span className="pane-actions">
          <button
            type="button"
            className="icon-button"
            title="新建物种"
            onClick={() => onCreateCreature()}
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            className="icon-button"
            title="新建顶级分类"
            onClick={() => onCreateTaxon('')}
          >
            <FolderTree size={15} />
          </button>
          <button
            type="button"
            className={`icon-button ${expanded.size > 0 ? 'active' : ''}`}
            title={
              filtering
                ? '筛选时自动展开'
                : expanded.size > 0
                  ? '收起分类树'
                  : '展开分类树'
            }
            disabled={filtering}
            onClick={() =>
              expanded.size > 0 ? setExpanded(new Set()) : expandAll()
            }
          >
            {expanded.size > 0 ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
          </button>
          <button
            type="button"
            className={`icon-button ${filterOpen ? 'active' : ''}`}
            title="筛选"
            onClick={() => setFilterOpen((value) => !value)}
          >
            <SlidersHorizontal size={15} />
            {activeFacetCount > 0 && (
              <span className="filter-badge">{activeFacetCount}</span>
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
          placeholder="搜索物种名称或别名"
          onChange={(event) => setQuery(event.target.value)}
        />
        {query.length > 0 && (
          <button
            type="button"
            className="card-search-clear"
            title="清除搜索"
            onClick={() => setQuery('')}
          >
            <X size={13} />
          </button>
        )}
      </div>

      {filterOpen && (
        <div className="filter-panel">
          <div className="filter-panel-head">
            <span>按属性筛选</span>
            {activeFacetCount > 0 && (
              <button type="button" className="text-button" onClick={resetFilters}>
                <RotateCcw size={11} />
                重置
              </button>
            )}
          </div>
          <div className="filter-panel-scroll">
            {CREATURE_FACETS.map((facet) => {
              const options = facetOptions[facet.key];
              if (options.length === 0) {
                return null;
              }
              return (
                <div className="filter-group" key={facet.key}>
                  <div className="filter-label">{facet.label}</div>
                  <div className="filter-chips">
                    {options.map((value) => {
                      const active = (facetFilters[facet.key] ?? []).includes(value);
                      return (
                        <button
                          type="button"
                          className={`filter-chip${active ? ' active' : ''}`}
                          aria-pressed={active}
                          key={value}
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
          </div>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="creature-notice">
          <button
            type="button"
            className="creature-notice-head"
            onClick={() => setNoticeOpen((value) => !value)}
          >
            <AlertTriangle size={12} />
            <span>{warnings.length} 条结构提示</span>
            {noticeOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
          {noticeOpen && (
            <ul className="creature-notice-list">
              {warnings.slice(0, 8).map((warning, index) => (
                <li key={`${warning}-${index}`}>{warning}</li>
              ))}
              {warnings.length > 8 && <li>还有 {warnings.length - 8} 条</li>}
            </ul>
          )}
        </div>
      )}

      <div
        className="creature-tree"
        onContextMenu={(event) => {
          if (event.target === event.currentTarget) {
            onBlankMenu(event);
          }
        }}
      >
        {loading && !snapshot && (
          <div className="explorer-empty">
            <span className="spinner" />
            <span>正在载入物种</span>
          </div>
        )}

        {error && !snapshot && (
          <div className="explorer-error">
            <span>{error}</span>
            <button type="button" className="button small" onClick={onRefresh}>
              重试
            </button>
          </div>
        )}

        {snapshot && treeNodes.length > 0 && (
          <div className="creature-tree-inner">
            {treeNodes.map((node) =>
              node.kind === 'species' ? renderSpecies(node) : renderTaxon(node)
            )}
          </div>
        )}

        {showNoMatch && (
          <div className="explorer-empty">
            <span>没有匹配的物种</span>
            <button type="button" className="button small" onClick={resetFilters}>
              清除搜索和筛选
            </button>
          </div>
        )}

        {showEmpty && treeNodes.length === 0 && !filtering && (
          <div className="explorer-empty">
            <span>还没有物种</span>
            <button
              type="button"
              className="button primary small"
              onClick={() => onCreateCreature()}
            >
              <Plus size={12} />
              新建物种
            </button>
            <button
              type="button"
              className="button small"
              onClick={() => onCreateTaxon('')}
            >
              <FolderTree size={12} />
              新建顶级分类
            </button>
          </div>
        )}

        {showEmpty && treeNodes.length > 0 && !filtering && (
          <div className="creature-tree-note">
            <Bug size={13} />
            <span>分类树已经就绪, 还没有物种. 用加号新建第一个物种.</span>
          </div>
        )}
      </div>
    </div>
  );
}