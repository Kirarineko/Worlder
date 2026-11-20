import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Check,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import {
  formatHistoryYear,
  validateHistoryCalendar,
  worldCalendarFor
} from '@shared/history';
import { lunarMappingFor } from '@shared/lunar';
import type {
  HistoryCalendar,
  HistoryCalendarDate,
  HistoryCalendarEvent,
  HistoryCalendarFrequency,
  HistoryCalendarHoliday,
  HistoryCalendarInvalidDate
} from '@shared/types';

type EditorSection = 'basic' | 'structure' | 'leap' | 'lunar' | 'events' | 'holidays';

interface Props {
  calendar: HistoryCalendar;
  suggestedDate: HistoryCalendarDate;
  onSave: (calendar: HistoryCalendar) => Promise<void>;
  onCancel: () => void;
  onOpenRaw: () => void;
}

const FREQUENCY_OPTIONS: Array<{ value: HistoryCalendarFrequency; label: string }> = [
  { value: 'none', label: '不重复' },
  { value: 'daily', label: '每天' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'yearly', label: '每年' }
];

const INVALID_OPTIONS: Array<{ value: HistoryCalendarInvalidDate; label: string }> = [
  { value: 'skip', label: '跳过' },
  { value: 'roll-forward', label: '顺延' }
];

const LUNAR_MONTHS = [
  '正月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '冬月',
  '腊月'
];

function cloneCalendar(value: HistoryCalendar): HistoryCalendar {
  return JSON.parse(JSON.stringify(value)) as HistoryCalendar;
}

function newId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function describeDate(date: HistoryCalendarDate): string {
  return `${formatHistoryYear(date.year)} ${date.month} 月 ${date.day} 日`;
}

function recurrenceLabel(event: HistoryCalendarEvent): string {
  const item = FREQUENCY_OPTIONS.find(
    (option) => option.value === event.recurrence.frequency
  );
  if (!item || event.recurrence.frequency === 'none') {
    return '单次';
  }
  return event.recurrence.interval > 1
    ? `${item.label}, 间隔 ${event.recurrence.interval}`
    : item.label;
}

function holidayLabel(holiday: HistoryCalendarHoliday): string {
  if (holiday.kind === 'lunar') {
    return `农历 ${LUNAR_MONTHS[holiday.month - 1] ?? `${holiday.month}月`}${holiday.day} 日`;
  }
  return `${holiday.month} 月 ${holiday.day} 日`;
}

function DateFields({
  value,
  calendar,
  onChange,
  disabled
}: {
  value: HistoryCalendarDate;
  calendar: HistoryCalendar;
  onChange: (value: HistoryCalendarDate) => void;
  disabled?: boolean;
}) {
  return (
    <div className="calendar-date-fields">
      <input
        className="input calendar-date-year"
        type="number"
        value={value.year}
        disabled={disabled}
        aria-label="年"
        onChange={(event) => onChange({ ...value, year: Number(event.target.value) })}
      />
      <select
        className="input calendar-date-month"
        value={value.month}
        disabled={disabled}
        aria-label="月"
        onChange={(event) => onChange({ ...value, month: Number(event.target.value) })}
      >
        {calendar.months.map((month, index) => (
          <option key={`${month.name}-${index}`} value={index + 1}>
            {month.name}
          </option>
        ))}
      </select>
      <input
        className="input calendar-date-day"
        type="number"
        min={1}
        value={value.day}
        disabled={disabled}
        aria-label="日"
        onChange={(event) => onChange({ ...value, day: Number(event.target.value) })}
      />
    </div>
  );
}

