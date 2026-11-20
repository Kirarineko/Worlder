import { parseFrontmatter } from './frontmatter';
import { asNumber, asString, fieldStrings } from './entries';
import type {
  HistoryCalendar,
  HistoryCalendarDate,
  HistoryCalendarEvent,
  HistoryCalendarLeap,
  HistoryDate,
  HistoryEra,
  HistoryEvent
} from './types';

export const HISTORY_ERA_DIRS: Record<HistoryEra, string> = {
  before: '元年前',
  after: '元年后',
  future: '未来',
  unknown: '未知'
};

export const HISTORY_ERAS: HistoryEra[] = ['before', 'after', 'future', 'unknown'];

const ERA_BY_DIR = new Map<string, HistoryEra>(
  Object.entries(HISTORY_ERA_DIRS).map(([era, dir]) => [dir, era as HistoryEra])
);

const ERA_LABELS: Record<HistoryEra, string> = {
  before: '元年前',
  after: '元年后',
  future: '未来',
  unknown: '未知'
};

const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
const YEAR_NAME = /^(\d{1,7})(?:_(\d+))?(?:_(.*))?$/;
const LEADING_YEAR = /^(\d{1,7})(?:_(\d+))?_(.+)$/;

export interface HistoryFilterState {
  types: string[];
  countries: string[];
  location: string;
  startMin: number | null;
  startMax: number | null;
  durationMin: number | null;
  durationMax: number | null;
}

export const EMPTY_HISTORY_FILTERS: HistoryFilterState = {
  types: [],
  countries: [],
  location: '',
  startMin: null,
  startMax: null,
  durationMin: null,
  durationMax: null
};

export interface ParseHistoryDocumentInput {
  sectionPath: string;
  relativePath: string;
  content: string;
}

export function eraDirName(era: HistoryEra): string {
  return HISTORY_ERA_DIRS[era];
}

export function eraLabel(era: HistoryEra): string {
  return ERA_LABELS[era];
}

export function isHistoryEra(value: unknown): value is HistoryEra {
  return typeof value === 'string' && (HISTORY_ERAS as readonly string[]).includes(value);
}

export function eraFromRelativePath(relativePath: string): HistoryEra | null {
  const first = relativePath.replace(/\\/g, '/').split('/')[0] ?? '';
  return ERA_BY_DIR.get(first) ?? null;
}

function parseYearValue(value: unknown): number | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value);
  }
  return null;
}

export function parseHistoryDate(value: unknown): HistoryDate | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const year = parseYearValue(value);
    return year === null ? null : { year, month: null, day: null };
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const year = parseYearValue(record.year);
  if (year === null) {
    return null;
  }
  const month = asNumber(record.month);
  const day = asNumber(record.day);
  return {
    year,
    month: month !== null && month >= 1 ? Math.trunc(month) : null,
    day: day !== null && day >= 1 ? Math.trunc(day) : null
  };
}

