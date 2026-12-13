import { useEffect, useState } from 'react';
import {
  AlignLeft,
  Braces,
  EyeOff,
  PencilLine,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import type { FrontmatterInfo } from '@shared/frontmatter';
import { formatFrontmatterValue } from '@shared/frontmatter';
import { formatPopulation } from '@shared/entries';

interface Props {
  info: FrontmatterInfo;
  onUpdateField: (key: string, value: unknown) => void;
  onEditSource: () => void;
  onHide: () => void;
}

type FieldKind =
  | 'readonly'
  | 'text'
  | 'textarea'
  | 'number'
  | 'boolean'
  | 'tags'
  | 'color'
  | 'date'
  | 'record'
  | 'json';

const READONLY_KEYS = new Set(['id', 'type']);
const TAG_KEYS = new Set([
  'aliases',
  'tags',
  'types',
  'countries',
  'stance',
  'factions'
]);
const TEXTAREA_KEYS = new Set([
  'summary',
  'description',
  'note',
  'details',
  'content'
]);
const NUMBER_KEYS = new Set(['age', 'population', 'order', 'level', 'count']);
const DATE_FIELDS: Record<string, string[]> = {
  birthday: ['calendar', 'year', 'month', 'day'],
  founded: ['year', 'month', 'day'],
  start: ['year', 'month', 'day'],
  end: ['year', 'month', 'day'],
  created: ['year', 'month', 'day'],
  updated: ['year', 'month', 'day']
};
const FIELD_LABELS: Record<string, string> = {
  id: '标识',
  type: '类型',
  name: '名称',
  title: '标题',
  aliases: '别名',
  nameOther: '其他语言名称',
  tagline: '标语',
  status: '地位',
  population: '人口',
  continent: '地理',
  founded: '建立时间',
  stance: '立场',
  gender: '性别',
  genderSymbol: '性别符号',
  age: '年龄',
  ageLabel: '年龄文本',
  birthday: '生日',
  hometown: '故乡',
  location: '所在地',
  factions: '阵营',
  avatar: '头像',
  summary: '摘要',
  image: '图片',
  habitat: '栖息地',
  diet: '食性',
  size: '体型',
  danger: '危险度',
  tags: '标签',
  start: '开始时间',
  end: '结束时间',
  types: '事件类型',
  countries: '国家或地区',
  parentId: '父事件标识',
  color: '颜色',
  large: '大型事件',
  calendar: '历法',
  year: '年',
  month: '月',
  day: '日',
  era: '纪元',
  time: '时间',
  created: '创建时间',
  updated: '更新时间',
  description: '描述',
  note: '备注',
  content: '内容',
  order: '顺序',
  level: '层级',
  count: '数量',
  schemaVersion: '版本'
};
const TYPE_VALUE_LABELS: Record<string, string> = {
  city: '城市',
  character: '角色',
  creature: '生物',
  taxon: '分类',
  'history-event': '历史事件'
};
const DATE_PART_LABELS: Record<string, string> = {
  calendar: '历法',
  year: '年',
  month: '月',
  day: '日',
  era: '纪元',
  time: '时间'
};

function isScalar(value: unknown): value is string | number | boolean {
  return (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

function isScalarArray(value: unknown[]): boolean {
  return value.every((item) => isScalar(item) || item === null);
}

function isScalarRecord(value: Record<string, unknown>): boolean {
  return Object.values(value).every((item) => isScalar(item) || item === null);
}

function looksLikeDate(value: Record<string, unknown>): boolean {
  const keys = Object.keys(value);
  return (
    keys.length > 0 &&
    keys.every((key) =>
      ['calendar', 'year', 'month', 'day', 'era', 'time'].includes(key)
    )
  );
}

function kindFor(key: string, value: unknown): FieldKind {
  if (READONLY_KEYS.has(key)) {
    return 'readonly';
  }
  if (key === 'color') {
    return 'color';
  }
  if (typeof value === 'boolean') {
    return 'boolean';
  }
  if (Array.isArray(value)) {
    return isScalarArray(value) || value.length === 0 ? 'tags' : 'json';
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (DATE_FIELDS[key] || looksLikeDate(record)) {
      return 'date';
    }
    return isScalarRecord(record) ? 'record' : 'json';
  }
  if (value === null || value === undefined) {
    if (DATE_FIELDS[key]) {
      return 'date';
    }
    if (NUMBER_KEYS.has(key)) {
      return 'number';
    }
  }
  if (typeof value === 'number') {
    return 'number';
  }
  if (TAG_KEYS.has(key)) {
    return 'tags';
  }
  if (typeof value === 'string') {
    if (TEXTAREA_KEYS.has(key) || value.includes('\n') || value.length > 96) {
      return 'textarea';
    }
  }
  return 'text';
}

function textValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  return isScalar(value) ? String(value) : formatFrontmatterValue(value);
}

function readonlyValue(key: string, value: unknown): string {
  if (key === 'type' && typeof value === 'string') {
    const label = TYPE_VALUE_LABELS[value];
    return label ? `${label} (${value})` : value;
  }
  return formatFrontmatterValue(value);
}

function populationHint(value: unknown): string {
  const text = textValue(value).trim();
  if (!text) {
    return '';
  }
  const number = Number(text);
  return Number.isFinite(number)
    ? formatPopulation(number).replace(/\s+/g, '')
    : '';
}

function TagEditor({
  values,
  onChange
}: {
  values: unknown[];
  onChange: (value: unknown[]) => void;
}) {
  const [draft, setDraft] = useState('');
  const tags = values.map((item) => textValue(item));

  const commit = () => {
    const text = draft.trim();
    if (!text) {
      return;
    }
    if (!tags.includes(text)) {
      onChange([...values, text]);
    }
    setDraft('');
  };

  return (
    <div className="property-tags">
      {values.map((item, index) => (
        <span className="property-chip" key={`${textValue(item)}-${index}`}>
          {textValue(item)}
          <button
            type="button"
            aria-label="移除"
            onClick={() => onChange(values.filter((_, itemIndex) => itemIndex !== index))}
          >
            <X size={10} />
          </button>
        </span>
      ))}
      <input
        className="property-tag-input"
        value={draft}
        placeholder="添加"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ',') {
            event.preventDefault();
            commit();
          } else if (event.key === 'Backspace' && !draft && values.length > 0) {
            onChange(values.slice(0, -1));
          }
        }}
      />
    </div>
  );
}

