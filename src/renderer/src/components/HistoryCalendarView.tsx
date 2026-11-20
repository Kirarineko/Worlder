import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileText,
  RefreshCw,
  Settings2
} from 'lucide-react';
import type {
  HistoryCalendar,
  HistoryCalendarLabels,
  HistoryCalendarOccurrence
} from '@shared/types';
import {
  calendarDayLabels,
  calendarEventsForDay,
  calendarOccurrencesByDay,
  daysInMonth,
  formatHistoryYear,
  parseHistoryCalendar,
  serializeHistoryCalendar,
  weekdayIndex
} from '@shared/history';
import type { CalendarTab } from '../state/types';
import { CalendarEditor } from './CalendarEditor';

interface Props {
  tab: CalendarTab;
  onOpenFile: (path: string) => void;
  onSaveCalendar: (path: string, content: string) => Promise<void>;
  onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
}

const EMPTY_LABELS: HistoryCalendarLabels = {
  lunar: '',
  lunarFull: '',
  solarTerm: '',
  festival: ''
};

function eventTime(event: HistoryCalendarOccurrence): string {
  if (event.allDay) {
    return '全天';
  }
  return [event.startTime, event.endTime].filter(Boolean).join(' - ') || '全天';
}

function sourceLabel(event: HistoryCalendarOccurrence): string {
  if (event.source === 'fixed-holiday') {
    return '固定节日';
  }
  if (event.source === 'lunar-holiday') {
    return '农历节日';
  }
  return '日历事件';
}

function safeDays(calendar: HistoryCalendar | null, year: number, month: number): number {
  if (!calendar) {
    return 0;
  }
  try {
    return daysInMonth(calendar, year, month);
  } catch {
    return 0;
  }
}

function safeWeekday(
  calendar: HistoryCalendar | null,
  year: number,
  month: number
): number {
  if (!calendar) {
    return 0;
  }
  try {
    return weekdayIndex(calendar, { year, month, day: 1 });
  } catch {
    return 0;
  }
}

