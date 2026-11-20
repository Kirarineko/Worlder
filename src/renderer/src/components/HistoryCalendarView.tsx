import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileText,
  RefreshCw
} from 'lucide-react';
import type { HistoryCalendar, HistoryCalendarEvent } from '@shared/types';
import {
  calendarDayLabels,
  calendarEventsForDay,
  calendarEventsForMonth,
  daysInMonth,
  formatHistoryYear,
  parseHistoryCalendar,
  weekdayIndex
} from '@shared/history';
import type { CalendarTab } from '../state/types';

interface Props {
  tab: CalendarTab;
  onOpenFile: (path: string) => void;
}

function eventTime(event: HistoryCalendarEvent): string {
  if (event.allDay) {
    return '全天';
  }
  return [event.startTime, event.endTime].filter(Boolean).join(' - ') || '全天';
}

function recurrenceLabel(event: HistoryCalendarEvent): string {
  if (event.recurrence === 'yearly') {
    return '每年重复';
  }
  if (event.recurrence === 'monthly') {
    return '每月重复';
  }
  return '';
}

export function HistoryCalendarView({ tab, onOpenFile }: Props) {
  const [calendar, setCalendar] = useState<HistoryCalendar | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [year, setYear] = useState(0);
  const [month, setMonth] = useState(1);
  const [selectedDay, setSelectedDay] = useState(1);
  const [yearText, setYearText] = useState('0');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await window.worlder.readFile(tab.calendarPath);
      if (result.kind !== 'text' || result.content === undefined) {
        setCalendar(null);
        setError('历法文件不是文本文件');
        return;
      }
      const parsed = parseHistoryCalendar(result.content);
      setCalendar(parsed.calendar);
      setError(parsed.error);
    } catch (loadError) {
      setCalendar(null);
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoading(false);
    }
  }, [tab.calendarPath]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const off = window.worlder.onWorldChanged((event) => {
      if (event.paths.includes(tab.calendarPath)) {
        void load();
      }
    });
    return off;
  }, [load, tab.calendarPath]);

  useEffect(() => {
    setYearText(String(year));
  }, [year]);

  useEffect(() => {
    setSelectedDay(1);
  }, [year, month]);

  const monthCount = calendar?.months.length ?? 0;
  const days = calendar ? daysInMonth(calendar, year, month) : 0;
  const firstWeekday = calendar
    ? weekdayIndex(calendar, { year, month, day: 1 })
    : 0;
  const weekdayCount = calendar?.weekdays.length ?? 7;
  const monthEvents = useMemo(
    () => (calendar ? calendarEventsForMonth(calendar, year, month) : []),
    [calendar, year, month]
  );
  const eventsByDay = useMemo(() => {
    const map = new Map<number, HistoryCalendarEvent[]>();
    for (const event of monthEvents) {
      const list = map.get(event.start.day) ?? [];
      list.push(event);
      map.set(event.start.day, list);
    }
    return map;
  }, [monthEvents]);
  const dayEvents = useMemo(
    () =>
      calendar ? calendarEventsForDay(calendar, year, month, selectedDay) : [],
    [calendar, year, month, selectedDay]
  );
  const selectedLabels = useMemo(
    () =>
      calendar
        ? calendarDayLabels(calendar, { year, month, day: selectedDay })
        : { lunar: '', festival: '' },
    [calendar, year, month, selectedDay]
  );
  const cellCount = Math.max(
    weekdayCount,
    Math.ceil((firstWeekday + days) / Math.max(1, weekdayCount)) * weekdayCount
  );
  const monthLabel = calendar?.months[month - 1]?.name ?? `${month} 月`;

  const changeMonth = (next: number) => {
    if (monthCount === 0) {
      return;
    }
    if (next < 1) {
      setYear((value) => value - 1);
      setMonth(monthCount);
    } else if (next > monthCount) {
      setYear((value) => value + 1);
      setMonth(1);
    } else {
      setMonth(next);
    }
  };

  const commitYear = () => {
    const parsed = Number(yearText.trim());
    if (Number.isFinite(parsed)) {
      setYear(Math.trunc(parsed));
    } else {
      setYearText(String(year));
    }
  };

  return (
    <div className="calendar-view">
      <div className="calendar-toolbar">
        <div className="calendar-heading">
          <span className="calendar-heading-icon">
            <CalendarDays size={18} />
          </span>
          <div>
            <div className="calendar-title">{calendar?.name ?? '日历'}</div>
            <div className="calendar-subtitle">
              {calendar
                ? `${calendar.months.length} 月 · ${weekdayCount} 天一周`
                : '历史板块历法'}
            </div>
          </div>
        </div>
        <div className="calendar-actions">
          <button
            type="button"
            className="button small"
            onClick={() => onOpenFile(tab.calendarPath)}
          >
            <FileText size={12} />
            编辑 date.json
          </button>
          <button type="button" className="icon-button" title="刷新" onClick={() => void load()}>
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {loading && !calendar && (
        <div className="calendar-empty">
          <span className="spinner" />
          <span>正在载入历法</span>
        </div>
      )}

      {error && !calendar && (
        <div className="calendar-empty">
          <AlertTriangle size={20} />
          <span>{error}</span>
          <button type="button" className="button small" onClick={() => onOpenFile(tab.calendarPath)}>
            打开文件修复
          </button>
        </div>
      )}

      {calendar && (
        <div className="calendar-scroll">
          <div className="calendar-month-bar">
            <button
              type="button"
              className="icon-button"
              title="上一个月"
              onClick={() => changeMonth(month - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <div className="calendar-year-control">
              <input
                className="input calendar-year-input"
                value={yearText}
                inputMode="numeric"
                aria-label="年份"
                onChange={(event) => setYearText(event.target.value)}
                onBlur={commitYear}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    commitYear();
                  }
                }}
              />
              <span className="calendar-year-label">{formatHistoryYear(year)}</span>
            </div>
            <select
              className="input calendar-month-select"
              value={month}
              aria-label="月份"
              onChange={(event) => setMonth(Number(event.target.value))}
            >
              {calendar.months.map((item, index) => (
                <option key={`${item.name}-${index}`} value={index + 1}>
                  {item.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="icon-button"
              title="下一个月"
              onClick={() => changeMonth(month + 1)}
            >
              <ChevronRight size={16} />
            </button>
            <span className="calendar-month-meta">
              {monthLabel} · {days} 天
            </span>
          </div>

          <div className="calendar-grid" style={{ '--weekday-count': weekdayCount } as React.CSSProperties}>
            {calendar.weekdays.map((weekday) => (
              <div className="calendar-weekday" key={weekday}>
                {weekday}
              </div>
            ))}
            {Array.from({ length: cellCount }, (_, index) => {
              const day = index - firstWeekday + 1;
              if (day < 1 || day > days) {
                return <div className="calendar-cell blank" key={`blank-${index}`} />;
              }
              const events = eventsByDay.get(day) ?? [];
              const selected = day === selectedDay;
              const labels = calendar
                ? calendarDayLabels(calendar, { year, month, day })
                : { lunar: '', festival: '' };
              return (
                <button
                  type="button"
                  className={`calendar-cell${selected ? ' selected' : ''}`}
                  key={`day-${day}`}
                  onClick={() => setSelectedDay(day)}
                >
                  <span className="calendar-day-top">
                    <span className="calendar-day-number">{day}</span>
                    <span className="calendar-day-labels">
                      {labels.lunar && (
                        <span className="calendar-day-lunar">{labels.lunar}</span>
                      )}
                      {labels.festival && (
                        <span className="calendar-day-festival">{labels.festival}</span>
                      )}
                    </span>
                  </span>
                  <span className="calendar-day-events">
                    {events.slice(0, 2).map((event, eventIndex) => (
                      <span
                        className="calendar-day-event"
                        key={`${event.title}-${eventIndex}`}
                        style={{ color: event.color ?? undefined }}
                      >
                        <span
                          className="calendar-event-dot"
                          style={{ background: event.color ?? '#8b5cf6' }}
                        />
                        <span>{event.title}</span>
                      </span>
                    ))}
                    {events.length > 2 && (
                      <span className="calendar-day-more">+{events.length - 2}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <section className="calendar-day-panel">
            <div className="calendar-day-head">
              <span>
                {formatHistoryYear(year)} {monthLabel} {selectedDay} 日
                {selectedLabels.lunar && (
                  <span className="calendar-day-head-lunar">
                    {selectedLabels.lunar}
                  </span>
                )}
                {selectedLabels.festival && (
                  <span className="calendar-day-head-festival">
                    {selectedLabels.festival}
                  </span>
                )}
              </span>
              <span className="muted">{dayEvents.length} 个日历事件</span>
            </div>
            {dayEvents.length === 0 ? (
              <div className="calendar-day-empty">这一天没有日历事件</div>
            ) : (
              <div className="calendar-day-list">
                {dayEvents.map((event, index) => (
                  <article
                    className="calendar-event-row"
                    key={`${event.title}-${index}`}
                    style={{ borderLeftColor: event.color ?? undefined }}
                  >
                    <div className="calendar-event-main">
                      <div className="calendar-event-title">{event.title}</div>
                      <div className="calendar-event-meta">
                        <span>{eventTime(event)}</span>
                        {recurrenceLabel(event) && (
                          <span>· {recurrenceLabel(event)}</span>
                        )}
                      </div>
                      {event.note && <div className="calendar-event-note">{event.note}</div>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <div className="calendar-footnote">
            日历事件和节日来自 date.json, 与历史时间线事件是两套数据。
          </div>
        </div>
      )}
    </div>
  );
}