function EventFields({
  value,
  calendar,
  onChange
}: {
  value: HistoryCalendarEvent;
  calendar: HistoryCalendar;
  onChange: (value: HistoryCalendarEvent) => void;
}) {
  const patch = (changes: Partial<HistoryCalendarEvent>) =>
    onChange({ ...value, ...changes });
  const patchRecurrence = (
    changes: Partial<HistoryCalendarEvent['recurrence']>
  ) => patch({ recurrence: { ...value.recurrence, ...changes } });
  return (
    <div className="calendar-form">
      <div className="calendar-form-row">
        <input
          className="input calendar-form-title"
          value={value.title}
          placeholder="日程标题"
          onChange={(event) => patch({ title: event.target.value })}
        />
        <input
          className="input calendar-form-color"
          value={value.color ?? ''}
          placeholder="#8b5cf6"
          onChange={(event) => patch({ color: event.target.value || null })}
        />
      </div>
      <label className="calendar-form-label">
        备注
        <textarea
          className="input calendar-form-note"
          value={value.note}
          rows={2}
          onChange={(event) => patch({ note: event.target.value })}
        />
      </label>
      <div className="calendar-form-grid">
        <div className="calendar-form-field">
          <span>开始</span>
          <DateFields
            value={value.start}
            calendar={calendar}
            onChange={(start) => patch({ start })}
          />
        </div>
        <div className="calendar-form-field">
          <span>结束</span>
          <DateFields
            value={value.end}
            calendar={calendar}
            onChange={(end) => patch({ end })}
          />
        </div>
      </div>
      <div className="calendar-form-row">
        <label className="calendar-check">
          <input
            type="checkbox"
            checked={value.allDay}
            onChange={(event) => patch({ allDay: event.target.checked })}
          />
          全天
        </label>
        <input
          className="input calendar-form-time"
          type="time"
          value={value.startTime}
          disabled={value.allDay}
          aria-label="开始时间"
          onChange={(event) => patch({ startTime: event.target.value })}
        />
        <span className="calendar-form-dash">-</span>
        <input
          className="input calendar-form-time"
          type="time"
          value={value.endTime}
          disabled={value.allDay}
          aria-label="结束时间"
          onChange={(event) => patch({ endTime: event.target.value })}
        />
      </div>
      <div className="calendar-form-grid">
        <label className="calendar-form-field">
          <span>重复</span>
          <select
            className="input"
            value={value.recurrence.frequency}
            onChange={(event) =>
              patchRecurrence({
                frequency: event.target.value as HistoryCalendarFrequency
              })
            }
          >
            {FREQUENCY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="calendar-form-field">
          <span>间隔</span>
          <input
            className="input"
            type="number"
            min={1}
            value={value.recurrence.interval}
            disabled={value.recurrence.frequency === 'none'}
            onChange={(event) =>
              patchRecurrence({ interval: Math.max(1, Number(event.target.value)) })
            }
          />
        </label>
      </div>
      <div className="calendar-form-grid">
        <label className="calendar-form-field">
          <span>无效日期</span>
          <select
            className="input"
            value={value.recurrence.invalidDate}
            disabled={value.recurrence.frequency === 'none'}
            onChange={(event) =>
              patchRecurrence({
                invalidDate: event.target.value as HistoryCalendarInvalidDate
              })
            }
          >
            {INVALID_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="calendar-form-field">
          <span>截止日期</span>
          <div className="calendar-form-row">
            <input
              type="checkbox"
              checked={value.recurrence.until !== null}
              disabled={value.recurrence.frequency === 'none'}
              onChange={(event) =>
                patchRecurrence({
                  until: event.target.checked
                    ? value.start
                    : null
                })
              }
            />
            {value.recurrence.until ? (
              <DateFields
                value={value.recurrence.until}
                calendar={calendar}
                onChange={(until) => patchRecurrence({ until })}
              />
            ) : (
              <span className="calendar-form-hint">不设截止</span>
            )}
          </div>
        </label>
      </div>
      {value.exceptions.length > 0 && (
        <div className="calendar-form-hint">
          已保留 {value.exceptions.length} 条单次例外, 可在 date.json 中继续编辑。
        </div>
      )}
    </div>
  );
}

function HolidayFields({
  value,
  calendar,
  onChange
}: {
  value: HistoryCalendarHoliday;
  calendar: HistoryCalendar;
  onChange: (value: HistoryCalendarHoliday) => void;
}) {
  const patch = (changes: Partial<HistoryCalendarHoliday>) =>
    onChange({ ...value, ...changes });
  return (
    <div className="calendar-form">
      <div className="calendar-form-row">
        <input
          className="input calendar-form-title"
          value={value.title}
          placeholder="节日名称"
          onChange={(event) => patch({ title: event.target.value })}
        />
        <input
          className="input calendar-form-color"
          value={value.color ?? ''}
          placeholder="#8b5cf6"
          onChange={(event) => patch({ color: event.target.value || null })}
        />
      </div>
      <label className="calendar-form-label">
        备注
        <textarea
          className="input calendar-form-note"
          value={value.note}
          rows={2}
          onChange={(event) => patch({ note: event.target.value })}
        />
      </label>
      <div className="calendar-form-grid">
        <label className="calendar-form-field">
          <span>类型</span>
          <select
            className="input"
            value={value.kind}
            onChange={(event) =>
              patch({ kind: event.target.value === 'lunar' ? 'lunar' : 'fixed' })
            }
          >
            <option value="fixed">固定日期</option>
            <option value="lunar">农历日期</option>
          </select>
        </label>
        <label className="calendar-form-field">
          <span>月份</span>
          <select
            className="input"
            value={value.month}
            onChange={(event) => patch({ month: Number(event.target.value) })}
          >
            {(value.kind === 'lunar'
              ? LUNAR_MONTHS
              : calendar.months.map((month) => month.name)
            ).map((name, index) => (
              <option key={`${name}-${index}`} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="calendar-form-grid">
        <label className="calendar-form-field">
          <span>日期</span>
          <input
            className="input"
            type="number"
            min={1}
            max={value.kind === 'lunar' ? 30 : 1_000_000_000}
            value={value.day}
            onChange={(event) => patch({ day: Math.max(1, Number(event.target.value)) })}
          />
        </label>
        <label className="calendar-form-field">
          <span>无效日期</span>
          <select
            className="input"
            value={value.invalidDate}
            onChange={(event) =>
              patch({ invalidDate: event.target.value as HistoryCalendarInvalidDate })
            }
          >
            {INVALID_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {value.kind === 'lunar' && (
        <label className="calendar-check">
          <input
            type="checkbox"
            checked={value.repeatLeap}
            onChange={(event) => patch({ repeatLeap: event.target.checked })}
          />
          闰月也重复
        </label>
      )}
    </div>
  );
}

export function CalendarEditor({
  calendar,
  suggestedDate,
  onSave,
  onCancel,
  onOpenRaw
}: Props) {
  const [draft, setDraft] = useState<HistoryCalendar>(() => cloneCalendar(calendar));
  const [section, setSection] = useState<EditorSection>('basic');
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [eventDraft, setEventDraft] = useState<HistoryCalendarEvent | null>(null);
  const [holidayDraft, setHolidayDraft] = useState<HistoryCalendarHoliday | null>(
    null
  );

  const edit = (mutator: (next: HistoryCalendar) => void) => {
    setDraft((prev) => {
      const next = cloneCalendar(prev);
      mutator(next);
      return next;
    });
    setErrors([]);
  };

  const lunarPreview = useMemo(() => {
    if (!draft.lunar.anchor) {
      return '未设置农历基准';
    }
    try {
      const world = worldCalendarFor(draft);
      const mapping = lunarMappingFor(draft).mapping;
      if (!mapping) {
        return '农历不可用';
      }
      const label = mapping.label(draft.lunar.anchor.world);
      return `${describeDate(draft.lunar.anchor.world)} 对应 ${label || '农历不可用'}`;
    } catch (error) {
      return messageOf(error);
    }
  }, [draft]);

  const startNewEvent = () => {
    setHolidayDraft(null);
    setEventDraft({
      id: newId('event'),
      title: '',
      note: '',
      color: '#8b5cf6',
      start: { ...suggestedDate },
      end: { ...suggestedDate },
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
    });
  };

  const startNewHoliday = () => {
    setEventDraft(null);
    setHolidayDraft({
      id: newId('holiday'),
      title: '',
      note: '',
      color: '#8b5cf6',
      kind: 'fixed',
      month: 1,
      day: 1,
      repeatLeap: false,
      invalidDate: 'skip'
    });
  };

  const applyEvent = () => {
    if (!eventDraft) {
      return;
    }
    edit((next) => {
      const index = next.events.findIndex((item) => item.id === eventDraft.id);
      if (index >= 0) {
        next.events[index] = eventDraft;
      } else {
        next.events.push(eventDraft);
      }
    });
    setEventDraft(null);
  };

  const applyHoliday = () => {
    if (!holidayDraft) {
      return;
    }
    edit((next) => {
      const index = next.holidays.findIndex((item) => item.id === holidayDraft.id);
      if (index >= 0) {
        next.holidays[index] = holidayDraft;
      } else {
        next.holidays.push(holidayDraft);
      }
    });
    setHolidayDraft(null);
  };

  const save = async () => {
    const issues = validateHistoryCalendar(draft);
    if (issues.length > 0) {
      setErrors(issues);
      return;
    }
    setSaving(true);
    setErrors([]);
    try {
      await onSave(draft);
    } catch (error) {
      setErrors([messageOf(error)]);
    } finally {
      setSaving(false);
    }
  };

  const removeMonth = (index: number) => {
    if (draft.months.length <= 1) {
      return;
    }
    const removed = index + 1;
    edit((next) => {
      next.months.splice(index, 1);
      next.leap.additions = next.leap.additions
        .filter((addition) => addition.month !== removed)
        .map((addition) => ({
          ...addition,
          month: addition.month > removed ? addition.month - 1 : addition.month
        }));
      for (const holiday of next.holidays) {
        if (holiday.kind !== 'fixed') {
          continue;
        }
        if (holiday.month === removed) {
          holiday.month = Math.min(index + 1, next.months.length);
        } else if (holiday.month > removed) {
          holiday.month -= 1;
        }
      }
      next.weekdayOffset = Math.min(
        next.weekdayOffset,
        Math.max(0, next.weekdays.length - 1)
      );
    });
  };

  const moveMonth = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= draft.months.length) {
      return;
    }
    const from = index + 1;
    const to = target + 1;
    edit((next) => {
      const [month] = next.months.splice(index, 1);
      if (month) {
        next.months.splice(target, 0, month);
      }
      next.leap.additions = next.leap.additions.map((addition) => ({
        ...addition,
        month:
          addition.month === from
            ? to
            : addition.month === to
              ? from
              : addition.month
      }));
      for (const holiday of next.holidays) {
        if (holiday.kind !== 'fixed') {
          continue;
        }
        if (holiday.month === from) {
          holiday.month = to;
        } else if (holiday.month === to) {
          holiday.month = from;
        }
      }
    });
  };

  const removeWeekday = (index: number) => {
    if (draft.weekdays.length <= 1) {
      return;
    }
    edit((next) => {
      next.weekdays.splice(index, 1);
      next.weekdayOffset = Math.min(
        next.weekdayOffset,
        Math.max(0, next.weekdays.length - 1)
      );
    });
  };

  const sections: Array<{ id: EditorSection; label: string; count?: number }> = [
    { id: 'basic', label: '基本' },
    { id: 'structure', label: '月份与星期' },
    { id: 'leap', label: '闰年' },
    { id: 'lunar', label: '农历' },
    { id: 'events', label: '日程', count: draft.events.length },
    { id: 'holidays', label: '节日', count: draft.holidays.length }
  ];

  return (
    <div className="calendar-editor">
      <div className="calendar-editor-head">
        <div>
          <div className="calendar-editor-title">历法设置</div>
          <div className="calendar-editor-subtitle">
            保存前会检查日程和节日, 修改结构后失效的项目会被列出。
          </div>
        </div>
        <div className="calendar-editor-actions">
          <button type="button" className="button small" onClick={onOpenRaw}>
            高级编辑
          </button>
          <button type="button" className="button small" onClick={onCancel}>
            取消
          </button>
          <button
            type="button"
            className="button primary small"
            disabled={saving}
            onClick={() => void save()}
          >
            <Check size={12} />
            {saving ? '保存中' : '保存历法'}
          </button>
        </div>
      </div>

      <div className="calendar-editor-tabs">
        {sections.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`calendar-editor-tab${section === item.id ? ' active' : ''}`}
            onClick={() => setSection(item.id)}
          >
            {item.label}
            {item.count !== undefined && (
              <span className="calendar-editor-count">{item.count}</span>
            )}
          </button>
        ))}
      </div>

      <div className="calendar-editor-body">
        {section === 'basic' && (
          <div className="calendar-editor-section">
            <label className="calendar-form-label">
              历法名称
              <input
                className="input"
                value={draft.name}
                onChange={(event) =>
                  edit((next) => {
                    next.name = event.target.value;
                  })
                }
              />
            </label>
            <div className="calendar-form-hint">
              {draft.months.length} 个月, 每周 {draft.weekdays.length} 天,{' '}
              {draft.events.length} 个日程, {draft.holidays.length} 个节日。
            </div>
            <div className="calendar-form-hint">
              标识: {draft.id || '未设置'}
            </div>
          </div>
        )}

        {section === 'structure' && (
          <div className="calendar-editor-section">
            <div className="calendar-form-hint">
              调整月份顺序或天数会改变已有日程的日期含义, 保存前会校验失效日期。
            </div>
            <div className="calendar-editor-subhead">
              <span>月份</span>
              <button
                type="button"
                className="button small"
                onClick={() =>
                  edit((next) => {
                    next.months.push({
                      name: `${next.months.length + 1}月`,
                      days: 30
                    });
                  })
                }
              >
                <Plus size={12} />
                添加月份
              </button>
            </div>
            <div className="calendar-editor-list">
              {draft.months.map((month, index) => (
                <div className="calendar-editor-row" key={`month-${index}`}>
                  <span className="calendar-editor-order">{index + 1}</span>
                  <input
                    className="input calendar-editor-grow"
                    value={month.name}
                    aria-label={`第 ${index + 1} 个月名称`}
                    onChange={(event) =>
                      edit((next) => {
                        const item = next.months[index];
                        if (item) {
                          item.name = event.target.value;
                        }
                      })
                    }
                  />
                  <input
                    className="input calendar-editor-number"
                    type="number"
                    min={1}
                    value={month.days}
                    aria-label={`第 ${index + 1} 个月天数`}
                    onChange={(event) =>
                      edit((next) => {
                        const item = next.months[index];
                        if (item) {
                          item.days = Math.max(1, Number(event.target.value));
                        }
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="上移"
                    disabled={index === 0}
                    onClick={() => moveMonth(index, -1)}
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="下移"
                    disabled={index === draft.months.length - 1}
                    onClick={() => moveMonth(index, 1)}
                  >
                    <ArrowDown size={12} />
                  </button>
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="删除月份"
                    onClick={() => removeMonth(index)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>

            <div className="calendar-editor-subhead">
              <span>星期</span>
              <button
                type="button"
                className="button small"
                onClick={() =>
                  edit((next) => {
                    next.weekdays.push(`星期${next.weekdays.length + 1}`);
                  })
                }
              >
                <Plus size={12} />
                添加星期
              </button>
            </div>
            <div className="calendar-editor-row">
              <span className="calendar-editor-order">基准</span>
              <input
                className="input calendar-editor-number"
                type="number"
                min={0}
                value={draft.weekdayOffset}
                aria-label="星期基准"
                onChange={(event) =>
                  edit((next) => {
                    next.weekdayOffset = Math.max(0, Number(event.target.value));
                  })
                }
              />
              <span className="calendar-form-hint">
                0 表示第一天的星期索引
              </span>
            </div>
            <div className="calendar-editor-list">
              {draft.weekdays.map((weekday, index) => (
                <div className="calendar-editor-row" key={`weekday-${index}`}>
                  <span className="calendar-editor-order">{index + 1}</span>
                  <input
                    className="input calendar-editor-grow"
                    value={weekday}
                    aria-label={`第 ${index + 1} 个星期名称`}
                    onChange={(event) =>
                      edit((next) => {
                        next.weekdays[index] = event.target.value;
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="删除星期"
                    onClick={() => removeWeekday(index)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'leap' && (
          <div className="calendar-editor-section">
            <label className="calendar-form-label">
              基础规则
              <select
                className="input"
                value={draft.leap.kind}
                onChange={(event) =>
                  edit((next) => {
                    next.leap.kind = event.target.value as typeof next.leap.kind;
                  })
                }
              >
                <option value="gregorian">公历规则</option>
                <option value="interval">固定间隔</option>
                <option value="none">不设闰年</option>
              </select>
            </label>
            {draft.leap.kind === 'interval' && (
              <div className="calendar-form-grid">
                <label className="calendar-form-field">
                  <span>间隔</span>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    value={draft.leap.interval}
                    onChange={(event) =>
                      edit((next) => {
                        next.leap.interval = Math.max(1, Number(event.target.value));
                      })
                    }
                  />
                </label>
                <label className="calendar-form-field">
                  <span>基准年份</span>
                  <input
                    className="input"
                    type="number"
                    value={draft.leap.anchorYear}
                    onChange={(event) =>
                      edit((next) => {
                        next.leap.anchorYear = Number(event.target.value);
                      })
                    }
                  />
                </label>
              </div>
            )}

            <div className="calendar-editor-subhead">
              <span>闰日分配</span>
              <button
                type="button"
                className="button small"
                onClick={() =>
                  edit((next) => {
                    next.leap.additions.push({ month: 1, days: 1 });
                  })
                }
              >
                <Plus size={12} />
                添加闰日
              </button>
            </div>
            <div className="calendar-editor-list">
              {draft.leap.additions.map((addition, index) => (
                <div className="calendar-editor-row" key={`addition-${index}`}>
                  <select
                    className="input calendar-editor-grow"
                    value={addition.month}
                    aria-label="闰日月份"
                    onChange={(event) =>
                      edit((next) => {
                        const item = next.leap.additions[index];
                        if (item) {
                          item.month = Number(event.target.value);
                        }
                      })
                    }
                  >
                    {draft.months.map((month, monthIndex) => (
                      <option key={`${month.name}-${monthIndex}`} value={monthIndex + 1}>
                        {month.name}
                      </option>
                    ))}
                  </select>
                  <input
                    className="input calendar-editor-number"
                    type="number"
                    min={1}
                    value={addition.days}
                    aria-label="增加天数"
                    onChange={(event) =>
                      edit((next) => {
                        const item = next.leap.additions[index];
                        if (item) {
                          item.days = Math.max(1, Number(event.target.value));
                        }
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="删除闰日"
                    onClick={() =>
                      edit((next) => {
                        next.leap.additions.splice(index, 1);
                      })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>

            <div className="calendar-editor-subhead">
              <span>正则规则</span>
              <button
                type="button"
                className="button small"
                onClick={() =>
                  edit((next) => {
                    next.leap.patterns.push('');
                  })
                }
              >
                <Plus size={12} />
                添加正则
              </button>
            </div>
            <div className="calendar-form-hint">
              支持 ^(1|2)$ 这类数字年份正则, 可与基础规则叠加。
            </div>
            <div className="calendar-editor-list">
              {draft.leap.patterns.map((pattern, index) => (
                <div className="calendar-editor-row" key={`pattern-${index}`}>
                  <input
                    className="input calendar-editor-grow"
                    value={pattern}
                    placeholder="例如 ^(1|2)$"
                    aria-label="闰年正则"
                    onChange={(event) =>
                      edit((next) => {
                        next.leap.patterns[index] = event.target.value;
                      })
                    }
                  />
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="删除正则"
                    onClick={() =>
                      edit((next) => {
                        next.leap.patterns.splice(index, 1);
                      })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>

            <div className="calendar-editor-subhead">
              <span>单年覆盖</span>
              <button
                type="button"
                className="button small"
                onClick={() =>
                  edit((next) => {
                    let year = 0;
                    while (next.leap.overrides[String(year)] !== undefined) {
                      year += 1;
                    }
                    next.leap.overrides[String(year)] = true;
                  })
                }
              >
                <Plus size={12} />
                添加覆盖
              </button>
            </div>
            <div className="calendar-editor-list">
              {Object.entries(draft.leap.overrides).map(([year, value]) => (
                <div className="calendar-editor-row" key={`override-${year}`}>
                  <input
                    className="input calendar-editor-grow"
                    defaultValue={year}
                    aria-label="覆盖年份"
                    onBlur={(event) => {
                      const nextYear = event.target.value.trim();
                      if (!nextYear || nextYear === year) {
                        event.target.value = year;
                        return;
                      }
                      edit((next) => {
                        const previous = next.leap.overrides[year];
                        delete next.leap.overrides[year];
                        next.leap.overrides[nextYear] = previous ?? true;
                      });
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.currentTarget.blur();
                      }
                    }}
                  />
                  <select
                    className="input calendar-editor-number"
                    value={value ? 'true' : 'false'}
                    aria-label="是否闰年"
                    onChange={(event) =>
                      edit((next) => {
                        next.leap.overrides[year] = event.target.value === 'true';
                      })
                    }
                  >
                    <option value="true">闰年</option>
                    <option value="false">平年</option>
                  </select>
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="删除覆盖"
                    onClick={() =>
                      edit((next) => {
                        delete next.leap.overrides[year];
                      })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {section === 'lunar' && (
          <div className="calendar-editor-section">
            <label className="calendar-check">
              <input
                type="checkbox"
                checked={draft.lunar.anchor !== null}
                onChange={(event) =>
                  edit((next) => {
                    next.lunar.anchor = event.target.checked
                      ? {
                          world: { ...suggestedDate },
                          lunar: {
                            year: 2000,
                            month: 1,
                            day: 1,
                            leap: false
                          }
                        }
                      : null;
                  })
                }
              />
              设置农历基准
            </label>
            {draft.lunar.anchor && (
              <div className="calendar-form-grid">
                <div className="calendar-form-field">
                  <span>世界日期</span>
                  <DateFields
                    value={draft.lunar.anchor.world}
                    calendar={draft}
                    onChange={(world) =>
                      edit((next) => {
                        if (next.lunar.anchor) {
                          next.lunar.anchor.world = world;
                        }
                      })
                    }
                  />
                </div>
                <div className="calendar-form-field">
                  <span>农历日期</span>
                  <div className="calendar-form-row">
                    <input
                      className="input calendar-editor-number"
                      type="number"
                      min={1900}
                      max={2100}
                      value={draft.lunar.anchor.lunar.year}
                      aria-label="农历年"
                      onChange={(event) =>
                        edit((next) => {
                          if (next.lunar.anchor) {
                            next.lunar.anchor.lunar.year = Number(event.target.value);
                          }
                        })
                      }
                    />
                    <select
                      className="input calendar-editor-grow"
                      value={draft.lunar.anchor.lunar.month}
                      aria-label="农历月"
                      onChange={(event) =>
                        edit((next) => {
                          if (next.lunar.anchor) {
                            next.lunar.anchor.lunar.month = Number(event.target.value);
                          }
                        })
                      }
                    >
                      {LUNAR_MONTHS.map((name, index) => (
                        <option key={name} value={index + 1}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <input
                      className="input calendar-editor-number"
                      type="number"
                      min={1}
                      max={30}
                      value={draft.lunar.anchor.lunar.day}
                      aria-label="农历日"
                      onChange={(event) =>
                        edit((next) => {
                          if (next.lunar.anchor) {
                            next.lunar.anchor.lunar.day = Number(event.target.value);
                          }
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            )}
            {draft.lunar.anchor && (
              <div className="calendar-form-row">
                <label className="calendar-check">
                  <input
                    type="checkbox"
                    checked={draft.lunar.anchor.lunar.leap}
                    onChange={(event) =>
                      edit((next) => {
                        if (next.lunar.anchor) {
                          next.lunar.anchor.lunar.leap = event.target.checked;
                        }
                      })
                    }
                  />
                  闰月
                </label>
                <label className="calendar-check">
                  <input
                    type="checkbox"
                    checked={draft.lunar.cyclic}
                    onChange={(event) =>
                      edit((next) => {
                        next.lunar.cyclic = event.target.checked;
                      })
                    }
                  />
                  循环农历
                </label>
              </div>
            )}
            <div className="calendar-form-hint">
              农历数据范围 1900 到 2100 年。循环农历会在超出范围后从数据头部重新开始。
            </div>
            <div className="calendar-lunar-preview">
              <CalendarDays size={14} />
              <span>{lunarPreview}</span>
            </div>
          </div>
        )}

        {section === 'events' && (
          <div className="calendar-editor-section">
            <div className="calendar-editor-subhead">
              <span>日历事件</span>
              <button type="button" className="button small" onClick={startNewEvent}>
                <Plus size={12} />
                添加日程
              </button>
            </div>
            {eventDraft && (
              <div className="calendar-form-shell">
                <div className="calendar-form-shell-head">
                  <span>
                    {draft.events.some((item) => item.id === eventDraft.id)
                      ? '编辑日程'
                      : '新日程'}
                  </span>
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="关闭"
                    onClick={() => setEventDraft(null)}
                  >
                    <X size={12} />
                  </button>
                </div>
                <EventFields
                  value={eventDraft}
                  calendar={draft}
                  onChange={setEventDraft}
                />
                <div className="calendar-form-actions">
                  <button
                    type="button"
                    className="button small"
                    onClick={() => setEventDraft(null)}
                  >
                    取消
                  </button>
                  <button type="button" className="button primary small" onClick={applyEvent}>
                    应用
                  </button>
                </div>
              </div>
            )}
            <div className="calendar-editor-list">
              {draft.events.map((event) => (
                <div className="calendar-entry-row" key={event.id}>
                  <span
                    className="calendar-entry-swatch"
                    style={{ background: event.color ?? '#8b5cf6' }}
                  />
                  <div className="calendar-entry-main">
                    <div className="calendar-entry-title">{event.title || '未命名日程'}</div>
                    <div className="calendar-entry-meta">
                      {describeDate(event.start)} · {recurrenceLabel(event)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="编辑日程"
                    onClick={() => {
                      setHolidayDraft(null);
                      setEventDraft(cloneCalendar({
                        ...draft,
                        events: [event]
                      }).events[0] ?? event);
                    }}
                  >
                    <CalendarDays size={12} />
                  </button>
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="删除日程"
                    onClick={() =>
                      edit((next) => {
                        next.events = next.events.filter((item) => item.id !== event.id);
                      })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
            {draft.events.length === 0 && !eventDraft && (
              <div className="calendar-form-hint">还没有日历事件。</div>
            )}
          </div>
        )}

        {section === 'holidays' && (
          <div className="calendar-editor-section">
            <div className="calendar-editor-subhead">
              <span>节日</span>
              <button type="button" className="button small" onClick={startNewHoliday}>
                <Plus size={12} />
                添加节日
              </button>
            </div>
            {holidayDraft && (
              <div className="calendar-form-shell">
                <div className="calendar-form-shell-head">
                  <span>
                    {draft.holidays.some((item) => item.id === holidayDraft.id)
                      ? '编辑节日'
                      : '新节日'}
                  </span>
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="关闭"
                    onClick={() => setHolidayDraft(null)}
                  >
                    <X size={12} />
                  </button>
                </div>
                <HolidayFields
                  value={holidayDraft}
                  calendar={draft}
                  onChange={setHolidayDraft}
                />
                <div className="calendar-form-actions">
                  <button
                    type="button"
                    className="button small"
                    onClick={() => setHolidayDraft(null)}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    className="button primary small"
                    onClick={applyHoliday}
                  >
                    应用
                  </button>
                </div>
              </div>
            )}
            <div className="calendar-editor-list">
              {draft.holidays.map((holiday) => (
                <div className="calendar-entry-row" key={holiday.id}>
                  <span
                    className="calendar-entry-swatch"
                    style={{ background: holiday.color ?? '#8b5cf6' }}
                  />
                  <div className="calendar-entry-main">
                    <div className="calendar-entry-title">{holiday.title || '未命名节日'}</div>
                    <div className="calendar-entry-meta">
                      {holiday.kind === 'lunar' ? '农历' : '固定'} · {holidayLabel(holiday)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="编辑节日"
                    onClick={() => {
                      setEventDraft(null);
                      setHolidayDraft(cloneCalendar({
                        ...draft,
                        holidays: [holiday]
                      }).holidays[0] ?? holiday);
                    }}
                  >
                    <CalendarDays size={12} />
                  </button>
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="删除节日"
                    onClick={() =>
                      edit((next) => {
                        next.holidays = next.holidays.filter(
                          (item) => item.id !== holiday.id
                        );
                      })
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
            {draft.holidays.length === 0 && !holidayDraft && (
              <div className="calendar-form-hint">还没有节日。</div>
            )}
          </div>
        )}
      </div>

      {errors.length > 0 && (
        <div className="calendar-editor-errors">
          <div className="calendar-editor-errors-head">
            <AlertTriangle size={13} />
            <span>保存前请修正 {errors.length} 个问题</span>
          </div>
          <ul>
            {errors.map((error, index) => (
              <li key={`${error}-${index}`}>{error}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}