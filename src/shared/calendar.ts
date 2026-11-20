import { asNumber, asString } from './entries';
import {
  WorldCalendar,
  floorDiv,
  leapConfigKind,
  modulo,
  parseYearText,
  yearText
} from './calendar-core';
import { LunarMapping, lunarMappingFor } from './lunar';
import type {
  HistoryCalendar,
  HistoryCalendarDate,
  HistoryCalendarDetails,
  HistoryCalendarEvent,
  HistoryCalendarException,
  HistoryCalendarFrequency,
  HistoryCalendarHoliday,
  HistoryCalendarInvalidDate,
  HistoryCalendarLabels,
  HistoryCalendarLeap,
  HistoryCalendarLunar,
  HistoryCalendarOccurrence,
  HistoryCalendarRecurrence
} from './types';

const FREQUENCIES: HistoryCalendarFrequency[] = [
  'none',
  'daily',
  'weekly',
  'monthly',
  'yearly'
];

interface CalendarParseResult {
  calendar: HistoryCalendar | null;
  error: string | null;
  warnings: string[];
}

function objectOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function integer(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): number | null {
  const number = asNumber(value);
  if (number === null || !Number.isFinite(number)) {
    return null;
  }
  const result = Math.trunc(number);
  return result >= min && result <= max ? result : null;
}

function booleanOf(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') {
    return value;
  }
  if (value === 'true' || value === 1 || value === '1') {
    return true;
  }
  if (value === 'false' || value === 0 || value === '0') {
    return false;
  }
  return fallback;
}

function validColor(value: unknown): string | null {
  const text = asString(value);
  return text && /^#[0-9a-f]{3,8}$/i.test(text) ? text : null;
}

function parseCalendarDate(value: unknown): HistoryCalendarDate | null {
  const record = objectOf(value);
  if (!record) {
    return null;
  }
  const yearTextValue = asString(record.year);
  const month = integer(record.month, 1, 128);
  const day = integer(record.day, 1, 1_000_000_000);
  if (yearTextValue === null || month === null || day === null) {
    return null;
  }
  try {
    return {
      year: parseYearText(yearTextValue),
      month,
      day
    };
  } catch {
    return null;
  }
}

function parseDetails(value: unknown): HistoryCalendarDetails | null {
  const record = objectOf(value);
  if (!record) {
    return null;
  }
  const start = parseCalendarDate(record.start);
  if (!start) {
    return null;
  }
  return {
    title: asString(record.title) ?? '未命名日程',
    note: asString(record.note) ?? '',
    color: validColor(record.color),
    start,
    end: parseCalendarDate(record.end) ?? start,
    allDay: record.allDay !== false,
    startTime: asString(record.startTime) ?? '00:00',
    endTime: asString(record.endTime) ?? '23:59'
  };
}

function parseRecurrence(value: unknown): HistoryCalendarRecurrence {
  const record = objectOf(value);
  const text =
    typeof value === 'string'
      ? value
      : record
        ? asString(record.frequency)
        : null;
  const frequency =
    text && FREQUENCIES.includes(text as HistoryCalendarFrequency)
      ? (text as HistoryCalendarFrequency)
      : 'none';
  return {
    frequency,
    interval: Math.max(1, integer(record?.interval, 1, 1_000_000) ?? 1),
    invalidDate:
      asString(record?.invalidDate) === 'roll-forward' ? 'roll-forward' : 'skip',
    until: parseCalendarDate(record?.until)
  };
}

function parseExceptions(value: unknown): HistoryCalendarException[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const result: HistoryCalendarException[] = [];
  for (const item of value) {
    const record = objectOf(item);
    const key = asString(record?.key);
    if (!key || !/^(?:0|[1-9]\d*)$/.test(key)) {
      continue;
    }
    result.push({
      key,
      replacement: record?.replacement
        ? parseDetails(record.replacement)
        : null
    });
  }
  return result;
}