function RecordRow({
  name,
  value,
  keyPlaceholder,
  valuePlaceholder,
  onRename,
  onValue,
  onRemove
}: {
  name: string;
  value: unknown;
  keyPlaceholder: string;
  valuePlaceholder: string;
  onRename: (next: string) => void;
  onValue: (next: unknown) => void;
  onRemove: () => void;
}) {
  const [keyDraft, setKeyDraft] = useState(name);

  useEffect(() => {
    setKeyDraft(name);
  }, [name]);

  return (
    <div className="property-record-row">
      <input
        className="property-input property-record-key"
        value={keyDraft}
        placeholder={keyPlaceholder}
        onChange={(event) => setKeyDraft(event.target.value)}
        onBlur={() => {
          const next = keyDraft.trim();
          if (next && next !== name) {
            onRename(next);
          } else if (!next) {
            setKeyDraft(name);
          }
        }}
      />
      <input
        className="property-input"
        value={textValue(value)}
        placeholder={valuePlaceholder}
        onChange={(event) => onValue(event.target.value)}
      />
      <button
        type="button"
        className="icon-button tiny danger"
        title="移除"
        onClick={onRemove}
      >
        <Trash2 size={12} />
      </button>
    </div>
  );
}

function RecordEditor({
  value,
  addLabel,
  keyPlaceholder,
  valuePlaceholder,
  newKeyPrefix,
  onChange
}: {
  value: Record<string, unknown>;
  addLabel: string;
  keyPlaceholder: string;
  valuePlaceholder: string;
  newKeyPrefix: string;
  onChange: (value: Record<string, unknown>) => void;
}) {
  const entries = Object.entries(value);

  const renameKey = (oldKey: string, nextKey: string) => {
    if (oldKey === nextKey || nextKey in value) {
      return;
    }
    const next: Record<string, unknown> = {};
    for (const [key, item] of entries) {
      next[key === oldKey ? nextKey : key] = item;
    }
    onChange(next);
  };

  return (
    <div className="property-records">
      {entries.map(([key, item]) => (
        <RecordRow
          key={key}
          name={key}
          value={item}
          keyPlaceholder={keyPlaceholder}
          valuePlaceholder={valuePlaceholder}
          onRename={(nextKey) => renameKey(key, nextKey)}
          onValue={(nextValue) => onChange({ ...value, [key]: nextValue })}
          onRemove={() => {
            const next = { ...value };
            delete next[key];
            onChange(next);
          }}
        />
      ))}
      <button
        type="button"
        className="text-button property-add-record"
        onClick={() => {
          let index = 1;
          let key = newKeyPrefix;
          while (key in value) {
            index += 1;
            key = `${newKeyPrefix} ${index}`;
          }
          onChange({ ...value, [key]: '' });
        }}
      >
        <Plus size={11} />
        {addLabel}
      </button>
    </div>
  );
}

