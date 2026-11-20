import { describe, expect, it } from 'vitest';
import {
  calendarDayLabels,
  calendarEventsForMonth,
  calendarOccurrencesByDay,
  daysInMonth,
  daysInYear,
  isLeapYear,
  parseHistoryCalendar,
  serializeHistoryCalendar,
  validateHistoryCalendar,
  weekdayIndex,
  worldCalendarFor
} from '../src/shared/history';
import type { HistoryCalendar } from '../src/shared/types';

function parse(value: unknown): HistoryCalendar {
  const parsed = parseHistoryCalendar(JSON.stringify(value));
  if (!parsed.calendar) {
    throw new Error(parsed.error ?? 'calendar was not parsed');
  }
  return parsed.calendar;
}

function simpleCalendar(overrides: Record<string, unknown> = {}): HistoryCalendar {
  return parse({
    schemaVersion: 1,
    id: 'cal-1',
    name: '测试历',
    calendar: {
      months: Array.from({ length: 12 }, (_, index) => ({
        name: `${index + 1}月`,
        days: 30
      })),
      weekdays: ['一', '二', '三', '四', '五', '六', '日'],
      weekdayOffset: 0,
      leap: {
        kind: 'none',
        interval: '4',
        anchorYear: '0',
        additions: [],
        patterns: [],
        overrides: {}
      },
      ...(overrides.calendar as object)
    },
    lunar: overrides.lunar ?? { anchor: null, cyclic: false },
    events: overrides.events ?? [],
    holidays: overrides.holidays ?? []
  });
}

const daterFixture = {
  schemaVersion: 1,
  id: 'cal-1',
  name: '承明历',
  custom: 'keep-root',
  calendar: {
    months: Array.from({ length: 12 }, (_, index) => ({
      name: `${index + 1}月`,
      days: 30
    })),
    weekdays: ['一', '二', '三', '四', '五', '六', '日'],
    weekdayOffset: 5,
    note: 'keep-calendar',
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
    anchor: {
      world: { year: '81', month: 9, day: 27 },
      lunar: { year: 2027, month: 8, day: 15, leap: false }
    },
    cyclic: true
  },
  events: [
    {
      id: 'event-1',
      title: '中秋宴',
      note: '一年一次',
      color: '#8b5cf6',
      start: { year: '81', month: 9, day: 27 },
      end: { year: '81', month: 9, day: 27 },
      allDay: true,
      startTime: '00:00',
      endTime: '23:59',
      recurrence: {
        frequency: 'yearly',
        interval: 1,
        invalidDate: 'skip',
        until: null
      },
      exceptions: [],
      custom: 'keep-event'
    }
  ],
  holidays: [
    {
      id: 'holiday-1',
      title: '赏月',
      note: '',
      color: '#f59e0b',
      kind: 'lunar',
      month: 8,
      day: 15,
      repeatLeap: false,
      invalidDate: 'skip',
      custom: 'keep-holiday'
    }
  ]
};

