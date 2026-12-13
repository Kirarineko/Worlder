import { useMemo, useState } from 'react';
import { CalendarDays, Pencil, Plus, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react';
import type { SectionEntry, SectionInfo } from '@shared/types';
import { asString, getFacetValues, sortSectionEntries } from '@shared/entries';

interface Props {
  section: SectionInfo;
  entries: SectionEntry[];
  loading: boolean;
  error: string | null;
  onCreate: () => void;
  onRefresh: () => void;
  onOpenEntry: (entry: SectionEntry) => void;
  onEditEntry: (entry: SectionEntry) => void;
}

export function CustomTimelineExplorer({
  section,
  entries,
  loading,
  error,
  onCreate,
  onRefresh,
  onOpenEntry,
  onEditEntry
}: Props) {
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState<Record<string, string[]>>({});
  const groups = section.facetGroups ?? [];

  const options = useMemo(() => {
    const result: Record<string, string[]> = {};
    for (const group of groups) {
      const values = new Set<string>();
      for (const entry of entries) {
        for (const value of getFacetValues(
          entry.data?.tags && typeof entry.data.tags === 'object'
            ? entry.data.tags as Record<string, unknown>
            : null,
          group.id
        )) {
          values.add(value);
        }
      }
      result[group.id] = [...values].sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }));
    }
    return result;
  }, [entries, groups]);

  const visible = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return sortSectionEntries(entries.filter((entry) => {
      const date = asString(entry.data?.date) ?? '';
      const description = asString(entry.data?.description) ?? '';
      if (
        normalized &&
        ![entry.name, date, description].some((value) => value.toLowerCase().includes(normalized))
      ) {
        return false;
      }
      return groups.every((group) => {
        const selected = filters[group.id] ?? [];
        if (selected.length === 0) {
          return true;
        }
        const values = getFacetValues(
          entry.data?.tags && typeof entry.data.tags === 'object'
            ? entry.data.tags as Record<string, unknown>
            : null,
          group.id
        );
        return values.some((value) => selected.includes(value));
      });
    })).sort((left, right) => {
      const leftDate = asString(left.data?.date) ?? '';
      const rightDate = asString(right.data?.date) ?? '';
      if (!leftDate && rightDate) {
        return 1;
      }
      if (leftDate && !rightDate) {
        return -1;
      }
      return leftDate.localeCompare(rightDate, 'zh-CN', { numeric: true }) || left.name.localeCompare(right.name, 'zh-CN');
    });
  }, [entries, filters, groups, query]);

  const activeFilterCount = groups.filter((group) => (filters[group.id]?.length ?? 0) > 0).length;
  const toggleValue = (groupId: string, value: string) => {
    setFilters((current) => {
      const selected = current[groupId] ?? [];
      return {
        ...current,
        [groupId]: selected.includes(value)
          ? selected.filter((item) => item !== value)
          : [...selected, value]
      };
    });
  };

  return (
    <div className="explorer custom-timeline-explorer">
      <div className="pane-header">
        <span className="pane-title" title={section.path}>{section.title}</span>
        <span className="pane-count">{entries.length}</span>
        <span className="pane-actions">
          <button type="button" className="icon-button" title="新建事件" onClick={onCreate}><Plus size={16} /></button>
          {groups.length > 0 && (
            <button type="button" className={`icon-button ${filterOpen ? 'active' : ''}`} title="筛选" onClick={() => setFilterOpen((open) => !open)}>
              <SlidersHorizontal size={15} />
              {activeFilterCount > 0 && <span className="filter-badge">{activeFilterCount}</span>}
            </button>
          )}
          <button type="button" className="icon-button" title="刷新" onClick={onRefresh}><RefreshCw size={14} /></button>
        </span>
      </div>
      <div className="card-search">
        <Search size={13} />
        <input className="card-search-input" value={query} placeholder="搜索标题, 日期或简介" onChange={(event) => setQuery(event.target.value)} />
        {query && <button type="button" className="card-search-clear" title="清除搜索" onClick={() => setQuery('')}><X size={13} /></button>}
      </div>
      {filterOpen && (
        <div className="filter-panel custom-timeline-filters">
          <div className="filter-panel-head">
            <span>筛选</span>
            {activeFilterCount > 0 && <button type="button" className="text-button" onClick={() => setFilters({})}>重置</button>}
          </div>
          <div className="filter-panel-scroll">
            {groups.map((group) => {
              const values = options[group.id] ?? [];
              if (!values.length) {
                return null;
              }
              return (
                <div className="filter-group" key={group.id}>
                  <div className="filter-label">{group.label}</div>
                  <div className="filter-chips">
                    {values.map((value) => (
                      <button key={value} type="button" className={`filter-chip ${(filters[group.id] ?? []).includes(value) ? 'active' : ''}`} aria-pressed={(filters[group.id] ?? []).includes(value)} onClick={() => toggleValue(group.id, value)}>{value}</button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {error ? (
        <div className="explorer-state error">{error}</div>
      ) : loading && entries.length === 0 ? (
        <div className="explorer-state"><span className="spinner" /><span>正在载入时间线</span></div>
      ) : visible.length === 0 ? (
        <div className="explorer-state">
          <CalendarDays size={20} />
          <span>{entries.length ? '没有符合条件的事件' : '还没有事件'}</span>
          {!entries.length && <button type="button" className="text-button" onClick={onCreate}>新建事件</button>}
        </div>
      ) : (
        <div className="custom-timeline-list">
          {visible.map((entry) => {
            const date = asString(entry.data?.date);
            const description = asString(entry.data?.description);
            const tags = groups.flatMap((group) =>
              getFacetValues(
                entry.data?.tags && typeof entry.data.tags === 'object'
                  ? entry.data.tags as Record<string, unknown>
                  : null,
                group.id
              ).map((value) => ({ label: group.label, value }))
            );
            return (
              <article className="custom-timeline-row" key={entry.path}>
                <span className="custom-timeline-axis" />
                <span className="custom-timeline-dot" />
                <button type="button" className="custom-timeline-main" title={entry.path} onClick={() => onOpenEntry(entry)}>
                  <span className="custom-timeline-date">{date || '日期未填写'}</span>
                  <span className="custom-timeline-title">{entry.name}</span>
                  {description && <span className="custom-timeline-description">{description}</span>}
                  {tags.length > 0 && (
                    <span className="entry-card-custom-tags">
                      {tags.map((tag, index) => <span className="entry-card-custom-tag" title={tag.label} key={`${tag.label}:${tag.value}:${index}`}>{tag.value}</span>)}
                    </span>
                  )}
                </button>
                <button type="button" className="icon-button custom-timeline-edit" title="编辑事件" onClick={() => onEditEntry(entry)}><Pencil size={13} /></button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
