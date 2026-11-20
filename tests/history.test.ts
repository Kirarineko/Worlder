import { describe, expect, it } from 'vitest';
import {
  calendarDayLabels,
  calendarEventsForMonth,
  daysInMonth,
  eventDurationYears,
  filterHistoryEvents,
  formatHistoryDate,
  formatHistoryYear,
  formatHistoryYearShort,
  parseHistoryCalendar,
  parseHistoryEventDocument,
  resolveHistoryEventParents,
  weekdayIndex,
  type HistoryFilterState
} from '../src/shared/history';
import type { HistoryEvent } from '../src/shared/types';

const EMPTY_FILTERS: HistoryFilterState = {
  types: [],
  countries: [],
  location: '',
  startMin: null,
  startMax: null,
  durationMin: null,
  durationMax: null
};

function parseLegacy(relativePath: string, title: string, summary = ''): HistoryEvent {
  const event = parseHistoryEventDocument({
    sectionPath: 'history',
    relativePath,
    content: `# ${title}\n\n> ${summary}\n\n正文。\n`
  });
  if (!event) {
    throw new Error('event was not parsed');
  }
  return event;
}

describe('history event parsing', () => {
  it('parses legacy file names and era directories', () => {
    const before = parseLegacy('元年前/0004_沉渊战争.md', '沉渊战争', '战争开始了');
    expect(before).toMatchObject({
      path: 'history/元年前/0004_沉渊战争.md',
      title: '沉渊战争',
      era: 'before',
      start: { year: -4, month: null, day: null },
      summary: '战争开始了'
    });

    const after = parseLegacy('元年后/059_1_重建纪.md', '重建纪');
    expect(after.start?.year).toBe(59);
    expect(after.title).toBe('重建纪');

    const folder = parseLegacy('元年前/0087_承明王朝/总览.md', '承明王朝');
    expect(folder.start?.year).toBe(-87);
    expect(folder.title).toBe('承明王朝');
    expect(folder.parentPath).toBeNull();

    const unknown = parseLegacy('未知/数字生命/总览.md', '数字生命');
    expect(unknown.era).toBe('unknown');
    expect(unknown.start).toBeNull();
  });

  it('reads YAML fields and resolves parents', () => {
    const parent = parseHistoryEventDocument({
      sectionPath: 'history',
      relativePath: '元年后/沉渊战争/总览.md',
      content: [
        '---',
        'id: parent-1',
        'type: history-event',
        'title: 沉渊战争',
        'start: { year: "4", month: 2, day: 1 }',
        'end: { year: "6", month: 8, day: 12 }',
        'types: [战争, 灾难]',
        'countries: [承明王朝]',
        'location: 承明大陆',
        'summary: 一场没有前线的战争。',
        'color: "#8b5cf6"',
        '---',
        '',
        '# 沉渊战争',
        ''
      ].join('\n')
    });
    const child = parseHistoryEventDocument({
      sectionPath: 'history',
      relativePath: '元年后/沉渊战争/0005_第一次沉渊爆发.md',
      content: '# 第一次沉渊爆发\n\n> 恐惧开始传播。\n'
    });
    expect(parent?.start).toMatchObject({ year: 4, month: 2, day: 1 });
    expect(parent?.types).toEqual(['战争', '灾难']);
    expect(parent?.color).toBe('#8b5cf6');
    expect(child?.start?.year).toBe(5);

    const events = [child, parent].filter((event): event is HistoryEvent => event !== null);
    resolveHistoryEventParents(events);
    expect(parent?.childCount).toBe(1);
    expect(child?.parentPath).toBe(parent?.path);
    expect(child?.parentTitle).toBe('沉渊战争');
    expect(child?.summary).toBe('恐惧开始传播。');
  });

  it('filters by query, facets, start year and duration', () => {
    const parent = parseHistoryEventDocument({
      sectionPath: 'history',
      relativePath: '元年后/001_大战.md',
      content: [
        '---',
        'title: 大战',
        'start: { year: "1" }',
        'end: { year: "3" }',
        'types: [战争]',
        'countries: [承明王朝]',
        'location: 北境',
        'summary: 北境的战争。',
        '---',
        ''
      ].join('\n')
    });
    const other = parseHistoryEventDocument({
      sectionPath: 'history',
      relativePath: '元年后/010_和平.md',
      content: '# 和平\n\n> 没有战争。\n'
    });
    if (!parent || !other) {
      throw new Error('fixtures failed');
    }
    expect(filterHistoryEvents([parent, other], '北境', EMPTY_FILTERS)).toHaveLength(1);
    expect(
      filterHistoryEvents([parent, other], '', {
        ...EMPTY_FILTERS,
        types: ['战争']
      })
    ).toEqual([parent]);
    expect(
      filterHistoryEvents([parent, other], '', {
        ...EMPTY_FILTERS,
        startMin: 5,
        startMax: 20
      })
    ).toEqual([other]);
    expect(
      filterHistoryEvents([parent, other], '', {
        ...EMPTY_FILTERS,
        durationMin: 1
      })
    ).toEqual([parent]);
    expect(eventDurationYears(parent)).toBeGreaterThan(1);
    expect(eventDurationYears(other)).toBeNull();

    const bodyOnly = parseHistoryEventDocument({
      sectionPath: 'history',
      relativePath: '元年后/020_正文事件.md',
      content: '# 正文事件\n\n深处的词语。\n'
    });
    if (!bodyOnly) {
      throw new Error('body fixture failed');
    }
    expect(filterHistoryEvents([bodyOnly], '深处的词语', EMPTY_FILTERS)).toHaveLength(1);
  });
});