describe('Dater calendar compatibility', () => {
  it('parses full Dater data and keeps unknown fields', () => {
    const calendar = parse(daterFixture);
    expect(calendar.id).toBe('cal-1');
    expect(calendar.weekdayOffset).toBe(5);
    expect(calendar.leap.kind).toBe('gregorian');
    expect(calendar.lunar.anchor?.lunar).toEqual({
      year: 2027,
      month: 8,
      day: 15,
      leap: false
    });
    expect(calendar.events[0]).toMatchObject({
      id: 'event-1',
      title: '中秋宴',
      recurrence: { frequency: 'yearly', interval: 1 }
    });
    expect(calendar.holidays[0]).toMatchObject({
      id: 'holiday-1',
      title: '赏月',
      kind: 'lunar',
      month: 8,
      day: 15
    });

    const serialized = serializeHistoryCalendar(calendar);
    const raw = JSON.parse(serialized) as Record<string, unknown>;
    expect(raw.custom).toBe('keep-root');
    expect((raw.calendar as Record<string, unknown>).note).toBe('keep-calendar');
    expect((raw.events as Array<Record<string, unknown>>)[0]?.custom).toBe('keep-event');
    expect((raw.holidays as Array<Record<string, unknown>>)[0]?.custom).toBe(
      'keep-holiday'
    );

    const roundTrip = parse(raw);
    expect(roundTrip.id).toBe('cal-1');
    expect(roundTrip.lunar.anchor?.lunar.year).toBe(2027);
    expect(roundTrip.events[0]?.id).toBe('event-1');
    expect(roundTrip.holidays[0]?.kind).toBe('lunar');
  });

  it('maps anchored lunar dates and recognises lunar festivals', () => {
    const calendar = parse(daterFixture);
    const labels = calendarDayLabels(calendar, { year: 81, month: 9, day: 27 });
    expect(labels.lunar).toBe('丁未年八月十五');
    expect(labels.lunarFull).toBe('丁未年八月十五');
    expect(labels.festival).toContain('赏月');
    expect(labels.festival).toContain('中秋节');
  });

  it('shows solar terms through the mapped real lunar date', () => {
    const calendar = parse(daterFixture);
    expect(calendarDayLabels(calendar, { year: 81, month: 10, day: 5 }).festival).toBe(
      '秋分'
    );
  });

  it('supports cyclic lunar mapping outside 1900 to 2100', () => {
    const calendar = parse(daterFixture);
    const cyclic = calendarDayLabels(calendar, { year: 900, month: 1, day: 1 });
    expect(cyclic.lunarFull.startsWith('循环农历')).toBe(true);
    expect(cyclic.lunar.length).toBeGreaterThan(0);

    const fixed = parse({
      ...daterFixture,
      lunar: { ...daterFixture.lunar, cyclic: false }
    });
    const outside = calendarDayLabels(fixed, { year: 900, month: 1, day: 1 });
    expect(outside.lunarFull).toBe('');

    const negative = calendarDayLabels(calendar, { year: -5000, month: 1, day: 1 });
    expect(negative.lunarFull.startsWith('循环农历')).toBe(true);
  });

  it('reports invalid lunar anchors', () => {
    const calendar = parse(daterFixture);
    calendar.lunar.anchor = {
      world: { year: 81, month: 9, day: 27 },
      lunar: { year: 1800, month: 8, day: 15, leap: false }
    };
    expect(validateHistoryCalendar(calendar).join('\n')).toContain('农历基准无效');
  });

  it('keeps leap month labels in the lunar anchor', () => {
    const calendar = parse({
      ...daterFixture,
      lunar: {
        anchor: {
          world: { year: '0', month: 1, day: 1 },
          lunar: { year: 2023, month: 2, day: 1, leap: true }
        },
        cyclic: false
      },
      holidays: []
    });
    const labels = calendarDayLabels(calendar, { year: 0, month: 1, day: 1 });
    expect(labels.lunar).toContain('闰二月');
    expect(labels.lunarFull).toContain('闰二月');
  });
});