function parseEvent(value: unknown, index: number): HistoryCalendarEvent | null {
  const details = parseDetails(value);
  if (!details) {
    return null;
  }
  const record = value as Record<string, unknown>;
  return {
    ...details,
    id: asString(record.id) ?? `event-${index + 1}`,
    recurrence: parseRecurrence(record.recurrence),
    exceptions: parseExceptions(record.exceptions),
    raw: record
  };
}

function parseHoliday(value: unknown, index: number): HistoryCalendarHoliday | null {
  const record = objectOf(value);
  if (!record) {
    return null;
  }
  const kindText = asString(record.kind);
  let kind: 'fixed' | 'lunar' =
    kindText === 'lunar' ? 'lunar' : 'fixed';
  let month = integer(record.month, 1, 128);
  let day = integer(record.day, 1, 1_000_000_000);
  if (month === null || day === null) {
    const start = parseCalendarDate(record.start);
    if (!start) {
      return null;
    }
    kind = 'fixed';
    month = start.month;
    day = start.day;
  }
  return {
    id: asString(record.id) ?? `holiday-${index + 1}`,
    title: asString(record.title) ?? '未命名节日',
    note: asString(record.note) ?? '',
    color: validColor(record.color),
    kind,
    month,
    day,
    repeatLeap: booleanOf(record.repeatLeap),
    invalidDate:
      asString(record.invalidDate) === 'roll-forward' ? 'roll-forward' : 'skip',
    raw: record
  };
}

export function parseHistoryCalendar(text: string): CalendarParseResult {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch (error) {
    return {
      calendar: null,
      error: error instanceof Error ? error.message : 'date.json 不是有效的 JSON',
      warnings: []
    };
  }
  const root = objectOf(value);
  if (!root) {
    return {
      calendar: null,
      error: 'date.json 必须是一个对象',
      warnings: []
    };
  }
  const calendarPart = objectOf(root.calendar) ?? root;
  const rawMonths = Array.isArray(calendarPart.months) ? calendarPart.months : [];
  const months: HistoryCalendar['months'] = [];
  for (const item of rawMonths) {
    const record = objectOf(item);
    const days = integer(record?.days, 1, 1_000_000_000);
    if (!record || days === null) {
      continue;
    }
    months.push({
      name: asString(record.name) ?? `${months.length + 1}月`,
      days
    });
  }
  if (months.length === 0) {
    return {
      calendar: null,
      error: 'date.json 缺少有效的月份定义',
      warnings: []
    };
  }

  const weekdays = Array.isArray(calendarPart.weekdays)
    ? calendarPart.weekdays
        .map((item) => asString(item))
        .filter((item): item is string => item !== null)
    : [];
  const rawLeap = objectOf(calendarPart.leap) ?? {};
  const additions = Array.isArray(rawLeap.additions)
    ? rawLeap.additions
        .map((item) => {
          const record = objectOf(item);
          const month = integer(record?.month, 1, 128);
          const days = integer(record?.days, 1, 1_000_000_000);
          return month === null || days === null ? null : { month, days };
        })
        .filter((item): item is { month: number; days: number } => item !== null)
    : [];
  const patterns = Array.isArray(rawLeap.patterns)
    ? rawLeap.patterns
        .map((item) => asString(item))
        .filter((item): item is string => item !== null)
    : [];
  const overrides: Record<string, boolean> = {};
  const rawOverrides = objectOf(rawLeap.overrides) ?? {};
  for (const [key, item] of Object.entries(rawOverrides)) {
    if (/^-?(?:0|[1-9]\d*)$/.test(key)) {
      overrides[key] = booleanOf(item);
    }
  }
  const leap: HistoryCalendarLeap = {
    kind: leapConfigKind(rawLeap.kind),
    interval: Math.max(1, integer(rawLeap.interval, 1, 1_000_000) ?? 4),
    anchorYear: integer(rawLeap.anchorYear, -Number.MAX_SAFE_INTEGER) ?? 0,
    additions,
    patterns,
    overrides
  };

  const rawLunar = objectOf(root.lunar);
  let lunar: HistoryCalendarLunar = { anchor: null, cyclic: false };
  if (rawLunar) {
    const anchorRecord = objectOf(rawLunar.anchor);
    const world = parseCalendarDate(anchorRecord?.world);
    const lunarRecord = objectOf(anchorRecord?.lunar);
    const lunarYear = integer(lunarRecord?.year, 1900, 2100);
    const lunarMonth = integer(lunarRecord?.month, 1, 12);
    const lunarDay = integer(lunarRecord?.day, 1, 30);
    if (world && lunarYear !== null && lunarMonth !== null && lunarDay !== null) {
      lunar = {
        anchor: {
          world,
          lunar: {
            year: lunarYear,
            month: lunarMonth,
            day: lunarDay,
            leap: booleanOf(lunarRecord?.leap)
          }
        },
        cyclic: booleanOf(rawLunar.cyclic)
      };
    } else {
      lunar = { anchor: null, cyclic: booleanOf(rawLunar.cyclic) };
    }
  }

  const events = Array.isArray(root.events)
    ? root.events
        .map((item, index) => parseEvent(item, index))
        .filter((item): item is HistoryCalendarEvent => item !== null)
    : [];
  const holidays = Array.isArray(root.holidays)
    ? root.holidays
        .map((item, index) => parseHoliday(item, index))
        .filter((item): item is HistoryCalendarHoliday => item !== null)
    : [];

  const calendar: HistoryCalendar = {
    schemaVersion: integer(root.schemaVersion, 1) ?? 1,
    id: asString(root.id) ?? '',
    name: asString(root.name) ?? '未命名历法',
    months,
    weekdays: weekdays.length > 0 ? weekdays : ['一', '二', '三', '四', '五', '六', '日'],
    weekdayOffset: integer(calendarPart.weekdayOffset, 0, 63) ?? 5,
    leap,
    lunar,
    events,
    holidays,
    raw: root
  };

  const warnings = validateHistoryCalendar(calendar);
  let error: string | null = null;
  try {
    new WorldCalendar(calendar);
  } catch (calendarError) {
    error = calendarError instanceof Error ? calendarError.message : String(calendarError);
  }
  return { calendar, error, warnings };
}