describe('history calendar', () => {
  const calendar = parseHistoryCalendar(
    JSON.stringify({
      schemaVersion: 1,
      name: '测试历',
      calendar: {
        months: [
          { name: '一月', days: 31 },
          { name: '二月', days: 28 },
          { name: '三月', days: 31 }
        ],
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
      events: [
        {
          title: '生日',
          start: { year: '4', month: 2, day: 5 },
          end: { year: '4', month: 2, day: 5 },
          recurrence: { frequency: 'yearly' },
          allDay: true
        }
      ],
      holidays: []
    })
  ).calendar;

  it('parses months, leap days and weekdays', () => {
    expect(calendar?.name).toBe('测试历');
    if (!calendar) {
      throw new Error('calendar was not parsed');
    }
    expect(daysInMonth(calendar, 3, 2)).toBe(28);
    expect(daysInMonth(calendar, 4, 2)).toBe(29);
    expect(weekdayIndex(calendar, { year: 0, month: 1, day: 1 })).toBe(0);
    expect(weekdayIndex(calendar, { year: 0, month: 1, day: 2 })).toBe(1);
  });

  it('expands yearly calendar events into a month', () => {
    if (!calendar) {
      throw new Error('calendar was not parsed');
    }
    expect(calendarEventsForMonth(calendar, 8, 2)).toHaveLength(1);
    expect(calendarEventsForMonth(calendar, 8, 1)).toHaveLength(0);
    expect(calendarEventsForMonth(calendar, 2, 2)).toHaveLength(0);
  });

  it('labels lunar dates, solar terms and holidays', () => {
    const parsed = parseHistoryCalendar(
      JSON.stringify({
        name: '农历测试',
        calendar: {
          months: Array.from({ length: 12 }, (_, index) => ({
            name: `${index + 1}月`,
            days: 30
          })),
          weekdays: ['一', '二', '三', '四', '五', '六', '日'],
          weekdayOffset: 0,
          leap: { kind: 'none' }
        },
        lunar: {
          anchor: {
            world: { year: '81', month: 9, day: 27 },
            lunar: { year: 2027, month: 8, day: 15, leap: false }
          },
          cyclic: true
        },
        holidays: [
          {
            title: '测试节',
            start: { year: '81', month: 9, day: 1 },
            end: { year: '81', month: 9, day: 1 }
          }
        ]
      })
    ).calendar;
    if (!parsed) {
      throw new Error('lunar calendar was not parsed');
    }
    expect(calendarDayLabels(parsed, { year: 81, month: 9, day: 27 }).lunarFull).toBe(
      '丁未年八月十五'
    );
    expect(calendarDayLabels(parsed, { year: 81, month: 10, day: 5 }).festival).toBe(
      '秋分'
    );
    expect(calendarDayLabels(parsed, { year: 81, month: 9, day: 1 }).festival).toBe(
      '测试节'
    );
  });

  it('formats signed years and dates', () => {
    expect(formatHistoryYear(-4)).toBe('元年前 4 年');
    expect(formatHistoryYear(0)).toBe('元年');
    expect(formatHistoryYear(4)).toBe('4 年');
    expect(formatHistoryYearShort(-4)).toBe('4');
    expect(formatHistoryYearShort(0)).toBe('元年');
    expect(formatHistoryYearShort(4)).toBe('4');
    expect(formatHistoryDate({ year: -4, month: 2, day: 3 })).toBe('元年前 4 年 2 月 3 日');
  });
});