describe('calendar arithmetic', () => {
  it('handles gregorian leap years with additions', () => {
    const calendar = simpleCalendar({
      calendar: {
        months: [
          { name: '1月', days: 31 },
          { name: '2月', days: 28 },
          { name: '3月', days: 31 }
        ],
        leap: {
          kind: 'gregorian',
          interval: '4',
          anchorYear: '0',
          additions: [{ month: 2, days: 1 }],
          patterns: [],
          overrides: {}
        }
      }
    });
    expect(daysInMonth(calendar, 3, 2)).toBe(28);
    expect(daysInMonth(calendar, 4, 2)).toBe(29);
    expect(daysInMonth(calendar, 100, 2)).toBe(28);
    expect(daysInMonth(calendar, 400, 2)).toBe(29);
  });

  it('handles fixed intervals, regex rules and overrides', () => {
    const fixed = simpleCalendar({
      calendar: {
        months: [{ name: '一月', days: 30 }],
        leap: {
          kind: 'interval',
          interval: '5',
          anchorYear: '0',
          additions: [{ month: 1, days: 1 }],
          patterns: [],
          overrides: {}
        }
      }
    });
    expect(isLeapYear(fixed, 0)).toBe(true);
    expect(isLeapYear(fixed, 5)).toBe(true);
    expect(isLeapYear(fixed, 3)).toBe(false);
    expect(daysInYear(fixed, 0)).toBe(31);
    expect(daysInYear(fixed, 1)).toBe(30);

    const regex = simpleCalendar({
      calendar: {
        months: [{ name: '一月', days: 30 }],
        leap: {
          kind: 'none',
          interval: '1',
          anchorYear: '0',
          additions: [{ month: 1, days: 1 }],
          patterns: ['^(1|2)$'],
          overrides: {}
        }
      }
    });
    expect(isLeapYear(regex, 1)).toBe(true);
    expect(isLeapYear(regex, 2)).toBe(true);
    expect(isLeapYear(regex, 3)).toBe(false);
    expect(daysInYear(regex, 2)).toBe(31);

    const overridden = simpleCalendar({
      calendar: {
        months: [{ name: '一月', days: 30 }],
        leap: {
          kind: 'none',
          interval: '1',
          anchorYear: '0',
          additions: [{ month: 1, days: 1 }],
          patterns: [],
          overrides: { '3': true }
        }
      }
    });
    expect(isLeapYear(overridden, 3)).toBe(true);
    expect(daysInYear(overridden, 3)).toBe(31);
  });

  it('keeps weekdays continuous across year zero and negative years', () => {
    const calendar = simpleCalendar();
    expect(weekdayIndex(calendar, { year: 0, month: 1, day: 1 })).toBe(0);
    expect(weekdayIndex(calendar, { year: 0, month: 1, day: 2 })).toBe(1);
    expect(weekdayIndex(calendar, { year: -1, month: 12, day: 30 })).toBe(6);
    const world = worldCalendarFor(calendar);
    const negative = world.toDay({ year: -1, month: 12, day: 30 });
    expect(Number(((negative % 7n) + 7n) % 7n)).toBe(6);
  });

  it('round-trips dates across leap rules and negative years', () => {
    const calendar = simpleCalendar({
      calendar: {
        months: [
          { name: '一月', days: 31 },
          { name: '二月', days: 28 },
          { name: '三月', days: 31 }
        ],
        leap: {
          kind: 'gregorian',
          interval: '4',
          anchorYear: '0',
          additions: [{ month: 2, days: 1 }],
          patterns: ['^\\d*7$'],
          overrides: { '3': true }
        }
      }
    });
    const world = worldCalendarFor(calendar);
    for (const year of [-400, -7, -1, 0, 1, 4, 100, 400, 777]) {
      for (let month = 1; month <= 3; month += 1) {
        const days = daysInMonth(calendar, year, month);
        for (const day of [1, Math.max(1, Math.floor(days / 2)), days]) {
          const date = { year, month, day };
          expect(world.fromDay(world.toDay(date))).toEqual(date);
        }
      }
    }
  });
});