function DateEditor({
  fieldKey,
  value,
  onChange
}: {
  fieldKey: string;
  value: unknown;
  onChange: (value: Record<string, unknown> | null) => void;
}) {
  const record =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const dateKeys = ['calendar', 'year', 'month', 'day', 'era', 'time'];
  const baseFields = DATE_FIELDS[fieldKey];
  const fields = baseFields
    ? [
        ...baseFields,
        ...Object.keys(record).filter(
          (key) => dateKeys.includes(key) && !baseFields.includes(key)
        )
      ]
    : Object.keys(record).filter((key) => dateKeys.includes(key));

  const update = (key: string, next: string) => {
    const current = record[key];
    const parsed =
      typeof current === 'number' && next.trim() && Number.isFinite(Number(next))
        ? Number(next)
        : next;
    const nextRecord = { ...record };
    if (next.trim()) {
      nextRecord[key] = parsed;
    } else {
      delete nextRecord[key];
    }
    onChange(Object.keys(nextRecord).length > 0 ? nextRecord : null);
  };

  return (
    <div className="property-date">
      {fields.map((key) => (
        <label className="property-date-field" key={key}>
          <span>{DATE_PART_LABELS[key] ?? key}</span>
          <input
            className="property-input"
            value={textValue(record[key])}
            placeholder={DATE_PART_LABELS[key] ?? key}
            onChange={(event) => update(key, event.target.value)}
          />
        </label>
      ))}
    </div>
  );
}

function JsonEditor({
  value,
  onChange
}: {
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const [draft, setDraft] = useState(() => JSON.stringify(value, null, 2));
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setDraft(JSON.stringify(value, null, 2));
    setInvalid(false);
  }, [value]);

  return (
    <textarea
      className={`property-input property-textarea property-json${invalid ? ' invalid' : ''}`}
      value={draft}
      rows={4}
      spellCheck={false}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        try {
          onChange(JSON.parse(draft));
          setInvalid(false);
        } catch {
          setInvalid(true);
        }
      }}
    />
  );
}