function normalizeTitle(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function cleanTitle(value: string): string {
  return value
    .replace(/^#+\s*/, '')
    .replace(/[*_`~]/g, '')
    .trim();
}

function parseNameParts(name: string): { year: number | null; title: string } {
  const match = LEADING_YEAR.exec(name);
  if (!match) {
    const simple = YEAR_NAME.exec(name);
    if (simple) {
      return { year: Number(simple[1]), title: cleanTitle(simple[3] ?? '') || name };
    }
    return { year: null, title: name };
  }
  return {
    year: Number(match[1]),
    title: cleanTitle(match[3] ?? '') || name
  };
}

function folderTitle(folder: string): string {
  const parts = parseNameParts(folder);
  return parts.title.trim() || folder;
}

function inferDateFromPath(relativePath: string): {
  year: number | null;
  title: string;
  parentTitle: string | null;
} {
  const segments = relativePath.replace(/\\/g, '/').split('/').filter(Boolean);
  const fileName = segments.at(-1) ?? '';
  const baseName = fileName.replace(/\.md$/i, '');
  const inner = segments.slice(1, -1);
  const parent = inner.at(-1) ?? null;
  const isOverview = /^(总览|概述|index)$/i.test(baseName);

  if (!isOverview) {
    const own = parseNameParts(baseName);
    if (own.year !== null) {
      return { year: own.year, title: own.title, parentTitle: null };
    }
  }

  for (let index = inner.length - 1; index >= 0; index -= 1) {
    const folder = inner[index] ?? '';
    const parsed = parseNameParts(folder);
    if (parsed.year !== null) {
      return {
        year: parsed.year,
        title: isOverview ? parsed.title : parseNameParts(baseName).title,
        parentTitle: parent ? folderTitle(parent) : null
      };
    }
  }

  return {
    year: null,
    title: isOverview && parent ? folderTitle(parent) : parseNameParts(baseName).title,
    parentTitle: parent ? folderTitle(parent) : null
  };
}

function extractExcerpt(body: string): string {
  const lines = body.split(/\r?\n/);
  const quote: string[] = [];
  let paragraph: string[] = [];
  let paragraphStarted = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith('>')) {
      if (paragraphStarted) {
        break;
      }
      const text = line.replace(/^>\s?/, '').trim();
      if (text) {
        quote.push(text);
      }
      continue;
    }
    if (quote.length > 0) {
      if (!line) {
        continue;
      }
      break;
    }
    if (!line) {
      if (paragraphStarted) {
        break;
      }
      continue;
    }
    if (
      line.startsWith('#') ||
      line.startsWith('---') ||
      line.startsWith('|') ||
      line.startsWith('![') ||
      line.startsWith('<') ||
      line.startsWith('```')
    ) {
      if (paragraphStarted) {
        break;
      }
      continue;
    }
    paragraphStarted = true;
    paragraph.push(line);
  }

  const text = (quote.length > 0 ? quote : paragraph).join(' ').trim();
  return text.length > 180 ? `${text.slice(0, 177)}...` : text;
}

function firstHeading(body: string): string | null {
  const match = /^#[ \t]+(.+)$/m.exec(body);
  if (!match) {
    return null;
  }
  const title = cleanTitle(match[1] ?? '');
  return title || null;
}

function validColor(value: unknown): string | null {
  const text = asString(value);
  return text && /^#[0-9a-f]{3,8}$/i.test(text) ? text : null;
}

export function parseHistoryEventDocument(
  input: ParseHistoryDocumentInput
): HistoryEvent | null {
  const relativePath = input.relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const eras = relativePath.split('/');
  const eraDir = eras[0] ?? '';
  const era = ERA_BY_DIR.get(eraDir);
  if (!era) {
    return null;
  }
  if (!relativePath.toLowerCase().endsWith('.md')) {
    return null;
  }

  const fileName = eras.at(-1) ?? relativePath;
  const baseName = fileName.replace(/\.md$/i, '');
  const inner = eras.slice(1, -1);
  const parentDir = inner.at(-1) ?? null;
  const warnings: string[] = [];
  const frontmatter = parseFrontmatter(input.content);
  const data = frontmatter.data;
  const body = frontmatter.body;
  const inferred = inferDateFromPath(relativePath);

  let title = asString(data?.title) ?? firstHeading(body) ?? inferred.title ?? baseName;
  title = cleanTitle(title);
  if (!title) {
    title = baseName || '未命名事件';
  }

  let start = parseHistoryDate(data?.start);
  const end = parseHistoryDate(data?.end);

  if (start) {
    if (inferred.year !== null && Math.abs(start.year) !== Math.abs(inferred.year)) {
      warnings.push(`YAML 年份 ${start.year} 与文件名年份 ${inferred.year} 不一致`);
    }
  } else if (inferred.year !== null) {
    start = { year: inferred.year, month: null, day: null };
  }

  if (start && era === 'before') {
    if (start.year > 0) {
      start = { ...start, year: -start.year };
    }
  } else if (start && era === 'after' && start.year < 0) {
    warnings.push('元年后事件使用了负数年份');
  }

  if (era === 'unknown') {
    if (start) {
      warnings.push('未知事件不需要起始年份, 已忽略');
      start = null;
    }
  } else if (era === 'future' && !start) {
    warnings.push('未来事件缺少年份');
  } else if ((era === 'before' || era === 'after') && !start) {
    warnings.push('事件缺少起始年份, 已放入未知列表');
  }

  if (start && end) {
    const startValue = approximateYear(start);
    const endValue = approximateYear(end);
    if (endValue < startValue) {
      warnings.push('结束时间早于开始时间');
    }
  }

  const parentId = asString(data?.parentId);
  const summary = asString(data?.summary) ?? extractExcerpt(body);
  const resolvedParent = parentDir ? folderTitle(parentDir) : null;
  const event: HistoryEvent = {
    path: `${input.sectionPath}/${relativePath}`,
    relativePath,
    title,
    era,
    start,
    end,
    types: fieldStrings(data, 'types'),
    countries: fieldStrings(data, 'countries'),
    location: asString(data?.location),
    summary,
    bodyText: body.slice(0, 2000),
    parentId,
    parentPath: null,
    parentTitle: resolvedParent && resolvedParent !== title ? resolvedParent : null,
    color: validColor(data?.color),
    id: asString(data?.id),
    childCount: 0,
    error: frontmatter.error,
    warnings
  };
  return event;
}

function normalizedFolderName(path: string): string[] {
  const parts = path.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts.slice(1, -1).map((part) => normalizeTitle(folderTitle(part)));
}

export function resolveHistoryEventParents(events: HistoryEvent[]): void {
  const byId = new Map<string, HistoryEvent>();
  const byTitle = new Map<string, HistoryEvent[]>();
  for (const event of events) {
    event.parentPath = null;
    event.parentTitle = null;
    event.childCount = 0;
    if (event.id) {
      byId.set(event.id, event);
    }
    const key = normalizeTitle(event.title);
    const list = byTitle.get(key) ?? [];
    list.push(event);
    byTitle.set(key, list);
  }

  for (const event of events) {
    let parent: HistoryEvent | null = null;
    if (event.parentId) {
      const candidate = byId.get(event.parentId) ?? null;
      if (candidate && candidate !== event) {
        parent = candidate;
      }
    }
    if (!parent) {
      const folders = normalizedFolderName(event.relativePath).reverse();
      for (const folder of folders) {
        const candidates = byTitle.get(folder) ?? [];
        const candidate = candidates.find(
          (item) => item !== event && item.era === event.era && !item.parentPath
        );
        if (candidate) {
          parent = candidate;
          break;
        }
      }
    }
    if (!parent && event.parentTitle) {
      const candidates = byTitle.get(normalizeTitle(event.parentTitle)) ?? [];
      const candidate = candidates.find(
        (item) => item !== event && item.era === event.era
      );
      if (candidate) {
        parent = candidate;
      }
    }
    if (parent) {
      event.parentPath = parent.path;
      event.parentTitle = parent.title;
    }
  }

  for (const event of events) {
    if (!event.parentPath) {
      continue;
    }
    const parent = events.find((item) => item.path === event.parentPath);
    if (parent) {
      parent.childCount += 1;
    }
  }
}

export function sortHistoryEvents(events: HistoryEvent[]): HistoryEvent[] {
  return [...events].sort((a, b) => {
    const aStart = a.start ? approximateYear(a.start) : Number.POSITIVE_INFINITY;
    const bStart = b.start ? approximateYear(b.start) : Number.POSITIVE_INFINITY;
    if (aStart !== bStart) {
      return aStart - bStart;
    }
    return collator.compare(a.title, b.title);
  });
}

export function approximateYear(date: HistoryDate): number {
  const monthPart = date.month ? (date.month - 1) / 12 : 0;
  const dayPart = date.day ? Math.min((date.day - 1) / 365, 1 / 12) : 0;
  return date.year + monthPart + dayPart;
}

export function eventDurationYears(event: HistoryEvent): number | null {
  if (!event.start || !event.end) {
    return null;
  }
  return Math.max(0, approximateYear(event.end) - approximateYear(event.start));
}

export function historyEventMatchesQuery(event: HistoryEvent, query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }
  const haystack = [
    event.title,
    event.summary,
    event.bodyText,
    event.location ?? '',
    ...event.types,
    ...event.countries
  ]
    .join('\n')
    .toLowerCase();
  return haystack.includes(normalized);
}

function withinRange(value: number | null, min: number | null, max: number | null): boolean {
  if (min === null && max === null) {
    return true;
  }
  if (value === null) {
    return false;
  }
  if (min !== null && value < min) {
    return false;
  }
  if (max !== null && value > max) {
    return false;
  }
  return true;
}

export function filterHistoryEvents(
  events: HistoryEvent[],
  query: string,
  filters: HistoryFilterState
): HistoryEvent[] {
  const location = filters.location.trim().toLowerCase();
  return events.filter((event) => {
    if (!historyEventMatchesQuery(event, query)) {
      return false;
    }
    if (location && !(event.location ?? '').toLowerCase().includes(location)) {
      return false;
    }
    if (
      filters.types.length > 0 &&
      !event.types.some((type) => filters.types.includes(type))
    ) {
      return false;
    }
    if (
      filters.countries.length > 0 &&
      !event.countries.some((country) => filters.countries.includes(country))
    ) {
      return false;
    }
    if (!withinRange(event.start?.year ?? null, filters.startMin, filters.startMax)) {
      return false;
    }
    if (
      !withinRange(
        eventDurationYears(event),
        filters.durationMin,
        filters.durationMax
      )
    ) {
      return false;
    }
    return true;
  });
}

export function historyFacetOptions(
  events: HistoryEvent[],
  key: 'types' | 'countries'
): string[] {
  const values = new Set<string>();
  for (const event of events) {
    for (const value of event[key]) {
      values.add(value);
    }
  }
  return [...values].sort((a, b) => collator.compare(a, b));
}

export function formatHistoryYear(year: number): string {
  if (year < 0) {
    return `元年前 ${Math.abs(year)} 年`;
  }
  if (year === 0) {
    return '元年';
  }
  return `${year} 年`;
}

export function formatHistoryYearShort(year: number): string {
  if (year < 0) {
    return String(Math.abs(year));
  }
  if (year === 0) {
    return '元年';
  }
  return String(year);
}

export function formatHistoryDate(date: HistoryDate): string {
  const parts = [formatHistoryYear(date.year)];
  if (date.month) {
    parts.push(`${date.month} 月`);
  }
  if (date.day) {
    parts.push(`${date.day} 日`);
  }
  return parts.join(' ');
}

export function formatHistoryRange(event: HistoryEvent): string {
  if (!event.start) {
    return '时间未知';
  }
  const start = formatHistoryDate(event.start);
  if (!event.end) {
    return start;
  }
  const startValue = approximateYear(event.start);
  const endValue = approximateYear(event.end);
  if (Math.abs(endValue - startValue) < 1 / 365) {
    return start;
  }
  return `${start} - ${formatHistoryDate(event.end)}`;
}

export function formatDuration(years: number | null): string {
  if (years === null) {
    return '';
  }
  if (years <= 0) {
    return '当天';
  }
  if (years < 1) {
    const days = Math.max(1, Math.round(years * 365));
    return `${days} 天`;
  }
  if (years < 2) {
    return '1 年';
  }
  return `${Math.round(years)} 年`;
}

function parseCalendarDate(value: unknown): HistoryCalendarDate | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const year = parseYearValue(record.year);
  const month = asNumber(record.month);
  const day = asNumber(record.day);
  if (year === null || month === null || day === null) {
    return null;
  }
  if (month < 1 || day < 1) {
    return null;
  }
  return { year, month: Math.trunc(month), day: Math.trunc(day) };
}

