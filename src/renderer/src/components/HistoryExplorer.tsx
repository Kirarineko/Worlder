import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChevronsDownUp,
  ChevronsUpDown,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import type {
  CreateHistoryEventInput,
  HistoryEra,
  HistoryEvent,
  HistorySnapshot,
  SectionInfo
} from '@shared/types';
import {
  HISTORY_ERAS,
  approximateYear,
  eraLabel,
  eventDurationYears,
  filterHistoryEvents,
  formatDuration,
  formatHistoryRange,
  formatHistoryYear,
  formatHistoryYearShort,
  historyFacetOptions,
  sortHistoryEvents,
  type HistoryFilterState
} from '@shared/history';

const MIN_SCALE = 0.005;
const MAX_SCALE = 160;
const DEFAULT_SCALE = 12;
const TOP_PAD = 64;
const BOTTOM_PAD = 96;
const EVENT_GAP = 26;
const AXIS_LEFT = 32;
const CARD_LEFT = 40;
const NICE_STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000];

interface FilterForm {
  types: string[];
  countries: string[];
  location: string;
  startMin: string;
  startMax: string;
  durationMin: string;
  durationMax: string;
}

interface CreateForm {
  title: string;
  era: HistoryEra;
  year: string;
  month: string;
  day: string;
  large: boolean;
}

interface Props {
  section: SectionInfo;
  snapshot: HistorySnapshot | null;
  loading: boolean;
  error: string | null;
  activePath: string | null;
  selectedPath: string | null;
  onSelectPath: (path: string) => void;
  onOpenEvent: (event: HistoryEvent) => void;
  onCreateEvent: (input: CreateHistoryEventInput) => Promise<unknown>;
  onRefresh: () => void;
  onOpenCalendar: () => void;
  onEventMenu: (event: React.MouseEvent, item: HistoryEvent) => void;
}