describe('calendar events and holidays', () => {
  it('expands monthly recurrence with interval and until', () => {
    const calendar = simpleCalendar({
      events: [
        {
          id: 'event-1',
          title: '月度会议',
          note: '',
          color: '#8b5cf6',
          start: { year: '1', month: 1, day: 5 },
          end: { year: '1', month: 1, day: 5 },
          allDay: true,
          startTime: '00:00',
          endTime: '23:59',
          recurrence: {
            frequency: 'monthly',
            interval: 2,
            invalidDate: 'skip',
            until: { year: '1', month: 5, day: 1 }
          },
          exceptions: []
        }
      ]
    });
    expect(calendarEventsForMonth(calendar, 1, 1)).toHaveLength(1);
    expect(calendarEventsForMonth(calendar, 1, 2)).toHaveLength(0);
    expect(calendarEventsForMonth(calendar, 1, 3)).toHaveLength(1);
    expect(calendarEventsForMonth(calendar, 1, 5)).toHaveLength(0);
  });

  it('maps multi-day events to every day they cover', () => {
    const calendar = simpleCalendar({
      events: [
        {
          id: 'event-1',
          title: '长事件',
          note: '',
          color: '#8b5cf6',
          start: { year: '1', month: 1, day: 28 },
          end: { year: '1', month: 2, day: 2 },
          allDay: true,
          startTime: '00:00',
          endTime: '23:59',
          recurrence: {
            frequency: 'none',
            interval: 1,
            invalidDate: 'skip',
            until: null
          },
          exceptions: []
        }
      ]
    });
    const january = calendarOccurrencesByDay(calendar, 1, 1);
    expect(january.get(27)).toBeUndefined();
    expect(january.get(28)).toHaveLength(1);
    expect(january.get(30)).toHaveLength(1);
    const february = calendarOccurrencesByDay(calendar, 1, 2);
    expect(february.get(1)).toHaveLength(1);
    expect(february.get(2)).toHaveLength(1);
    expect(february.get(3)).toBeUndefined();
  });

  it('skips or rolls forward invalid yearly dates', () => {
    const base = {
      id: 'event-1',
      title: '闰日日程',
      note: '',
      color: '#8b5cf6',
      start: { year: '4', month: 2, day: 30 },
      end: { year: '4', month: 2, day: 30 },
      allDay: true,
      startTime: '00:00',
      endTime: '23:59',
      recurrence: {
        frequency: 'yearly',
        interval: 1,
        invalidDate: 'skip',
        until: null
      },
      exceptions: []
    };
    const skip = simpleCalendar({
      calendar: {
        months: [
          { name: '一月', days: 31 },
          { name: '二月', days: 29 },
          { name: '三月', days: 30 }
        ],
        leap: {
          kind: 'gregorian',
          interval: '4',
          anchorYear: '0',
          additions: [{ month: 2, days: 1 }],
          patterns: [],
          overrides: {}
        }
      },
      events: [base]
    });
    expect(calendarEventsForMonth(skip, 5, 2)).toHaveLength(0);
    const roll = simpleCalendar({
      calendar: {
        months: [
          { name: '一月', days: 31 },
          { name: '二月', days: 29 },
          { name: '三月', days: 30 }
        ],
        leap: {
          kind: 'gregorian',
          interval: '4',
          anchorYear: '0',
          additions: [{ month: 2, days: 1 }],
          patterns: [],
          overrides: {}
        }
      },
      events: [
        {
          ...base,
          recurrence: { ...base.recurrence, invalidDate: 'roll-forward' }
        }
      ]
    });
    expect(calendarEventsForMonth(roll, 5, 3)[0]?.title).toBe('闰日日程');
  });

  it('applies exceptions to a single event', () => {
    const calendar = simpleCalendar({
      events: [
        {
          id: 'event-1',
          title: '原日程',
          note: '',
          color: '#8b5cf6',
          start: { year: '1', month: 1, day: 5 },
          end: { year: '1', month: 1, day: 5 },
          allDay: true,
          startTime: '00:00',
          endTime: '23:59',
          recurrence: {
            frequency: 'none',
            interval: 1,
            invalidDate: 'skip',
            until: null
          },
          exceptions: [
            {
              key: '0',
              replacement: {
                title: '改期日程',
                note: '',
                color: '#8b5cf6',
                start: { year: '1', month: 1, day: 6 },
                end: { year: '1', month: 1, day: 6 },
                allDay: true,
                startTime: '00:00',
                endTime: '23:59'
              }
            }
          ]
        }
      ]
    });
    expect(calendarEventsForMonth(calendar, 1, 1)[0]?.title).toBe('改期日程');
  });

  it('expands fixed and lunar holidays', () => {
    const calendar = parse({
      ...daterFixture,
      holidays: [
        {
          id: 'holiday-1',
          title: '赏月',
          note: '',
          color: '#f59e0b',
          kind: 'lunar',
          month: 8,
          day: 15,
          repeatLeap: false,
          invalidDate: 'skip'
        },
        {
          id: 'holiday-2',
          title: '月末',
          note: '',
          color: '#f59e0b',
          kind: 'fixed',
          month: 2,
          day: 31,
          repeatLeap: false,
          invalidDate: 'roll-forward'
        }
      ]
    });
    const september = calendarOccurrencesByDay(calendar, 81, 9);
    expect(september.get(27)?.some((item) => item.title === '赏月')).toBe(true);
    const march = calendarOccurrencesByDay(calendar, 81, 3);
    expect(march.get(1)?.some((item) => item.title === '月末')).toBe(true);
  });

  it('previews events invalidated by a calendar change', () => {
    const calendar = parse(daterFixture);
    calendar.months[8] = { ...calendar.months[8], days: 10 } as {
      name: string;
      days: number;
    };
    const errors = validateHistoryCalendar(calendar).join('\n');
    expect(errors).toContain('日程「中秋宴」');
    expect(errors).toContain('日期不存在');
  });
});