function parseCalendarEvent(value: unknown): HistoryCalendarEvent | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const start = parseCalendarDate(record.start);
  if (!start) {
    return null;
  }
  const end = parseCalendarDate(record.end);
  const recurrence =
    record.recurrence && typeof record.recurrence === 'object'
      ? asString((record.recurrence as Record<string, unknown>).frequency)
      : null;
  return {
    title: asString(record.title) ?? '未命名事件',
    note: asString(record.note) ?? '',
    color: validColor(record.color),
    start,
    end,
    allDay: record.allDay !== false,
    startTime: asString(record.startTime),
    endTime: asString(record.endTime),
    recurrence
  };
}

function parseCalendarEvents(value: unknown): HistoryCalendarEvent[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => parseCalendarEvent(item))
    .filter((item): item is HistoryCalendarEvent => item !== null);
}

export interface CalendarParseResult {
  calendar: HistoryCalendar | null;
  error: string | null;
}

export function parseHistoryCalendar(text: string): CalendarParseResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return {
      calendar: null,
      error: error instanceof Error ? error.message : 'date.json 不是有效的 JSON'
    };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { calendar: null, error: 'date.json 必须是一个对象' };
  }
  const root = value as Record<string, unknown>;
  const calendarPart =
    root.calendar && typeof root.calendar === 'object' && !Array.isArray(root.calendar)
      ? (root.calendar as Record<string, unknown>)
      : root;
  const rawMonths = Array.isArray(calendarPart.months) ? calendarPart.months : [];
  const months: HistoryCalendar['months'] = [];
  for (const item of rawMonths) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const record = item as Record<string, unknown>;
    const days = asNumber(record.days);
    if (days === null || days < 1 || days > 10000) {
      continue;
    }
    months.push({
      name: asString(record.name) ?? `${months.length + 1}月`,
      days: Math.trunc(days)
    });
  }
  if (months.length === 0) {
    return { calendar: null, error: 'date.json 缺少有效的月份定义' };
  }
  const weekdays = Array.isArray(calendarPart.weekdays)
    ? calendarPart.weekdays
        .map((item) => asString(item))
        .filter((item): item is string => item !== null)
    : [];
  const rawLeap =
    calendarPart.leap && typeof calendarPart.leap === 'object' && !Array.isArray(calendarPart.leap)
      ? (calendarPart.leap as Record<string, unknown>)
      : {};
  const additions = Array.isArray(rawLeap.additions)
    ? rawLeap.additions
        .map((item) => {
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            return null;
          }
          const record = item as Record<string, unknown>;
          const month = asNumber(record.month);
          const days = asNumber(record.days);
          if (month === null || days === null) {
            return null;
          }
          return { month: Math.trunc(month), days: Math.trunc(days) };
        })
        .filter((item): item is { month: number; days: number } => item !== null)
    : [];
  const patterns = Array.isArray(rawLeap.patterns)
    ? rawLeap.patterns.filter(
        (item): item is string | number =>
          typeof item === 'string' || (typeof item === 'number' && Number.isFinite(item))
      )
    : [];
  const overrides =
    rawLeap.overrides &&
    typeof rawLeap.overrides === 'object' &&
    !Array.isArray(rawLeap.overrides)
      ? (rawLeap.overrides as Record<string, unknown>)
      : {};
  const leap: HistoryCalendarLeap = {
    kind: asString(rawLeap.kind) ?? 'none',
    interval: asNumber(rawLeap.interval),
    anchorYear: asNumber(rawLeap.anchorYear) ?? 0,
    additions,
    patterns,
    overrides
  };
  const calendar: HistoryCalendar = {
    name: asString(root.name) ?? '未命名历法',
    months,
    weekdays: weekdays.length > 0 ? weekdays : ['一', '二', '三', '四', '五', '六', '日'],
    weekdayOffset: asNumber(calendarPart.weekdayOffset) ?? 0,
    leap,
    events: parseCalendarEvents(root.events),
    holidays: parseCalendarEvents(root.holidays),
    raw: root
  };
  return { calendar, error: null };
}

