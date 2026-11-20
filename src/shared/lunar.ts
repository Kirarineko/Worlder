import { Lunar, LunarYear } from 'lunar-typescript';
import { WorldCalendar, modulo } from './calendar-core';
import type {
  HistoryCalendar,
  HistoryCalendarDate,
  HistoryCalendarLunar,
  HistoryCalendarLunarDate
} from './types';

export const LUNAR_FIRST_YEAR = 1900;
export const LUNAR_LAST_YEAR = 2100;

interface LunarMonth {
  year: number;
  month: number;
  leap: boolean;
  days: number;
  start: bigint;
}

export interface LunarResult extends HistoryCalendarLunarDate {
  cyclic: boolean;
  cycleYear: number;
  cycle: bigint;
}

export interface LunarDisplay {
  dateLabel: string;
  yearLabel: string;
  shortLabel: string;
  solarTerm: string | null;
  festivals: string[];
}

let cachedMonths: LunarMonth[] | undefined;

function lunarMonths(): LunarMonth[] {
  if (cachedMonths) {
    return cachedMonths;
  }
  const result: LunarMonth[] = [];
  let start = 0n;
  for (let year = LUNAR_FIRST_YEAR; year <= LUNAR_LAST_YEAR; year += 1) {
    for (const month of LunarYear.fromYear(year).getMonthsInYear()) {
      result.push({
        year,
        month: Math.abs(month.getMonth()),
        leap: month.getMonth() < 0,
        days: month.getDayCount(),
        start
      });
      start += BigInt(month.getDayCount());
    }
  }
  cachedMonths = result;
  return result;
}

export class LunarMapping {
  private readonly data = lunarMonths();
  readonly totalDays: bigint;
  private readonly origin: bigint | null;

  constructor(
    readonly calendar: WorldCalendar,
    readonly config: HistoryCalendarLunar
  ) {
    const last = this.data.at(-1);
    if (!last) {
      throw new Error('农历数据为空');
    }
    this.totalDays = last.start + BigInt(last.days);
    this.origin = config.anchor
      ? this.lunarDay(config.anchor.lunar) - calendar.toDay(config.anchor.world)
      : null;
  }

  lunarDay(date: HistoryCalendarLunarDate): bigint {
    const month = this.data.find(
      (item) =>
        item.year === date.year &&
        item.month === date.month &&
        item.leap === date.leap
    );
    if (!month || date.day < 1 || date.day > month.days) {
      throw new Error(
        `农历基准须为 ${LUNAR_FIRST_YEAR} 到 ${LUNAR_LAST_YEAR} 年间存在的日期, 请检查闰月和天数`
      );
    }
    return month.start + BigInt(date.day - 1);
  }

  at(date: HistoryCalendarDate): LunarResult | null {
    return this.atDay(this.calendar.toDay(date));
  }

  atDay(day: bigint): LunarResult | null {
    if (this.origin === null) {
      return null;
    }
    const raw = day + this.origin;
    const cyclic = raw < 0n || raw >= this.totalDays;
    if (cyclic && !this.config.cyclic) {
      return null;
    }
    const index = cyclic ? modulo(raw, this.totalDays) : raw;
    let low = 0;
    let high = this.data.length;
    while (low + 1 < high) {
      const middle = Math.floor((low + high) / 2);
      if ((this.data[middle]?.start ?? 0n) <= index) {
        low = middle;
      } else {
        high = middle;
      }
    }
    const month = this.data[low];
    if (!month) {
      throw new Error('农历日序号无效');
    }
    return {
      year: month.year,
      month: month.month,
      day: Number(index - month.start) + 1,
      leap: month.leap,
      cyclic,
      cycleYear: month.year - LUNAR_FIRST_YEAR + 1,
      cycle: (raw - index) / this.totalDays
    };
  }

  describe(date: HistoryCalendarDate): LunarDisplay | null {
    const value = this.at(date);
    if (!value) {
      return null;
    }
    const lunar = Lunar.fromYmd(
      value.year,
      value.leap ? -value.month : value.month,
      value.day
    );
    const shortLabel = `${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`;
    const yearLabel = `${lunar.getYearInGanZhi()}年${shortLabel}`;
    return {
      dateLabel: value.cyclic
        ? `循环农历 · 第${value.cycleYear}年 · ${yearLabel}`
        : yearLabel,
      yearLabel,
      shortLabel,
      solarTerm: lunar.getJieQi() || null,
      festivals: [
        ...new Set([...lunar.getFestivals(), ...lunar.getOtherFestivals()])
      ]
    };
  }

  label(date: HistoryCalendarDate): string {
    return this.describe(date)?.dateLabel ?? '';
  }

  holidaysBetween(
    from: bigint,
    to: bigint,
    month: number,
    day: number,
    repeatLeap: boolean,
    invalid: 'skip' | 'roll-forward'
  ): bigint[] {
    if (this.origin === null) {
      return [];
    }
    const result: bigint[] = [];
    const cycleStart = this.config.cyclic
      ? (from + this.origin - modulo(from + this.origin, this.totalDays)) /
          this.totalDays -
        1n
      : 0n;
    const cycleEnd = this.config.cyclic
      ? (to + this.origin - modulo(to + this.origin, this.totalDays)) /
        this.totalDays
      : 0n;
    if (cycleEnd - cycleStart > 4n) {
      throw new Error('当前节日查询跨度过大, 请缩小显示范围');
    }
    for (let cycle = cycleStart; cycle <= cycleEnd; cycle += 1n) {
      for (const item of this.data) {
        if (
          item.month !== month ||
          (item.leap && !repeatLeap) ||
          (day > item.days && invalid === 'skip')
        ) {
          continue;
        }
        const sample = item.start + BigInt(day - 1);
        const raw = sample + cycle * this.totalDays;
        if (!this.config.cyclic && (raw < 0n || raw >= this.totalDays)) {
          continue;
        }
        const worldDay = raw - this.origin;
        if (worldDay >= from && worldDay <= to) {
          result.push(worldDay);
        }
      }
    }
    return result;
  }
}

const mappingCache = new WeakMap<
  HistoryCalendar,
  { mapping: LunarMapping | null; error: string | null }
>();

export function lunarMappingFor(calendar: HistoryCalendar): {
  mapping: LunarMapping | null;
  error: string | null;
} {
  const cached = mappingCache.get(calendar);
  if (cached) {
    return cached;
  }
  let value: { mapping: LunarMapping | null; error: string | null };
  try {
    const world = new WorldCalendar(calendar);
    value = {
      mapping: new LunarMapping(world, calendar.lunar),
      error: null
    };
  } catch (error) {
    value = {
      mapping: null,
      error: error instanceof Error ? error.message : String(error)
    };
  }
  mappingCache.set(calendar, value);
  return value;
}