function ColorEditor({
  value,
  onChange
}: {
  value: unknown;
  onChange: (value: string) => void;
}) {
  const text = textValue(value);
  const valid = /^#[0-9a-f]{6}$/i.test(text) ? text : '#000000';

  return (
    <div className="property-color">
      <input
        type="color"
        value={valid}
        aria-label="选择颜色"
        onChange={(event) => onChange(event.target.value)}
      />
      <input
        className="property-input"
        value={text}
        placeholder="#RRGGBB"
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function PropertyEditor({
  fieldKey,
  value,
  onChange
}: {
  fieldKey: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const kind = kindFor(fieldKey, value);
  if (kind === 'readonly') {
    return <span className="property-readonly">{readonlyValue(fieldKey, value)}</span>;
  }
  if (kind === 'boolean') {
    return (
      <label className="checkbox property-checkbox">
        <input
          type="checkbox"
          checked={value === true}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>{value === true ? '是' : '否'}</span>
      </label>
    );
  }
  if (kind === 'tags') {
    const values = Array.isArray(value) ? value : value ? [value] : [];
    return <TagEditor values={values} onChange={onChange} />;
  }
  if (kind === 'number') {
    const hint = fieldKey === 'population' ? populationHint(value) : '';
    return (
      <div className="property-number">
        <input
          className="property-input"
          type="number"
          value={typeof value === 'number' ? value : textValue(value)}
          placeholder="未设置"
          onChange={(event) => {
            const text = event.target.value;
            const parsed = Number(text);
            onChange(text.trim() === '' || !Number.isFinite(parsed) ? null : parsed);
          }}
        />
        {hint && (
          <span className="property-number-hint" title="按中文单位显示">
            {hint}
          </span>
        )}
      </div>
    );
  }
  if (kind === 'color') {
    return <ColorEditor value={value} onChange={onChange} />;
  }
  if (kind === 'date') {
    return (
      <DateEditor
        fieldKey={fieldKey}
        value={value}
        onChange={(next) => onChange(next)}
      />
    );
  }
  if (kind === 'record') {
    const record =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
    const otherNames = fieldKey === 'nameOther';
    return (
      <RecordEditor
        value={record}
        addLabel={otherNames ? '添加语言' : '添加键值'}
        keyPlaceholder={otherNames ? '语言' : '键'}
        valuePlaceholder={otherNames ? '名称' : '值'}
        newKeyPrefix={otherNames ? '新语言' : '新条目'}
        onChange={(next) => onChange(next)}
      />
    );
  }
  if (kind === 'json') {
    return <JsonEditor value={value} onChange={onChange} />;
  }
  if (kind === 'textarea') {
    return (
      <textarea
        className="property-input property-textarea"
        value={textValue(value)}
        rows={3}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  return (
    <input
      className="property-input"
      value={textValue(value)}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function FrontmatterPanel({
  info,
  onUpdateField,
  onEditSource,
  onHide
}: Props) {
  return (
    <section className="frontmatter-panel" aria-label="属性">
      <div className="frontmatter-header">
        <span className="frontmatter-title">
          <Braces size={13} />
          属性
        </span>
        <span className="frontmatter-badge">可编辑</span>
        <span className="frontmatter-spacer" />
        <button type="button" className="text-button" onClick={onEditSource}>
          <PencilLine size={12} />
          在原文中编辑
        </button>
        <button
          type="button"
          className="button small frontmatter-hide"
          onClick={onHide}
          title="隐藏属性面板"
        >
          <EyeOff size={12} />
          隐藏
        </button>
      </div>
      {info.error ? (
        <div className="inline-error">
          <span>{info.error}</span>
        </div>
      ) : info.fields.length === 0 ? (
        <div className="frontmatter-empty">
          <AlignLeft size={13} />
          <span>没有属性</span>
        </div>
      ) : (
        <div className="property-grid">
          {info.fields.map((field) => {
            const label = FIELD_LABELS[field.key];
            return (
              <div key={field.key} className="property-row">
                <span
                  className={label ? 'property-key-label' : 'property-key-unknown'}
                  title={label ? `${label} (${field.key})` : field.key}
                >
                  {label ?? field.key}
                </span>
                <div className="property-control">
                  <PropertyEditor
                    fieldKey={field.key}
                    value={field.value}
                    onChange={(value) => onUpdateField(field.key, value)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}