export function isLeapYear(calendar: HistoryCalendar, year: number): boolean {
  const override = calendar.leap.overrides[String(year)];
  if (override === true) {
    return true;
  }
  if (override === false) {
    return false;
  }
  const kind = calendar.leap.kind.toLowerCase();
  if (kind === 'gregorian') {
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  }
  if (kind === 'interval' || kind === 'fixed') {
    const interval = calendar.leap.interval;
    if (!interval || interval <= 0) {
      return false;
    }
    return (year - calendar.leap.anchorYear) % interval === 0;
  }
  if (kind === 'pattern' || kind === 'regex') {
    const text = String(year);
    return calendar.leap.patterns.some((pattern) => {
      if (typeof pattern === 'number') {
        return pattern === year;
      }
      try {
        return new RegExp(pattern).test(text);
      } catch {
        return false;
      }
    });
  }
  return false;
}

export function daysInMonth(
  calendar: HistoryCalendar,
  year: number,
  month: number
): number {
  const entry = calendar.months[month - 1];
  if (!entry) {
    return 0;
  }
  let days = entry.days;
  if (isLeapYear(calendar, year)) {
    for (const addition of calendar.leap.additions) {
      if (addition.month === month) {
        days += addition.days;
      }
    }
  }
  return Math.max(0, days);
}

