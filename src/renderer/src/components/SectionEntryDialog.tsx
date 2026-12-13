import { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type {
  CreateSectionEntryInput,
  SectionEntry,
  SectionInfo,
  UpdateSectionEntryInput
} from '@shared/types';
import { validateEntryName } from '@shared/paths';

interface Props {
  section: SectionInfo;
  entry: SectionEntry | null;
  onClose: () => void;
  onCreate: (input: CreateSectionEntryInput) => Promise<void>;
  onUpdate: (input: UpdateSectionEntryInput) => Promise<void>;
}

function initialTags(entry: SectionEntry | null, groupId: string): string {
  const tags = entry?.data?.tags;
  if (!tags || typeof tags !== 'object' || Array.isArray(tags)) {
    return '';
  }
  const values = (tags as Record<string, unknown>)[groupId];
  if (Array.isArray(values)) {
    return values.filter((value): value is string => typeof value === 'string').join(', ');
  }
  return typeof values === 'string' ? values : '';
}

export function SectionEntryDialog({ section, entry, onClose, onCreate, onUpdate }: Props) {
  const [name, setName] = useState(entry?.dirName ?? '');
  const [title, setTitle] = useState(entry?.name ?? '');
  const [description, setDescription] = useState(
    typeof entry?.data?.description === 'string' ? entry.data.description : ''
  );
  const [date, setDate] = useState(
    typeof entry?.data?.date === 'string' ? entry.data.date : ''
  );
  const [tagValues, setTagValues] = useState<Record<string, string>>(() =>
    Object.fromEntries((section.facetGroups ?? []).map((group) => [group.id, initialTags(entry, group.id)]))
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const isTimeline = section.preset === 'custom-timeline';

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const cleanName = name.trim();
    const nameError = entry ? null : validateEntryName(cleanName);
    if (nameError) {
      setError(nameError);
      return;
    }
    const cleanTitle = title.trim();
    if (!cleanTitle || cleanTitle.length > 120 || /[\r\n\t]/.test(cleanTitle)) {
      setError('标题不能为空, 且不能超过 120 个字符');
      return;
    }
    if (description.length > 4000) {
      setError('简介不能超过 4000 个字符');
      return;
    }
    if (date.length > 100 || /[\r\n\t]/.test(date)) {
      setError('日期不能超过 100 个字符');
      return;
    }
    const tags = Object.fromEntries(
      (section.facetGroups ?? []).map((group) => [
        group.id,
        (tagValues[group.id] ?? '')
          .split(',')
          .map((value) => value.trim())
          .filter(Boolean)
          .slice(0, 30)
      ])
    );
    setSubmitting(true);
    setError(null);
    try {
      if (entry) {
        await onUpdate({
          sectionId: section.id,
          path: entry.path,
          title: cleanTitle,
          description,
          ...(isTimeline ? { date: date.trim() } : {}),
          tags
        });
      } else {
        await onCreate({
          sectionId: section.id,
          name: cleanName,
          title: cleanTitle,
          description,
          ...(isTimeline ? { date: date.trim() } : {}),
          tags
        });
      }
      onClose();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : String(submitError));
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <form
        className="modal section-entry-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="section-entry-title"
        onSubmit={(event) => void submit(event)}
      >
        <div className="section-create-heading">
          <div>
            <h2 id="section-entry-title" className="modal-title">{entry ? '编辑条目' : '新建条目'}</h2>
            <p className="modal-description">{section.title} / {entry?.dirName ?? '新条目'}</p>
          </div>
          <button type="button" className="icon-button" title="关闭" onClick={onClose} disabled={submitting}>
            <X size={16} />
          </button>
        </div>
        {!entry && (
          <label className="field modal-field">
            <span className="field-label">目录名称</span>
            <input className="input" autoFocus value={name} maxLength={120} onChange={(event) => setName(event.target.value)} placeholder="用于文件夹名称" />
          </label>
        )}
        <label className="field modal-field">
          <span className="field-label">标题</span>
          <input className="input" autoFocus={Boolean(entry)} value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="卡片标题" />
        </label>
        {isTimeline && (
          <label className="field modal-field">
            <span className="field-label">日期</span>
            <input className="input" value={date} maxLength={100} onChange={(event) => setDate(event.target.value)} placeholder="例如: 第三纪元 18 年" />
          </label>
        )}
        <label className="field modal-field">
          <span className="field-label">简介</span>
          <textarea className="input section-entry-description" value={description} maxLength={4000} onChange={(event) => setDescription(event.target.value)} placeholder="简短描述" />
        </label>
        {(section.facetGroups ?? []).map((group) => (
          <label className="field modal-field" key={group.id}>
            <span className="field-label">{group.label}</span>
            <input
              className="input"
              value={tagValues[group.id] ?? ''}
              onChange={(event) => setTagValues((current) => ({ ...current, [group.id]: event.target.value }))}
              placeholder="多个标签用逗号分隔"
            />
          </label>
        ))}
        {error && <div className="inline-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="button" onClick={onClose} disabled={submitting}>取消</button>
          <button type="submit" className="button primary" disabled={submitting}>
            {submitting && <Loader2 size={13} className="spin" />}
            {entry ? '保存' : '创建'}
          </button>
        </div>
      </form>
    </div>
  );
}