export function HistoryCalendarView({
  tab,
  onOpenFile,
  onSaveCalendar,
  onToast
}: Props) {
  const [calendar, setCalendar] = useState<HistoryCalendar | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [year, setYear] = useState(0);
  const [month, setMonth] = useState(1);
  const [selectedDay, setSelectedDay] = useState(1);
  const [yearText, setYearText] = useState('0');
  const [editing, setEditing] = useState(false);
  const editingRef = useRef(false);

  editingRef.current = editing;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setWarnings([]);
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
      setWarnings(parsed.warnings);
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
      if (event.paths.includes(tab.calendarPath) && !editingRef.current) {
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
  const days = safeDays(calendar, year, month);
  const firstWeekday = safeWeekday(calendar, year, month);
  const weekdayCount = calendar?.weekdays.length ?? 7;
  const monthEvents = useMemo(() => {
    if (!calendar || days === 0) {
      return new Map<number, HistoryCalendarOccurrence[]>();
    }
    try {
      return calendarOccurrencesByDay(calendar, year, month);
    } catch {
      return new Map<number, HistoryCalendarOccurrence[]>();
    }
  }, [calendar, year, month, days]);
  const labelsByDay = useMemo(() => {
    const map = new Map<number, HistoryCalendarLabels>();
    if (!calendar || days === 0) {
      return map;
    }
    for (let day = 1; day <= days; day += 1) {
      try {
        map.set(day, calendarDayLabels(calendar, { year, month, day }));
      } catch {
        map.set(day, EMPTY_LABELS);
      }
    }
    return map;
  }, [calendar, year, month, days]);
  const dayEvents = useMemo(() => {
    if (!calendar || days === 0) {
      return [];
    }
    try {
      return calendarEventsForDay(calendar, year, month, selectedDay);
    } catch {
      return [];
    }
  }, [calendar, year, month, selectedDay, days]);
  const selectedLabels = labelsByDay.get(selectedDay) ?? EMPTY_LABELS;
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
    if (Number.isFinite(parsed) && Number.isSafeInteger(Math.trunc(parsed))) {
      setYear(Math.trunc(parsed));
    } else {
      setYearText(String(year));
    }
  };

  const saveCalendar = async (next: HistoryCalendar) => {
    try {
      await onSaveCalendar(tab.calendarPath, serializeHistoryCalendar(next));
      setEditing(false);
      onToast('历法已保存', 'success');
      await load();
    } catch (saveError) {
      onToast(
        saveError instanceof Error ? saveError.message : String(saveError),
        'error'
      );
      throw saveError;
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
              {editing
                ? '正在编辑历法'
                : calendar
                  ? `${calendar.months.length} 月 · ${weekdayCount} 天一周`
                  : '历史板块历法'}
            </div>
          </div>
        </div>
        <div className="calendar-actions">
          {calendar && (
            <button
              type="button"
              className={`button small${editing ? ' active' : ''}`}
              onClick={() => setEditing((value) => !value)}
            >
              <Settings2 size={12} />
              {editing ? '返回日历' : '历法设置'}
            </button>
          )}
          {!editing && (
            <button
              type="button"
              className="button small"
              onClick={() => onOpenFile(tab.calendarPath)}
            >
              <FileText size={12} />
              高级编辑
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            title="刷新"
            onClick={() => void load()}
          >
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
          <button
            type="button"
            className="button small"
            onClick={() => onOpenFile(tab.calendarPath)}
          >
            打开文件修复
          </button>
        </div>
      )}

      {calendar && editing && (
        <CalendarEditor
          calendar={calendar}
          suggestedDate={{ year, month, day: selectedDay }}
          onSave={saveCalendar}
          onCancel={() => setEditing(false)}
          onOpenRaw={() => onOpenFile(tab.calendarPath)}
        />
      )}

      {calendar && !editing && (
        <div className="calendar-scroll">
          {(error || warnings.length > 0) && (
            <div className="calendar-notice">
              <AlertTriangle size={13} />
              <div>
                {error && <div>{error}</div>}
                {warnings.slice(0, 6).map((warning, index) => (
                  <div key={`${warning}-${index}`}>{warning}</div>
                ))}
                {warnings.length > 6 && <div>还有 {warnings.length - 6} 条提示</div>}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setEditing(true)}
                >
                  打开历法设置
                </button>
              </div>
            </div>
          )}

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

          <div
            className="calendar-grid"
            style={{ '--weekday-count': weekdayCount } as React.CSSProperties}
          >
            {calendar.weekdays.map((weekday, index) => (
              <div className="calendar-weekday" key={`${weekday}-${index}`}>
                {weekday}
              </div>
            ))}
            {Array.from({ length: cellCount }, (_, index) => {
              const day = index - firstWeekday + 1;
              if (day < 1 || day > days) {
                return <div className="calendar-cell blank" key={`blank-${index}`} />;
              }
              const events = (monthEvents.get(day) ?? []).filter(
                (event) => event.source === 'event'
              );
              const selected = day === selectedDay;
              const labels = labelsByDay.get(day) ?? EMPTY_LABELS;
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
                        className={`calendar-day-event${
                          event.source === 'event' ? '' : ' holiday'
                        }`}
                        key={`${event.id}-${event.key}-${eventIndex}`}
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
                {selectedLabels.lunarFull && (
                  <span className="calendar-day-head-lunar">
                    {selectedLabels.lunarFull}
                  </span>
                )}
                {selectedLabels.festival && (
                  <span className="calendar-day-head-festival">
                    {selectedLabels.festival}
                  </span>
                )}
              </span>
              <span className="muted">{dayEvents.length} 个日程</span>
            </div>
            {dayEvents.length === 0 ? (
              <div className="calendar-day-empty">这一天没有日程或节日</div>
            ) : (
              <div className="calendar-day-list">
                {dayEvents.map((event, index) => (
                  <article
                    className="calendar-event-row"
                    key={`${event.id}-${event.key}-${index}`}
                    style={{ borderLeftColor: event.color ?? undefined }}
                  >
                    <div className="calendar-event-main">
                      <div className="calendar-event-title">{event.title}</div>
                      <div className="calendar-event-meta">
                        <span>{eventTime(event)}</span>
                        <span>· {sourceLabel(event)}</span>
                      </div>
                      {event.note && (
                        <div className="calendar-event-note">{event.note}</div>
                      )}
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