function dateToRaw(date: HistoryCalendarDate): Record<string, unknown> {
  return {
    year: yearText(date.year),
    month: date.month,
    day: date.day
  };
}

function detailsToRaw(details: HistoryCalendarDetails): Record<string, unknown> {
  return {
    title: details.title,
    note: details.note,
    color: details.color ?? '#8b5cf6',
    start: dateToRaw(details.start),
    end: dateToRaw(details.end),
    allDay: details.allDay,
    startTime: details.startTime,
    endTime: details.endTime
  };
}

function eventToRaw(event: HistoryCalendarEvent): Record<string, unknown> {
  const raw = event.raw ?? {};
  const rawRecurrence = objectOf(raw.recurrence) ?? {};
  return {
    ...raw,
    ...detailsToRaw(event),
    id: event.id,
    recurrence: {
      ...rawRecurrence,
      frequency: event.recurrence.frequency,
      interval: event.recurrence.interval,
      invalidDate: event.recurrence.invalidDate,
      until: event.recurrence.until ? dateToRaw(event.recurrence.until) : null
    },
    exceptions: event.exceptions.map((exception) => ({
      key: exception.key,
      replacement: exception.replacement
        ? detailsToRaw(exception.replacement)
        : null
    }))
  };
}

function holidayToRaw(holiday: HistoryCalendarHoliday): Record<string, unknown> {
  return {
    ...(holiday.raw ?? {}),
    id: holiday.id,
    title: holiday.title,
    note: holiday.note,
    color: holiday.color ?? '#8b5cf6',
    kind: holiday.kind,
    month: holiday.month,
    day: holiday.day,
    repeatLeap: holiday.repeatLeap,
    invalidDate: holiday.invalidDate
  };
}