export function daysInYear(calendar: HistoryCalendar, year: number): number {
  let total = 0;
  for (let month = 1; month <= calendar.months.length; month += 1) {
    total += daysInMonth(calendar, year, month);
  }
  return total;
}

export function daysBeforeYear(calendar: HistoryCalendar, year: number): number {
  if (year === 0) {
    return 0;
  }
  if (year > 0) {
    let total = 0;
    for (let index = 0; index < year; index += 1) {
      total += daysInYear(calendar, index);
    }
    return total;
  }
  let total = 0;
  for (let index = -1; index >= year; index -= 1) {
    total += daysInYear(calendar, index);
  }
  return -total;
}

export function dayOfYear(
  calendar: HistoryCalendar,
  date: HistoryCalendarDate
): number {
  let total = 0;
  for (let month = 1; month < date.month; month += 1) {
    total += daysInMonth(calendar, date.year, month);
  }
  return total + date.day;
}

export function weekdayIndex(
  calendar: HistoryCalendar,
  date: HistoryCalendarDate
): number {
  const size = calendar.weekdays.length;
  if (size === 0) {
    return 0;
  }
  const raw =
    calendar.weekdayOffset +
    daysBeforeYear(calendar, date.year) +
    dayOfYear(calendar, date) -
    1;
  return ((raw % size) + size) % size;
}