interface TimelineItem {
  key: string;
  year: number;
  events: HistoryEvent[];
  cluster: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseOptionalNumber(value: string): number | null {
  const text = value.trim();
  if (!text) {
    return null;
  }
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function emptyFilterForm(): FilterForm {
  return {
    types: [],
    countries: [],
    location: '',
    startMin: '',
    startMax: '',
    durationMin: '',
    durationMax: ''
  };
}

function scaleFromSlider(value: number): number {
  return MIN_SCALE * Math.pow(MAX_SCALE / MIN_SCALE, value / 100);
}

function sliderFromScale(scale: number): number {
  return (
    (Math.log(scale / MIN_SCALE) / Math.log(MAX_SCALE / MIN_SCALE)) * 100
  );
}

function tickStepForScale(scale: number): number {
  return NICE_STEPS.find((step) => step * scale >= 46) ?? 10000;
}

function eventSortValue(event: HistoryEvent): number {
  return event.start ? approximateYear(event.start) : Number.POSITIVE_INFINITY;
}

function itemKeyFor(events: HistoryEvent[], cluster: boolean, year: number): string {
  const first = events[0]?.path ?? String(year);
  return `${cluster ? 'cluster' : 'event'}:${first}`;
}

function clusterRangeLabel(item: TimelineItem): string {
  const years = item.events
    .map((event) => event.start?.year)
    .filter((year): year is number => year !== undefined);
  const highYear = years.at(0) ?? item.year;
  const lowYear = years.at(-1) ?? item.year;
  return highYear === lowYear
    ? formatHistoryYear(highYear)
    : `${formatHistoryYear(highYear)} 至 ${formatHistoryYear(lowYear)}`;
}

interface HistoryEventRowProps {
  event: HistoryEvent;
  depth: number;
  activePath: string | null;
  selectedPath: string | null;
  childrenByParent: Map<string, HistoryEvent[]>;
  onOpen: (event: HistoryEvent) => void;
  onSelect: (path: string) => void;
  onMenu: (event: React.MouseEvent, item: HistoryEvent) => void;
  onCreateChild: (event: HistoryEvent) => void;
}

function HistoryEventRow({
  event,
  depth,
  activePath,
  selectedPath,
  childrenByParent,
  onOpen,
  onSelect,
  onMenu,
  onCreateChild
}: HistoryEventRowProps) {
  const children = depth < 3 ? childrenByParent.get(event.path) ?? [] : [];
  const folded = event.large || children.length > 0 || event.childCount > 0;
  return (
    <div className="history-row-group">
      <div className="history-row-line">
        <button
          type="button"
          className={`history-card-row${activePath === event.path ? ' active' : ''}${
            selectedPath === event.path ? ' selected' : ''
          }`}
          onClick={(mouseEvent) => {
            mouseEvent.stopPropagation();
            onSelect(event.path);
          }}
          onDoubleClick={(mouseEvent) => {
            mouseEvent.stopPropagation();
            onOpen(event);
          }}
          onContextMenu={(mouseEvent) => {
            mouseEvent.stopPropagation();
            onMenu(mouseEvent, event);
          }}
          title={event.path}
        >
          <span className="history-card-row-main">
            <span className="history-card-row-title">{event.title}</span>
            <span className="history-card-row-meta">
              {event.start ? formatHistoryRange(event) : '时间未知'}
            </span>
          </span>
          {folded && <Layers size={11} className="history-card-row-icon" />}
        </button>
        {folded && (
          <button
            type="button"
            className="history-card-row-add"
            title="新建子事件"
            onClick={(mouseEvent) => {
              mouseEvent.stopPropagation();
              onCreateChild(event);
            }}
          >
            <Plus size={11} />
          </button>
        )}
      </div>
      {children.length > 0 && (
        <div className="history-card-children">
          {children.map((child) => (
            <HistoryEventRow
              key={child.path}
              event={child}
              depth={depth + 1}
              activePath={activePath}
              selectedPath={selectedPath}
              childrenByParent={childrenByParent}
              onOpen={onOpen}
              onSelect={onSelect}
              onMenu={onMenu}
              onCreateChild={onCreateChild}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface TimelineEntryProps {
  item: TimelineItem;
  top: number;
  pinned: boolean;
  hovered: boolean;
  activePath: string | null;
  selectedPath: string | null;
  childrenByParent: Map<string, HistoryEvent[]>;
  onHover: (key: string | null) => void;
  onTogglePin: (key: string) => void;
  onOpen: (event: HistoryEvent) => void;
  onSelect: (path: string) => void;
  onMenu: (event: React.MouseEvent, item: HistoryEvent) => void;
  onCreateChild: (event: HistoryEvent) => void;
}

function TimelineEntry({
  item,
  top,
  pinned,
  hovered,
  activePath,
  selectedPath,
  childrenByParent,
  onHover,
  onTogglePin,
  onOpen,
  onSelect,
  onMenu,
  onCreateChild
}: TimelineEntryProps) {
  const single = item.cluster ? null : item.events[0] ?? null;
  const children = single ? childrenByParent.get(single.path) ?? [] : [];
  const folded =
    item.cluster ||
    children.length > 0 ||
    (single?.childCount ?? 0) > 0 ||
    single?.large === true;
  const showCard = pinned || hovered;
  const cardRef = useRef<HTMLElement>(null);
  const wasOpenRef = useRef(false);
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) {
      return;
    }
    const maxHeight = Math.min(window.innerHeight * 0.7, 520);
    if (!showCard) {
      card.style.height = '0px';
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      const previousTransition = card.style.transition;
      card.style.transition = 'none';
      card.style.height = 'auto';
      const target = Math.min(card.getBoundingClientRect().height, maxHeight);
      card.style.height = '0px';
      void card.offsetHeight;
      card.style.transition = previousTransition;
      wasOpenRef.current = true;
      const frame = window.requestAnimationFrame(() => {
        card.style.height = `${target}px`;
      });
      return () => window.cancelAnimationFrame(frame);
    }
    const previousTransition = card.style.transition;
    card.style.transition = 'none';
    card.style.height = 'auto';
    const target = Math.min(card.getBoundingClientRect().height, maxHeight);
    card.style.transition = previousTransition;
    card.style.height = `${target}px`;
  }, [showCard, children, single, item.events]);
  const active =
    item.events.some((event) => event.path === activePath) ||
    children.some((child) => child.path === activePath);
  const duration = single ? eventDurationYears(single) : null;
  const pillTitle = item.cluster ? `${item.events.length} 个事件` : single?.title ?? '事件';
  const era = item.events[0]?.era ?? 'after';

  const togglePin = (event: React.MouseEvent) => {
    if (event.detail !== 1) {
      return;
    }
    event.stopPropagation();
    onTogglePin(item.key);
  };

  const openSingle = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (single) {
      onOpen(single);
    }
  };

  return (
    <div
      className={`history-entry era-${era}${pinned ? ' pinned' : ''}${
        hovered ? ' hovered' : ''
      }${active ? ' active' : ''}`}
      style={{ top }}
      onMouseEnter={() => onHover(item.key)}
      onMouseLeave={() => onHover(null)}
    >
      <button
        type="button"
        className="history-pill"
        onClick={togglePin}
        onDoubleClick={openSingle}
        onContextMenu={
          single
            ? (mouseEvent) => onMenu(mouseEvent, single)
            : undefined
        }
        title={item.cluster ? clusterRangeLabel(item) : single?.path ?? ''}
      >
        <span className="history-pill-title">{pillTitle}</span>
        {folded ? (
          <Layers size={11} className="history-pill-icon" />
        ) : (
          <span className="history-pill-dot" />
        )}
      </button>
      <article
        ref={cardRef}
        className={`history-card${showCard ? ' open' : ''}${pinned ? ' pinned' : ''}${
          item.cluster ? ' cluster' : ''
        }${active ? ' active' : ''}`}
        aria-hidden={!showCard}
        inert={!showCard}
        onClick={togglePin}
        onDoubleClick={openSingle}
        onContextMenu={
          single
            ? (mouseEvent) => onMenu(mouseEvent, single)
            : undefined
        }
      >
          {single ? (
            <>
              <div className="history-card-head">
                <span className="history-card-title">{single.title}</span>
                {folded && (
                  <span className="history-card-fold">
                    <Layers size={11} />
                    {children.length || single.childCount || ''}
                  </span>
                )}
                {(single.error || single.warnings.length > 0) && (
                  <span
                    className="history-card-warning"
                    title={single.error ?? single.warnings.join('\n')}
                  >
                    <AlertTriangle size={11} />
                  </span>
                )}
              </div>
              <div className="history-card-meta">
                <span>{formatHistoryRange(single)}</span>
                {duration !== null && duration > 0 && (
                  <span className="history-card-duration">· {formatDuration(duration)}</span>
                )}
              </div>
              {single.summary && (
                <div className="history-card-summary">{single.summary}</div>
              )}
              {(single.types.length > 0 ||
                single.countries.length > 0 ||
                single.location) && (
                <div className="history-card-tags">
                  {single.types.slice(0, 2).map((type) => (
                    <span className="history-card-tag" key={`type-${type}`}>
                      {type}
                    </span>
                  ))}
                  {single.countries.slice(0, 1).map((country) => (
                    <span className="history-card-tag country" key={`country-${country}`}>
                      {country}
                    </span>
                  ))}
                  {single.location && (
                    <span className="history-card-location">{single.location}</span>
                  )}
                </div>
              )}
              {single &&
                (single.large || children.length > 0 || single.childCount > 0) && (
                  <div className="history-card-rows">
                    <div className="history-card-rows-head">
                      <span className="history-card-rows-label">子事件</span>
                      <button
                        type="button"
                        className="history-card-add"
                        title="新建子事件"
                        onClick={(mouseEvent) => {
                          mouseEvent.stopPropagation();
                          onCreateChild(single);
                        }}
                      >
                        <Plus size={11} />
                      </button>
                    </div>
                    {children.length === 0 && (
                      <div className="history-card-empty">还没有子事件</div>
                    )}
                    {children.map((child) => (
                      <HistoryEventRow
                        key={child.path}
                        event={child}
                        depth={1}
                        activePath={activePath}
                        selectedPath={selectedPath}
                        childrenByParent={childrenByParent}
                        onOpen={onOpen}
                        onSelect={onSelect}
                        onMenu={onMenu}
                        onCreateChild={onCreateChild}
                      />
                    ))}
                  </div>
                )}
            </>
          ) : (
            <>
              <div className="history-card-head">
                <span className="history-card-title">{clusterRangeLabel(item)}</span>
                <span className="history-card-count">{item.events.length} 个事件</span>
              </div>
              <div className="history-card-rows">
                {item.events.map((event) => (
                  <HistoryEventRow
                    key={event.path}
                    event={event}
                    depth={1}
                    activePath={activePath}
                    selectedPath={selectedPath}
                    childrenByParent={childrenByParent}
                    onOpen={onOpen}
                    onSelect={onSelect}
                    onMenu={onMenu}
                    onCreateChild={onCreateChild}
                  />
                ))}
              </div>
            </>
          )}
        </article>
    </div>
  );
}

export function HistoryExplorer({
  section,
  snapshot,
  loading,
  error,
  activePath,
  selectedPath,
  onSelectPath,
  onOpenEvent,
  onCreateEvent,
  onRefresh,
  onOpenCalendar,
  onEventMenu
}: Props) {
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterForm, setFilterForm] = useState<FilterForm>(emptyFilterForm);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerParent, setComposerParent] = useState<HistoryEvent | null>(null);
  const [form, setForm] = useState<CreateForm>({
    title: '',
    era: 'after',
    year: '0',
    month: '',
    day: '',
    large: false
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pinnedKeys, setPinnedKeys] = useState<Set<string>>(new Set());
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [listsExpanded, setListsExpanded] = useState(false);
  const [scale, setScale] = useState(DEFAULT_SCALE);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(560);
  const [yearJump, setYearJump] = useState('0');
  const timelineRef = useRef<HTMLDivElement>(null);
  const initializedRef = useRef(false);
  const pendingScrollRef = useRef<{ type: 'top' } | { type: 'year'; year: number } | null>(
    null
  );

  const allEvents = snapshot?.events ?? [];
  const eventByPath = useMemo(
    () => new Map(allEvents.map((event) => [event.path, event])),
    [allEvents]
  );
  const activeEvent = activePath ? eventByPath.get(activePath) ?? null : null;

  const filters = useMemo<HistoryFilterState>(
    () => ({
      types: filterForm.types,
      countries: filterForm.countries,
      location: filterForm.location,
      startMin: parseOptionalNumber(filterForm.startMin),
      startMax: parseOptionalNumber(filterForm.startMax),
      durationMin: parseOptionalNumber(filterForm.durationMin),
      durationMax: parseOptionalNumber(filterForm.durationMax)
    }),
    [filterForm]
  );

  const filtered = useMemo(
    () => sortHistoryEvents(filterHistoryEvents(allEvents, query, filters)),
    [allEvents, query, filters]
  );

  const futureEvents = useMemo(
    () =>
      filtered
        .filter((event) => event.era === 'future')
        .sort((a, b) => {
          const aYear = a.start?.year ?? Number.POSITIVE_INFINITY;
          const bYear = b.start?.year ?? Number.POSITIVE_INFINITY;
          if (aYear !== bYear) {
            return aYear - bYear;
          }
          return a.title.localeCompare(b.title, 'zh-CN');
        }),
    [filtered]
  );

  const unknownEvents = useMemo(
    () =>
      filtered
        .filter(
          (event) =>
            event.era === 'unknown' ||
            (event.era !== 'future' && event.start === null)
        )
        .sort((a, b) => a.title.localeCompare(b.title, 'zh-CN')),
    [filtered]
  );

  const mainEvents = useMemo(
    () =>
      allEvents.filter(
        (event) => event.era === 'before' || (event.era === 'after' && event.start)
      ),
    [allEvents]
  );

  const visibleMain = useMemo(() => {
    const byPath = eventByPath;
    const visible = new Set(
      filtered
        .filter(
          (event) =>
            event.start && (event.era === 'before' || event.era === 'after')
        )
        .map((event) => event.path)
    );
    if (
      activeEvent?.start &&
      (activeEvent.era === 'before' || activeEvent.era === 'after')
    ) {
      visible.add(activeEvent.path);
    }
    let changed = true;
    let guard = 0;
    while (changed && guard <= allEvents.length) {
      changed = false;
      for (const path of [...visible]) {
        const event = byPath.get(path);
        const parentPath = event?.parentPath;
        if (parentPath && !visible.has(parentPath) && byPath.has(parentPath)) {
          visible.add(parentPath);
          changed = true;
        }
      }
      guard += 1;
    }
    return allEvents.filter((event) => visible.has(event.path));
  }, [allEvents, filtered, activeEvent, eventByPath]);

  const renderablePaths = useMemo(
    () => new Set(visibleMain.filter((event) => event.start).map((event) => event.path)),
    [visibleMain]
  );

  const rootEvents = useMemo(
    () =>
      visibleMain
        .filter(
          (event) =>
            event.start &&
            (!event.parentPath || !renderablePaths.has(event.parentPath))
        )
        .sort((a, b) => eventSortValue(b) - eventSortValue(a)),
    [visibleMain, renderablePaths]
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string, HistoryEvent[]>();
    for (const event of visibleMain) {
      if (!event.start || !event.parentPath || !renderablePaths.has(event.parentPath)) {
        continue;
      }
      const list = map.get(event.parentPath) ?? [];
      list.push(event);
      map.set(event.parentPath, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => eventSortValue(a) - eventSortValue(b));
    }
    return map;
  }, [visibleMain, renderablePaths]);

  const yearBounds = useMemo(() => {
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const event of mainEvents) {
      if (!event.start) {
        continue;
      }
      min = Math.min(min, event.start.year);
      max = Math.max(max, event.start.year);
      if (event.end) {
        min = Math.min(min, event.end.year);
        max = Math.max(max, event.end.year);
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { min: -10, max: 10 };
    }
    if (min === max) {
      return { min: min - 5, max: max + 5 };
    }
    const pad = Math.max(5, Math.round((max - min) * 0.06));
    return { min: min - pad, max: max + pad };
  }, [mainEvents]);

  const timelineLayout = useMemo(() => {
    const yearsSet = new Set<number>([
      Math.floor(yearBounds.min),
      Math.ceil(yearBounds.max),
      0
    ]);
    for (const event of mainEvents) {
      if (event.start && !event.parentPath) {
        yearsSet.add(event.start.year);
      }
    }
    const years = [...yearsSet].sort((a, b) => a - b);
    if (years.length === 0) {
      years.push(-10, 0, 10);
    }
    const positions = new Array<number>(years.length);
    positions[years.length - 1] = TOP_PAD;
    for (let index = years.length - 2; index >= 0; index -= 1) {
      const current = years[index] ?? 0;
      const next = years[index + 1] ?? current;
      const distance = Math.max((next - current) * scale, EVENT_GAP);
      positions[index] = (positions[index + 1] ?? TOP_PAD) + distance;
    }
    return {
      years,
      positions,
      minYear: years[0] ?? 0,
      maxYear: years[years.length - 1] ?? 0,
      topY: TOP_PAD,
      bottomY: positions[0] ?? TOP_PAD
    };
  }, [yearBounds, mainEvents, scale]);

  const contentHeight = useMemo(
    () => Math.max(viewportHeight, timelineLayout.bottomY + BOTTOM_PAD),
    [viewportHeight, timelineLayout]
  );

  const yearToY = useCallback(
    (year: number) => {
      const { years, positions, minYear, maxYear, topY, bottomY } = timelineLayout;
      if (year >= maxYear) {
        return topY - (year - maxYear) * scale;
      }
      if (year <= minYear) {
        return bottomY + (minYear - year) * scale;
      }
      for (let index = 0; index < years.length - 1; index += 1) {
        const current = years[index] ?? 0;
        const next = years[index + 1] ?? current;
        if (year < current || year > next) {
          continue;
        }
        const currentY = positions[index] ?? topY;
        const nextY = positions[index + 1] ?? topY;
        if (next === current) {
          return currentY;
        }
        return currentY + ((year - current) / (next - current)) * (nextY - currentY);
      }
      return topY;
    },
    [timelineLayout, scale]
  );

  const yToYear = useCallback(
    (y: number) => {
      const { years, positions, minYear, maxYear, topY, bottomY } = timelineLayout;
      if (y <= topY) {
        return maxYear + (topY - y) / scale;
      }
      if (y >= bottomY) {
        return minYear - (y - bottomY) / scale;
      }
      for (let index = years.length - 2; index >= 0; index -= 1) {
        const currentY = positions[index] ?? bottomY;
        const nextY = positions[index + 1] ?? topY;
        if (y < nextY || y > currentY) {
          continue;
        }
        const current = years[index] ?? 0;
        const next = years[index + 1] ?? current;
        if (currentY === nextY) {
          return current;
        }
        const fraction = (currentY - y) / (currentY - nextY);
        return current + fraction * (next - current);
      }
      return minYear;
    },
    [timelineLayout, scale]
  );

  const visibleFrom = yToYear(scrollTop - 120);
  const visibleTo = yToYear(scrollTop + viewportHeight + 120);

  const tickStep = tickStepForScale(scale);
  const ticks = useMemo(() => {
    const lower = Math.max(
      yearBounds.min,
      Math.min(visibleFrom, visibleTo)
    );
    const upper = Math.min(
      yearBounds.max,
      Math.max(visibleFrom, visibleTo)
    );
    const result = new Set<number>();
    const first = Math.ceil(lower / tickStep) * tickStep;
    for (let year = first; year <= upper; year += tickStep) {
      result.add(year);
      if (result.size > 400) {
        break;
      }
    }
    for (const event of rootEvents) {
      if (event.start && event.start.year >= lower && event.start.year <= upper) {
        result.add(event.start.year);
      }
    }
    return [...result].sort((a, b) => b - a);
  }, [visibleFrom, visibleTo, tickStep, yearBounds, rootEvents]);

  const epochY = yearToY(0);
  const clampedEpoch = clamp(epochY, 0, contentHeight);

  const timelineItems = useMemo(() => {
    const groups = new Map<number, HistoryEvent[]>();
    for (const event of rootEvents) {
      if (!event.start) {
        continue;
      }
      const year = event.start.year;
      const list = groups.get(year) ?? [];
      list.push(event);
      groups.set(year, list);
    }
    const items: TimelineItem[] = [];
    for (const [year, events] of groups) {
      events.sort((a, b) => eventSortValue(b) - eventSortValue(a));
      items.push({
        key: itemKeyFor(events, events.length > 1, year),
        year,
        events,
        cluster: events.length > 1
      });
    }
    return items.sort((a, b) => b.year - a.year);
  }, [rootEvents]);

  const forcedKeys = useMemo(() => {
    const keys = new Set<string>();
    let current: HistoryEvent | null = activeEvent;
    let guard = 0;
    while (current && guard < 20) {
      const item = timelineItems.find((candidate) =>
        candidate.events.some((event) => event.path === current?.path)
      );
      if (item) {
        keys.add(item.key);
      }
      if (!current.parentPath) {
        break;
      }
      current = eventByPath.get(current.parentPath) ?? null;
      guard += 1;
    }
    return keys;
  }, [activeEvent, timelineItems, eventByPath]);

  const visiblePinnedKeys = useMemo(() => {
    const keys = new Set(pinnedKeys);
    for (const key of forcedKeys) {
      keys.add(key);
    }
    return keys;
  }, [pinnedKeys, forcedKeys]);

  const togglePin = useCallback((key: string) => {
    setPinnedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  const visibleItems = useMemo(
    () =>
      timelineItems.filter((item) => {
        const top = yearToY(item.year);
        return top >= scrollTop - 220 && top <= scrollTop + viewportHeight + 220;
      }),
    [timelineItems, yearToY, scrollTop, viewportHeight]
  );

  const typeOptions = useMemo(
    () => historyFacetOptions(allEvents, 'types'),
    [allEvents]
  );
  const countryOptions = useMemo(
    () => historyFacetOptions(allEvents, 'countries'),
    [allEvents]
  );

  const activeFilterCount =
    (filterForm.types.length > 0 ? 1 : 0) +
    (filterForm.countries.length > 0 ? 1 : 0) +
    (filterForm.location.trim() ? 1 : 0) +
    (filterForm.startMin.trim() || filterForm.startMax.trim() ? 1 : 0) +
    (filterForm.durationMin.trim() || filterForm.durationMax.trim() ? 1 : 0);

  useEffect(() => {
    if (!activeEvent) {
      return;
    }
    if (activeEvent.era === 'future' || activeEvent.era === 'unknown' || !activeEvent.start) {
      setListsExpanded(true);
    }
  }, [activeEvent]);

  useEffect(() => {
    setPinnedKeys(new Set());
    setHoveredKey(null);
    initializedRef.current = false;
  }, [section.id]);

  useEffect(() => {
    setHoveredKey(null);
  }, [query, filters]);

  useEffect(() => {
    const element = timelineRef.current;
    if (!element) {
      return;
    }
    const update = () => setViewportHeight(element.clientHeight || 560);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const element = timelineRef.current;
    if (element) {
      setViewportHeight(element.clientHeight || 560);
    }
  }, [listsExpanded, filterOpen, composerOpen, snapshot]);

  useEffect(() => {
    if (!snapshot || initializedRef.current) {
      return;
    }
    const element = timelineRef.current;
    if (!element || element.clientHeight === 0) {
      return;
    }
    initializedRef.current = true;
    const height = element.clientHeight;
    setViewportHeight(height);
    const focusYear =
      yearBounds.min <= 0 && yearBounds.max >= 0
        ? 0
        : (rootEvents.at(-1)?.start?.year ?? yearBounds.min);
    const top = clamp(
      yearToY(focusYear) - height / 2,
      0,
      Math.max(0, contentHeight - height)
    );
    element.scrollTop = top;
    setScrollTop(top);
  }, [snapshot, yearBounds, rootEvents, yearToY, contentHeight]);

  useLayoutEffect(() => {
    const element = timelineRef.current;
    if (!element) {
      return;
    }
    const action = pendingScrollRef.current;
    if (!action) {
      return;
    }
    pendingScrollRef.current = null;
    if (action.type === 'top') {
      element.scrollTop = 0;
      setScrollTop(0);
    } else {
      const top = clamp(
        yearToY(action.year) - element.clientHeight / 2,
        0,
        Math.max(0, contentHeight - element.clientHeight)
      );
      element.scrollTop = top;
      setScrollTop(top);
    }
  }, [scale, contentHeight, yearToY]);

  useEffect(() => {
    if (!selectedPath) {
      return;
    }
    let event = eventByPath.get(selectedPath) ?? null;
    const container = timelineRef.current;
    if (!event?.start || !container) {
      return;
    }
    let guard = 0;
    while (event.parentPath && guard < 20) {
      const parent = eventByPath.get(event.parentPath);
      if (!parent?.start) {
        break;
      }
      event = parent;
      guard += 1;
    }
    const start = event.start;
    if (!start) {
      return;
    }
    const top = yearToY(approximateYear(start));
    if (top < container.scrollTop + 16) {
      container.scrollTop = Math.max(0, top - 16);
    } else if (top > container.scrollTop + container.clientHeight - 16) {
      container.scrollTop = top - container.clientHeight + 16;
    }
  }, [selectedPath, eventByPath, yearToY]);

  const applyScale = (nextScale: number) => {
    const element = timelineRef.current;
    if (element) {
      pendingScrollRef.current = {
        type: 'year',
        year: yToYear(element.scrollTop + element.clientHeight / 2)
      };
    }
    setScale(clamp(nextScale, MIN_SCALE, MAX_SCALE));
  };

  const jumpToYear = (year: number) => {
    const element = timelineRef.current;
    if (!element) {
      return;
    }
    const top = clamp(
      yearToY(year) - element.clientHeight / 2,
      0,
      Math.max(0, contentHeight - element.clientHeight)
    );
    element.scrollTop = top;
    setScrollTop(top);
    setYearJump(String(year));
  };

  const clearFilters = () => {
    setFilterForm(emptyFilterForm());
    setQuery('');
  };

  const toggleFacet = (key: 'types' | 'countries', value: string) => {
    setFilterForm((prev) => {
      const current = prev[key];
      return {
        ...prev,
        [key]: current.includes(value)
          ? current.filter((item) => item !== value)
          : [...current, value]
      };
    });
  };

  const updateForm = <K extends keyof CreateForm>(key: K, value: CreateForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFormError(null);
  };

  const openChildComposer = (parent: HistoryEvent) => {
    setComposerParent(parent);
    setComposerOpen(true);
    setFormError(null);
    setForm((prev) => ({ ...prev, era: parent.era }));
  };

  const submitEvent = async () => {
    if (submitting) {
      return;
    }
    const title = form.title.trim();
    const era = composerParent?.era ?? form.era;
    if (!title) {
      setFormError('事件标题不能为空');
      return;
    }
    if (era !== 'unknown') {
      const parsedYear = Number(form.year);
      if (!Number.isFinite(parsedYear)) {
        setFormError('年份必须是数字');
        return;
      }
      if (form.month && !form.day) {
        setFormError('填写月份时也需要填写日期');
        return;
      }
    }
    const yearValue = parseOptionalNumber(form.year);
    const monthValue = parseOptionalNumber(form.month);
    const dayValue = parseOptionalNumber(form.day);
    const start =
      era === 'unknown' || yearValue === null
        ? null
        : {
            year:
              era === 'before'
                ? -Math.abs(Math.trunc(yearValue))
                : Math.trunc(yearValue),
            month: monthValue === null ? null : Math.trunc(monthValue),
            day: dayValue === null ? null : Math.trunc(dayValue)
          };
    setSubmitting(true);
    setFormError(null);
    try {
      await onCreateEvent({
        sectionId: section.id,
        title,
        era,
        start,
        large: form.large,
        parentId: composerParent
          ? composerParent.id ?? composerParent.title
          : null,
        parentPath: composerParent?.path ?? null
      });
      setComposerOpen(false);
      setComposerParent(null);
      setForm({ title: '', era: 'after', year: '0', month: '', day: '', large: false });
    } catch (submitError) {
      setFormError(
        submitError instanceof Error ? submitError.message : String(submitError)
      );
    } finally {
      setSubmitting(false);
    }
  };

  const selectedRootIndex = rootEvents.findIndex((event) => event.path === selectedPath);

  const onTimelineKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT'
    ) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (rootEvents.length === 0) {
        return;
      }
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const current = selectedRootIndex === -1 ? (direction > 0 ? -1 : 0) : selectedRootIndex;
      const next = clamp(current + direction, 0, rootEvents.length - 1);
      const nextEvent = rootEvents[next];
      if (nextEvent) {
        onSelectPath(nextEvent.path);
        const cluster = timelineItems.find(
          (item) =>
            item.cluster && item.events.some((candidate) => candidate.path === nextEvent.path)
        );
        if (cluster) {
          setPinnedKeys((prev) => {
            const next = new Set(prev);
            next.add(cluster.key);
            return next;
          });
        }
      }
      return;
    }
    if (event.key === 'Enter') {
      const current = rootEvents[selectedRootIndex];
      if (current) {
        event.preventDefault();
        onOpenEvent(current);
      }
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      jumpToYear(event.key === 'Home' ? yearBounds.max : yearBounds.min);
      return;
    }
    if (event.key === 'PageDown' || event.key === 'PageUp') {
      event.preventDefault();
      const element = timelineRef.current;
      if (!element) {
        return;
      }
      element.scrollTop = clamp(
        element.scrollTop + (event.key === 'PageDown' ? 1 : -1) * element.clientHeight * 0.8,
        0,
        Math.max(0, contentHeight - element.clientHeight)
      );
    }
  };

  const sliderValue = sliderFromScale(scale);
  const composerEra = composerParent?.era ?? form.era;
  const hasEvents = allEvents.length > 0;
  const hasLists = futureEvents.length > 0 || unknownEvents.length > 0;
  const showNoMatch = hasEvents && filtered.length === 0;
  const showEmpty = !loading && !error && !hasEvents;

  return (
    <div className="explorer history-explorer">
      <div className="pane-header">
        <span className="pane-title" title={section.path}>
          {section.title}
        </span>
        <span className="pane-count">{allEvents.length}</span>
        <span className="pane-actions">
          <button
            type="button"
            className="icon-button"
            title="新建事件"
            onClick={() => {
              if (composerOpen) {
                setComposerOpen(false);
                setComposerParent(null);
                return;
              }
              setComposerParent(null);
              setComposerOpen(true);
              setFormError(null);
            }}
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            className="icon-button"
            title="打开日历"
            onClick={onOpenCalendar}
          >
            <CalendarDays size={15} />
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
          {hasLists && (
            <button
              type="button"
              className={`icon-button ${listsExpanded ? 'active' : ''}`}
              title={listsExpanded ? '收起未来和未知' : '展开未来和未知'}
              onClick={() => setListsExpanded((value) => !value)}
            >
              {listsExpanded ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
            </button>
          )}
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
          placeholder="搜索标题、摘要、正文或地点"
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

      {composerOpen && (
        <div className="history-composer">
          <div className="history-composer-head">
            <span>{composerParent ? '新建子事件' : '新建事件'}</span>
            <button
              type="button"
              className="icon-button tiny"
              title="关闭"
              onClick={() => {
                setComposerOpen(false);
                setComposerParent(null);
              }}
            >
              <X size={12} />
            </button>
          </div>
          {composerParent && (
            <div className="history-composer-parent" title={composerParent.path}>
              父事件: {composerParent.title}
            </div>
          )}
          <input
            className="input history-composer-title"
            value={form.title}
            placeholder={
              composerParent ? '子事件标题' : '事件标题, 例如 沉渊战争'
            }
            onChange={(event) => updateForm('title', event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                void submitEvent();
              }
            }}
          />
          <div className="history-composer-row">
            {composerParent ? (
              <span className="history-composer-era history-composer-era-fixed">
                {eraLabel(composerEra)}
              </span>
            ) : (
              <select
                className="input history-composer-era"
                value={form.era}
                onChange={(event) => updateForm('era', event.target.value as HistoryEra)}
              >
                {HISTORY_ERAS.map((era) => (
                  <option key={era} value={era}>
                    {eraLabel(era)}
                  </option>
                ))}
              </select>
            )}
            <input
              className="input history-composer-number"
              value={form.year}
              inputMode="numeric"
              placeholder="年份"
              disabled={composerEra === 'unknown'}
              onChange={(event) => updateForm('year', event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  void submitEvent();
                }
              }}
            />
          </div>
          <div className="history-composer-row">
            <input
              className="input history-composer-number"
              value={form.month}
              inputMode="numeric"
              placeholder="月"
              disabled={composerEra === 'unknown'}
              onChange={(event) => updateForm('month', event.target.value)}
            />
            <input
              className="input history-composer-number"
              value={form.day}
              inputMode="numeric"
              placeholder="日"
              disabled={composerEra === 'unknown'}
              onChange={(event) => updateForm('day', event.target.value)}
            />
            <span className="history-composer-hint">月日可留空</span>
          </div>
          <label className="history-composer-large">
            <input
              type="checkbox"
              checked={form.large}
              onChange={(event) => updateForm('large', event.target.checked)}
            />
            <span>大型事件</span>
            <span className="history-composer-hint">可以包含子事件</span>
          </label>
          {composerEra === 'before' && (
            <div className="history-composer-hint">元年前填正数年份, 会自动记为负数</div>
          )}
          {formError && <div className="inline-error">{formError}</div>}
          <div className="history-composer-actions">
            <button
              type="button"
              className="button small"
              onClick={() => {
                setComposerOpen(false);
                setComposerParent(null);
              }}
              disabled={submitting}
            >
              取消
            </button>
            <button
              type="button"
              className="button primary small"
              onClick={() => void submitEvent()}
              disabled={submitting}
            >
              {composerParent ? '创建子事件' : '创建事件'}
            </button>
          </div>
        </div>
      )}

      {filterOpen && (
        <div className="filter-panel">
          <div className="filter-panel-head">
            <span>筛选</span>
            {activeFilterCount > 0 && (
              <button type="button" className="text-button" onClick={clearFilters}>
                <RotateCcw size={11} />
                重置
              </button>
            )}
          </div>
          <div className="filter-panel-scroll">
            {typeOptions.length > 0 && (
              <div className="filter-group">
                <div className="filter-label">事件类型</div>
                <div className="filter-chips">
                  {typeOptions.map((value) => {
                    const active = filterForm.types.includes(value);
                    return (
                      <button
                        key={value}
                        type="button"
                        className={`filter-chip ${active ? 'active' : ''}`}
                        aria-pressed={active}
                        onClick={() => toggleFacet('types', value)}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {countryOptions.length > 0 && (
              <div className="filter-group">
                <div className="filter-label">国家</div>
                <div className="filter-chips">
                  {countryOptions.map((value) => {
                    const active = filterForm.countries.includes(value);
                    return (
                      <button
                        key={value}
                        type="button"
                        className={`filter-chip ${active ? 'active' : ''}`}
                        aria-pressed={active}
                        onClick={() => toggleFacet('countries', value)}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="filter-group">
              <div className="filter-label">发生地点</div>
              <input
                className="input filter-range-input"
                value={filterForm.location}
                placeholder="例如 承明大陆"
                onChange={(event) =>
                  setFilterForm((prev) => ({ ...prev, location: event.target.value }))
                }
              />
            </div>
            <div className="filter-group">
              <div className="filter-label">起始年份</div>
              <div className="filter-range">
                <input
                  className="input filter-range-input"
                  value={filterForm.startMin}
                  inputMode="numeric"
                  placeholder="最早"
                  onChange={(event) =>
                    setFilterForm((prev) => ({ ...prev, startMin: event.target.value }))
                  }
                />
                <span className="range-separator">至</span>
                <input
                  className="input filter-range-input"
                  value={filterForm.startMax}
                  inputMode="numeric"
                  placeholder="最晚"
                  onChange={(event) =>
                    setFilterForm((prev) => ({ ...prev, startMax: event.target.value }))
                  }
                />
                <span className="range-unit">年</span>
              </div>
            </div>
            <div className="filter-group">
              <div className="filter-label">持续时间</div>
              <div className="filter-range">
                <input
                  className="input filter-range-input"
                  value={filterForm.durationMin}
                  inputMode="decimal"
                  placeholder="最短"
                  onChange={(event) =>
                    setFilterForm((prev) => ({
                      ...prev,
                      durationMin: event.target.value
                    }))
                  }
                />
                <span className="range-separator">至</span>
                <input
                  className="input filter-range-input"
                  value={filterForm.durationMax}
                  inputMode="decimal"
                  placeholder="最长"
                  onChange={(event) =>
                    setFilterForm((prev) => ({
                      ...prev,
                      durationMax: event.target.value
                    }))
                  }
                />
                <span className="range-unit">年</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {snapshot?.calendarError && (
        <div className="history-notice">
          <AlertTriangle size={12} />
          <span title={snapshot.calendarError}>{snapshot.calendarError}</span>
          <button type="button" className="text-button" onClick={onOpenCalendar}>
            日历
          </button>
        </div>
      )}

      {listsExpanded && (futureEvents.length > 0 || unknownEvents.length > 0) && (
        <div className={`history-lists${listsExpanded ? ' expanded' : ' collapsed'}`}>
          {futureEvents.length > 0 && (
            <section className="history-list-section">
              <div className="history-list-head">
                <span className="history-list-dot future" />
                <span>未来</span>
                <span className="history-list-count">{futureEvents.length}</span>
              </div>
              {listsExpanded && (
                <div className="history-list-rows">
                  {futureEvents.map((event) => (
                    <button
                      type="button"
                      key={event.path}
                      className={`history-list-row${
                        selectedPath === event.path ? ' selected' : ''
                      }`}
                      onClick={() => onSelectPath(event.path)}
                      onDoubleClick={() => onOpenEvent(event)}
                      onContextMenu={(mouseEvent) => onEventMenu(mouseEvent, event)}
                      title={event.path}
                    >
                      <span className="history-year-badge">
                        {event.start ? formatHistoryYearShort(event.start.year) : '?'}
                      </span>
                      <span className="history-list-row-main">
                        <span className="history-list-row-title">{event.title}</span>
                        {event.summary && (
                          <span className="history-list-row-summary">{event.summary}</span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
          {unknownEvents.length > 0 && (
            <section className="history-list-section">
              <div className="history-list-head">
                <span className="history-list-dot unknown" />
                <span>未知</span>
                <span className="history-list-count">{unknownEvents.length}</span>
              </div>
              {listsExpanded && (
                <div className="history-list-rows">
                  {unknownEvents.map((event) => (
                    <button
                      type="button"
                      key={event.path}
                      className={`history-list-row${
                        selectedPath === event.path ? ' selected' : ''
                      }`}
                      onClick={() => onSelectPath(event.path)}
                      onDoubleClick={() => onOpenEvent(event)}
                      onContextMenu={(mouseEvent) => onEventMenu(mouseEvent, event)}
                      title={event.path}
                    >
                      <span className="history-list-row-main">
                        <span className="history-list-row-title">{event.title}</span>
                        {event.summary && (
                          <span className="history-list-row-summary">{event.summary}</span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      <div className="history-controls">
        <div className="history-control-group">
          <input
            className="input history-year-input"
            value={yearJump}
            inputMode="numeric"
            aria-label="跳转年份"
            onChange={(event) => setYearJump(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                const parsed = Number(yearJump);
                if (Number.isFinite(parsed)) {
                  jumpToYear(parsed);
                }
              }
            }}
          />
          <button type="button" className="button small" onClick={() => jumpToYear(0)}>
            元年
          </button>
        </div>
        <div className="history-zoom">
          <button
            type="button"
            className="history-zoom-button"
            title="缩小时间轴"
            onClick={() => applyScale(scale / 1.25)}
            disabled={scale <= MIN_SCALE}
          >
            <ZoomOut size={12} />
          </button>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={sliderValue}
            aria-label="时间线缩放"
            onChange={(event) => applyScale(scaleFromSlider(Number(event.target.value)))}
          />
          <button
            type="button"
            className="history-zoom-button"
            title="放大时间轴"
            onClick={() => applyScale(scale * 1.25)}
            disabled={scale >= MAX_SCALE}
          >
            <ZoomIn size={12} />
          </button>
        </div>
      </div>

      <div
        className="history-timeline"
        ref={timelineRef}
        tabIndex={0}
        onScroll={(event) => {
          setScrollTop(event.currentTarget.scrollTop);
          if (event.currentTarget.clientHeight !== viewportHeight) {
            setViewportHeight(event.currentTarget.clientHeight);
          }
        }}
        onKeyDown={onTimelineKeyDown}
      >
        {loading && !snapshot && (
          <div className="explorer-empty history-empty">
            <span className="spinner" />
            <span>正在载入历史</span>
          </div>
        )}
        {error && !snapshot && (
          <div className="explorer-error history-empty">
            <span>{error}</span>
            <button type="button" className="button small" onClick={onRefresh}>
              重试
            </button>
          </div>
        )}
        {showEmpty && (
          <div className="explorer-empty history-empty">
            <span>还没有历史事件</span>
            <button
              type="button"
              className="button primary small"
              onClick={() => setComposerOpen(true)}
            >
              <Plus size={12} />
              新建事件
            </button>
          </div>
        )}
        {showNoMatch && (
          <div className="explorer-empty history-empty">
            <span>没有匹配的事件</span>
            <button type="button" className="button small" onClick={clearFilters}>
              清除搜索和筛选
            </button>
          </div>
        )}

        {!showEmpty && !showNoMatch && (
          <div className="history-canvas" style={{ height: contentHeight }}>
            <div
              className="history-axis-line after"
              style={{
                top: 0,
                height: clamp(epochY, 0, contentHeight)
              }}
            />
            <div
              className="history-axis-line before"
              style={{
                top: clampedEpoch,
                height: Math.max(0, contentHeight - clampedEpoch)
              }}
            />
            {epochY >= 0 && epochY <= contentHeight && (
              <div className="history-epoch" style={{ top: epochY }}>
                <span>元年</span>
              </div>
            )}
            {ticks.map((year) =>
              year === 0 ? null : (
                <div
                  key={year}
                  className={`history-tick${year < 0 ? ' before' : ' after'}`}
                  style={{ top: yearToY(year) }}
                >
                  <span>{formatHistoryYearShort(year)}</span>
                </div>
              )
            )}

            {visibleItems.map((item) => {
              const yearTop = yearToY(item.year);
              const top = yearTop - 11;
              return (
                <Fragment key={item.key}>
                  {item.events.map((event) => {
                    const duration = eventDurationYears(event);
                    if (
                      !event.start ||
                      !event.end ||
                      duration === null ||
                      duration <= 1 / 365
                    ) {
                      return null;
                    }
                    const endY = yearToY(approximateYear(event.end));
                    return (
                      <div
                        className="history-event-range"
                        key={`range-${event.path}`}
                        style={{
                          top: endY,
                          height: Math.max(2, yearTop - endY),
                          background: event.color ?? undefined
                        }}
                      />
                    );
                  })}
                  <TimelineEntry
                    item={item}
                    top={top}
                    pinned={visiblePinnedKeys.has(item.key)}
                    hovered={hoveredKey === item.key}
                    activePath={activePath}
                    selectedPath={selectedPath}
                    childrenByParent={childrenByParent}
                    onHover={setHoveredKey}
                    onTogglePin={togglePin}
                    onOpen={onOpenEvent}
                    onSelect={onSelectPath}
                    onMenu={onEventMenu}
                    onCreateChild={openChildComposer}
                  />
                </Fragment>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}