export function serializeHistoryCalendar(calendar: HistoryCalendar): string {
  const raw = calendar.raw ?? {};
  const rawCalendar = objectOf(raw.calendar) ?? {};
  const rawLeap = objectOf(rawCalendar.leap) ?? {};
  const rawLunar = objectOf(raw.lunar) ?? {};
  const rawAnchor = objectOf(rawLunar.anchor) ?? {};
  const value = {
    ...raw,
    schemaVersion: 1,
    id: calendar.id,
    name: calendar.name,
    calendar: {
      ...rawCalendar,
      months: calendar.months.map((month) => ({
        name: month.name,
        days: month.days
      })),
      weekdays: [...calendar.weekdays],
      weekdayOffset: calendar.weekdayOffset,
      leap: {
        ...rawLeap,
        kind: calendar.leap.kind,
        interval: yearText(calendar.leap.interval),
        anchorYear: yearText(calendar.leap.anchorYear),
        additions: calendar.leap.additions.map((addition) => ({
          month: addition.month,
          days: addition.days
        })),
        patterns: [...calendar.leap.patterns],
        overrides: { ...calendar.leap.overrides }
      }
    },
    lunar: {
      ...rawLunar,
      anchor: calendar.lunar.anchor
        ? {
            ...rawAnchor,
            world: dateToRaw(calendar.lunar.anchor.world),
            lunar: {
              year: calendar.lunar.anchor.lunar.year,
              month: calendar.lunar.anchor.lunar.month,
              day: calendar.lunar.anchor.lunar.day,
              leap: calendar.lunar.anchor.lunar.leap
            }
          }
        : null,
      cyclic: calendar.lunar.cyclic
    },
    events: calendar.events.map((event) => eventToRaw(event)),
    holidays: calendar.holidays.map((holiday) => holidayToRaw(holiday))
  };
  return `${JSON.stringify(value, null, 2)}\n`;
}

function validateDetails(
  details: HistoryCalendarDetails,
  world: WorldCalendar,
  label: string
): string[] {
  const errors: string[] = [];
  if (!details.title.trim()) {
    errors.push(`${label}: 标题不能为空`);
  }
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(details.startTime)) {
    errors.push(`${label}: 开始时间格式应为 HH:MM`);
  }
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(details.endTime)) {
    errors.push(`${label}: 结束时间格式应为 HH:MM`);
  }
  let start: bigint | null = null;
  let end: bigint | null = null;
  try {
    start = world.toDay(details.start);
  } catch (error) {
    errors.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
  }
  try {
    end = world.toDay(details.end);
  } catch (error) {
    errors.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (start !== null && end !== null) {
    if (end < start) {
      errors.push(`${label}: 结束日期不能早于开始日期`);
    } else if (!details.allDay && end === start && details.endTime <= details.startTime) {
      errors.push(`${label}: 结束时间须晚于开始时间`);
    }
  }
  if (details.color && !/^#[0-9a-f]{6}$/i.test(details.color)) {
    errors.push(`${label}: 颜色格式应为 #RRGGBB`);
  }
  return errors;
}