function eventOccursInMonth(
  event: HistoryCalendarEvent,
  year: number,
  month: number
): boolean {
  if (event.recurrence === 'yearly') {
    return event.start.month === month && year >= event.start.year;
  }
  if (event.recurrence === 'monthly') {
    return (
      year > event.start.year ||
      (year === event.start.year && month >= event.start.month)
    );
  }
  return event.start.year === year && event.start.month === month;
}

export function calendarEventsForMonth(
  calendar: HistoryCalendar,
  year: number,
  month: number
): HistoryCalendarEvent[] {
  return [...calendar.events, ...calendar.holidays].filter((event) =>
    eventOccursInMonth(event, year, month)
  );
}

export function calendarEventsForDay(
  calendar: HistoryCalendar,
  year: number,
  month: number,
  day: number
): HistoryCalendarEvent[] {
  return calendarEventsForMonth(calendar, year, month).filter(
    (event) => event.start.day === day
  );
}

export function defaultHistoryCalendar(id: string, name = '世界历'): string {
  const months = [
    31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31
  ].map((days, index) => ({ name: `${index + 1}月`, days }));
  const value = {
    schemaVersion: 1,
    id,
    name,
    calendar: {
      months,
      weekdays: ['一', '二', '三', '四', '五', '六', '日'],
      weekdayOffset: 0,
      leap: {
        kind: 'gregorian',
        interval: '4',
        anchorYear: '0',
        additions: [{ month: 2, days: 1 }],
        patterns: [],
        overrides: {}
      }
    },
    lunar: null,
    events: [],
    holidays: []
  };
  return `${JSON.stringify(value, null, 2)}\n`;
}