export function validateHistoryCalendar(calendar: HistoryCalendar): string[] {
  const errors: string[] = [];
  if (!calendar.name.trim()) {
    errors.push('历法名称不能为空');
  }
  if (calendar.months.length < 1 || calendar.months.length > 128) {
    errors.push('月份数量须为 1 到 128');
  }
  for (const [index, month] of calendar.months.entries()) {
    if (!month.name.trim()) {
      errors.push(`第 ${index + 1} 个月的名称不能为空`);
    }
    if (!Number.isSafeInteger(month.days) || month.days < 1 || month.days > 1_000_000_000) {
      errors.push(`第 ${index + 1} 个月的天数无效`);
    }
  }
  if (calendar.weekdays.length < 1 || calendar.weekdays.length > 64) {
    errors.push('星期数量须为 1 到 64');
  }
  for (const [index, weekday] of calendar.weekdays.entries()) {
    if (!weekday.trim()) {
      errors.push(`第 ${index + 1} 个星期名称不能为空`);
    }
  }
  if (
    !Number.isSafeInteger(calendar.weekdayOffset) ||
    calendar.weekdayOffset < 0 ||
    calendar.weekdayOffset >= Math.max(1, calendar.weekdays.length)
  ) {
    errors.push('星期基准超出星期数量');
  }
  if (!['gregorian', 'interval', 'none'].includes(calendar.leap.kind)) {
    errors.push('闰年规则无效');
  }
  if (calendar.leap.kind === 'interval' && calendar.leap.interval < 1) {
    errors.push('闰年间隔须大于 0');
  }
  if (!Number.isSafeInteger(calendar.leap.anchorYear)) {
    errors.push('闰年基准年份无效');
  }
  const additionMonths = new Set<number>();
  for (const addition of calendar.leap.additions) {
    if (
      addition.month < 1 ||
      addition.month > calendar.months.length ||
      additionMonths.has(addition.month)
    ) {
      errors.push('闰日月份不存在或重复');
      break;
    }
    additionMonths.add(addition.month);
    if (!Number.isSafeInteger(addition.days) || addition.days < 1) {
      errors.push('闰日天数须为正整数');
      break;
    }
  }
  if (calendar.leap.patterns.length > 8) {
    errors.push('最多设置 8 条正则闰年规则');
  }
  if (calendar.leap.patterns.some((pattern) => !pattern.trim())) {
    errors.push('闰年正则为空');
  }
  const overrideKeys = Object.keys(calendar.leap.overrides);
  if (overrideKeys.length > 10000) {
    errors.push('单年覆盖最多 10000 项');
  }
  for (const key of overrideKeys) {
    if (!/^(?:0|-?[1-9]\d*)$/.test(key) || !Number.isSafeInteger(Number(key))) {
      errors.push(`单年覆盖年份无效: ${key}`);
      break;
    }
  }

  let world: WorldCalendar | null = null;
  try {
    world = new WorldCalendar(calendar);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  if (calendar.lunar.anchor) {
    try {
      if (!world) {
        throw new Error('历法配置无效');
      }
      new LunarMapping(world, calendar.lunar);
    } catch (error) {
      errors.push(
        `农历基准无效: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  }

  const ids = new Set<string>();
  for (const item of [...calendar.events, ...calendar.holidays]) {
    if (!item.id) {
      errors.push(`${item.title}: 缺少标识`);
    } else if (ids.has(item.id)) {
      errors.push(`${item.title}: 标识重复`);
    }
    ids.add(item.id);
  }

  if (world) {
    for (const event of calendar.events) {
      const label = `日程「${event.title}」`;
      errors.push(...validateDetails(event, world, label));
      if (!FREQUENCIES.includes(event.recurrence.frequency)) {
        errors.push(`${label}: 重复频率无效`);
      }
      if (event.recurrence.interval < 1) {
        errors.push(`${label}: 重复间隔须大于 0`);
      }
      if (event.recurrence.until) {
        try {
          if (world.toDay(event.recurrence.until) < world.toDay(event.start)) {
            errors.push(`${label}: 重复截止日期不能早于开始日期`);
          }
        } catch (error) {
          errors.push(
            `${label}: ${error instanceof Error ? error.message : String(error)}`
          );
        }
      }
      const keys = new Set<string>();
      for (const exception of event.exceptions) {
        if (!/^(?:0|[1-9]\d*)$/.test(exception.key)) {
          errors.push(`${label}: 单次例外序号无效`);
          continue;
        }
        if (keys.has(exception.key)) {
          errors.push(`${label}: 单次例外序号重复`);
        }
        keys.add(exception.key);
        if (exception.replacement) {
          errors.push(
            ...validateDetails(exception.replacement, world, `${label} 例外 ${exception.key}`)
          );
        }
      }
    }

    for (const holiday of calendar.holidays) {
      const label = `节日「${holiday.title}」`;
      if (holiday.kind !== 'fixed' && holiday.kind !== 'lunar') {
        errors.push(`${label}: 节日类型无效`);
      }
      const maxMonth = holiday.kind === 'lunar' ? 12 : calendar.months.length;
      if (holiday.month < 1 || holiday.month > maxMonth) {
        errors.push(`${label}: 月份超出范围`);
      }
      const maxDay = holiday.kind === 'lunar' ? 30 : 1_000_000_000;
      if (holiday.day < 1 || holiday.day > maxDay) {
        errors.push(`${label}: 日期超出范围`);
      }
    }
  }

  return [...new Set(errors)];
}

const calendarCache = new WeakMap<HistoryCalendar, WorldCalendar>();

export function worldCalendarFor(calendar: HistoryCalendar): WorldCalendar {
  const cached = calendarCache.get(calendar);
  if (cached) {
    return cached;
  }
  const value = new WorldCalendar(calendar);
  calendarCache.set(calendar, value);
  return value;
}

export function isLeapYear(calendar: HistoryCalendar, year: number): boolean {
  return worldCalendarFor(calendar).isLeap(year);
}

export function daysInMonth(calendar: HistoryCalendar, year: number, month: number): number {
  return worldCalendarFor(calendar).monthDays(year, month);
}

export function daysInYear(calendar: HistoryCalendar, year: number): number {
  return Number(worldCalendarFor(calendar).yearDays(year));
}

export function daysBeforeYear(calendar: HistoryCalendar, year: number): number {
  return Number(worldCalendarFor(calendar).yearStart(year));
}

export function dayOfYear(calendar: HistoryCalendar, date: HistoryCalendarDate): number {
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
  return worldCalendarFor(calendar).weekday(date);
}

function inRange(value: bigint, from: bigint, to: bigint): boolean {
  return value >= from && value <= to;
}

function eventOccurrences(
  world: WorldCalendar,
  event: HistoryCalendarEvent,
  from: bigint,
  to: bigint
): HistoryCalendarOccurrence[] {
  const result: HistoryCalendarOccurrence[] = [];
  const origin = world.toDay(event.start);
  const duration = world.toDay(event.end) - origin;
  const recurrence = event.recurrence;
  const until = recurrence.until ? world.toDay(recurrence.until) : null;
  const interval = BigInt(recurrence.interval);
  const months = BigInt(world.config.months.length);
  const exceptions = new Map(
    event.exceptions.map((item) => [item.key, item.replacement])
  );
  const scheduled = (
    index: bigint
  ): { date: HistoryCalendarDate; day: bigint; valid: boolean } => {
    if (recurrence.frequency === 'daily' || recurrence.frequency === 'weekly') {
      const step =
        interval *
        (recurrence.frequency === 'weekly'
          ? BigInt(world.config.weekdays.length)
          : 1n);
      const day = origin + index * step;
      return { date: world.fromDay(day), day, valid: true };
    }
    const monthIndex =
      BigInt(event.start.month - 1) +
      (recurrence.frequency === 'monthly' ? index * interval : 0n);
    const year =
      BigInt(event.start.year) +
      (recurrence.frequency === 'yearly'
        ? index * interval
        : floorDiv(monthIndex, months));
    const month = Number(modulo(monthIndex, months)) + 1;
    const date = {
      year: Number(year),
      month,
      day: event.start.day
    };
    const day = world.toDay({ ...date, day: 1 }) + BigInt(date.day - 1);
    const valid = date.day <= world.monthDays(Number(year), month);
    return { date, day, valid };
  };
  const append = (details: HistoryCalendarDetails, index: string): void => {
    const start = world.toDay(details.start);
    let end = world.toDay(details.end);
    if (!details.allDay && details.endTime === '00:00') {
      end -= 1n;
    }
    if (start <= to && end >= from) {
      result.push({
        ...details,
        id: event.id,
        key: index,
        source: 'event'
      });
    }
  };
  if (recurrence.frequency === 'none') {
    const replacement = exceptions.get('0');
    if (replacement !== null) {
      append(replacement ?? event, '0');
    }
    return result;
  }
  const threshold = from - duration;
  let low: bigint;
  if (recurrence.frequency === 'daily' || recurrence.frequency === 'weekly') {
    const step =
      interval *
      (recurrence.frequency === 'weekly'
        ? BigInt(world.config.weekdays.length)
        : 1n);
    low = floorDiv(threshold - origin - 1n, step) + 1n;
  } else {
    const target = world.fromDay(threshold - BigInt(event.start.day - 1));
    const years = BigInt(target.year) - BigInt(event.start.year);
    const distance =
      recurrence.frequency === 'yearly'
        ? years
        : years * months + BigInt(target.month - event.start.month);
    low = floorDiv(distance, interval);
  }
  if (low < 0n) {
    low = 0n;
  }
  while (scheduled(low).day < threshold) {
    low += 1n;
  }
  let examined = 0;
  for (let index = low; ; index += 1n) {
    const item = scheduled(index);
    if (item.day > to || (until !== null && item.day > until)) {
      break;
    }
    examined += 1;
    if (examined > 2000) {
      throw new Error('该日程在显示范围内超过 2000 次, 请缩小范围或增大重复间隔');
    }
    const key = index.toString();
    if (
      exceptions.has(key) ||
      (!item.valid && recurrence.invalidDate === 'skip')
    ) {
      continue;
    }
    append(
      {
        ...event,
        start: item.valid ? item.date : world.fromDay(item.day),
        end: world.fromDay(item.day + duration)
      },
      key
    );
  }
  for (const exception of event.exceptions) {
    const slot = scheduled(BigInt(exception.key));
    if (
      exception.replacement &&
      (until === null || slot.day <= until)
    ) {
      append(exception.replacement, exception.key);
    }
  }
  return result;
}

function holidayOccurrences(
  world: WorldCalendar,
  lunar: LunarMapping | null,
  holiday: HistoryCalendarHoliday,
  from: bigint,
  to: bigint
): HistoryCalendarOccurrence[] {
  const result: HistoryCalendarOccurrence[] = [];
  const append = (day: bigint): void => {
    if (!inRange(day, from, to)) {
      return;
    }
    const date = world.fromDay(day);
    result.push({
      id: holiday.id,
      key: day.toString(),
      title: holiday.title,
      note: holiday.note,
      color: holiday.color,
      start: date,
      end: date,
      allDay: true,
      startTime: '00:00',
      endTime: '23:59',
      source: holiday.kind === 'lunar' ? 'lunar-holiday' : 'fixed-holiday'
    });
  };
  if (holiday.kind === 'lunar') {
    if (lunar) {
      for (const day of lunar.holidaysBetween(
        from,
        to,
        holiday.month,
        holiday.day,
        holiday.repeatLeap,
        holiday.invalidDate
      )) {
        append(day);
      }
    }
  } else {
    const offset = BigInt(holiday.day - 1);
    const first = BigInt(world.fromDay(from - offset).year) - 1n;
    const last = BigInt(world.fromDay(to - offset).year) + 1n;
    if (last - first > 2000n) {
      throw new Error('节日查询跨越过多年份, 请缩小显示范围');
    }
    for (let year = first; year <= last; year += 1n) {
      const yearNumber = Number(year);
      const days = world.monthDays(yearNumber, holiday.month);
      if (holiday.day > days && holiday.invalidDate === 'skip') {
        continue;
      }
      append(
        world.toDay({
          year: yearNumber,
          month: holiday.month,
          day: 1
        }) + offset
      );
    }
  }
  return result.sort((a, b) =>
    world.toDay(a.start) < world.toDay(b.start) ? -1 : 1
  );
}

export function calendarOccurrences(
  calendar: HistoryCalendar,
  from: bigint,
  to: bigint
): HistoryCalendarOccurrence[] {
  const world = worldCalendarFor(calendar);
  const lunar = lunarMappingFor(calendar).mapping;
  const result: HistoryCalendarOccurrence[] = [];
  for (const event of calendar.events) {
    try {
      result.push(...eventOccurrences(world, event, from, to));
    } catch {
      continue;
    }
  }
  for (const holiday of calendar.holidays) {
    try {
      result.push(...holidayOccurrences(world, lunar, holiday, from, to));
    } catch {
      continue;
    }
  }
  return result.sort((a, b) =>
    world.toDay(a.start) < world.toDay(b.start) ? -1 : 1
  );
}

export function calendarEventsForMonth(
  calendar: HistoryCalendar,
  year: number,
  month: number
): HistoryCalendarOccurrence[] {
  const world = worldCalendarFor(calendar);
  const start = world.toDay({ year, month, day: 1 });
  const end = start + BigInt(world.monthDays(year, month) - 1);
  return calendarOccurrences(calendar, start, end);
}

export function calendarEventsForDay(
  calendar: HistoryCalendar,
  year: number,
  month: number,
  day: number
): HistoryCalendarOccurrence[] {
  const world = worldCalendarFor(calendar);
  const value = world.toDay({ year, month, day });
  return calendarOccurrences(calendar, value, value);
}

export function calendarOccurrencesByDay(
  calendar: HistoryCalendar,
  year: number,
  month: number
): Map<number, HistoryCalendarOccurrence[]> {
  const world = worldCalendarFor(calendar);
  const monthStart = world.toDay({ year, month, day: 1 });
  const monthDays = world.monthDays(year, month);
  const monthEnd = monthStart + BigInt(monthDays - 1);
  const occurrences = calendarOccurrences(calendar, monthStart, monthEnd);
  const result = new Map<number, HistoryCalendarOccurrence[]>();
  for (const occurrence of occurrences) {
    const start = world.toDay(occurrence.start);
    let end = world.toDay(occurrence.end);
    if (!occurrence.allDay && occurrence.endTime === '00:00') {
      end -= 1n;
    }
    const first = start < monthStart ? monthStart : start;
    const last = end > monthEnd ? monthEnd : end;
    for (let current = first; current <= last; current += 1n) {
      const day = Number(current - monthStart) + 1;
      const list = result.get(day) ?? [];
      list.push(occurrence);
      result.set(day, list);
    }
  }
  return result;
}

export function calendarDayLabels(
  calendar: HistoryCalendar,
  date: HistoryCalendarDate
): HistoryCalendarLabels {
  const world = worldCalendarFor(calendar);
  const lunar = lunarMappingFor(calendar).mapping;
  const described = lunar?.describe(date) ?? null;
  const day = world.toDay(date);
  const holidayTitles: string[] = [];
  for (const holiday of calendar.holidays) {
    try {
      const occurrences = holidayOccurrences(
        world,
        lunar,
        holiday,
        day,
        day
      );
      if (occurrences.length > 0) {
        holidayTitles.push(holiday.title);
      }
    } catch {
      continue;
    }
  }
  const names = [...holidayTitles, ...(described?.festivals ?? [])].filter(
    (item, index, list) => item && list.indexOf(item) === index
  );
  const meaningful = names.filter(
    (item, index) =>
      !names.some(
        (other, otherIndex) =>
          otherIndex !== index && other !== item && other.includes(item)
      )
  );
  const festival = [...meaningful, described?.solarTerm ?? '']
    .filter((item, index, list) => item && list.indexOf(item) === index)
    .join(' · ');
  return {
    lunar: described?.yearLabel ?? '',
    lunarFull: described?.dateLabel ?? '',
    solarTerm: described?.solarTerm ?? '',
    festival
  };
}

export function defaultHistoryCalendar(id: string, name = '世界历'): string {
  const months = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].map(
    (days, index) => ({ name: `${index + 1}月`, days })
  );
  const value = {
    schemaVersion: 1,
    id,
    name,
    calendar: {
      months,
      weekdays: ['一', '二', '三', '四', '五', '六', '日'],
      weekdayOffset: 5,
      leap: {
        kind: 'gregorian',
        interval: '4',
        anchorYear: '0',
        additions: [{ month: 2, days: 1 }],
        patterns: [],
        overrides: {}
      }
    },
    lunar: {
      anchor: null,
      cyclic: false
    },
    events: [],
    holidays: []
  };
  return `${JSON.stringify(value, null, 2)}\n`;
}

export type { CalendarParseResult };