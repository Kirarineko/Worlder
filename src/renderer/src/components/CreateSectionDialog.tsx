import { useState } from 'react';
import {
  Archive,
  BookOpen,
  Building2,
  Clock3,
  Compass,
  FlaskConical,
  FolderTree,
  Loader2,
  Map,
  Plus,
  ScrollText,
  Sparkles,
  Swords,
  X,
  Users
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { CreateSectionInput, CustomSectionPreset } from '@shared/types';
import { SECTION_ICON_OPTIONS, type SectionIconId } from '@shared/sections';
import { validateEntryName } from '@shared/paths';

const ICONS: Record<SectionIconId, LucideIcon> = {
  BookOpen,
  FolderTree,
  ScrollText,
  Users,
  Building2,
  Map,
  Clock3,
  Compass,
  Sparkles,
  FlaskConical,
  Swords,
  Archive
};

const PRESETS: Array<{ id: CustomSectionPreset; title: string; description: string }> = [
  { id: 'custom-tree', title: '文件树', description: '按文件夹和文档组织内容' },
  { id: 'custom-card', title: '卡片', description: '用标题, 简介和标签浏览条目' },
  { id: 'custom-timeline', title: '时间线', description: '按日期排列条目' }
];

interface Props {
  onClose: () => void;
  onCreate: (input: CreateSectionInput) => Promise<void>;
}

export function CreateSectionDialog({ onClose, onCreate }: Props) {
  const [title, setTitle] = useState('');
  const [path, setPath] = useState('');
  const [preset, setPreset] = useState<CustomSectionPreset>('custom-tree');
  const [icon, setIcon] = useState<SectionIconId>('BookOpen');
  const [facetGroups, setFacetGroups] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const cleanTitle = title.trim();
    const cleanPath = path.trim();
    if (!cleanTitle || cleanTitle.length > 120 || /[\r\n\t]/.test(cleanTitle)) {
      setError('板块名称不能为空, 且不能超过 120 个字符');
      return;
    }
    const pathError = validateEntryName(cleanPath);
    if (pathError) {
      setError(pathError);
      return;
    }
    const groups = facetGroups.map((group) => group.trim()).filter(Boolean);
    if (groups.length > 12 || groups.some((group) => group.length > 40 || /[\r\n\t]/.test(group))) {
      setError('标签组最多 12 个, 名称不能超过 40 个字符');
      return;
    }
    if (new Set(groups).size !== groups.length) {
      setError('标签组名称不能重复');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        title: cleanTitle,
        path: cleanPath,
        icon,
        preset,
        facetGroups: preset === 'custom-card' || preset === 'custom-timeline' ? groups : []
      });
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
        className="modal section-create-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-section-title"
        onSubmit={(event) => void submit(event)}
      >
        <div className="section-create-heading">
          <div>
            <h2 id="create-section-title" className="modal-title">新建板块</h2>
            <p className="modal-description">选择内容结构, 并设置在侧栏中显示的名称和图标.</p>
          </div>
          <button type="button" className="icon-button" title="关闭" onClick={onClose} disabled={submitting}>
            <X size={16} />
          </button>
        </div>

        <label className="field modal-field">
          <span className="field-label">板块名称</span>
          <input className="input" autoFocus value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} placeholder="例如: 势力" />
        </label>
        <label className="field modal-field">
          <span className="field-label">目录名称</span>
          <input className="input" value={path} maxLength={120} onChange={(event) => setPath(event.target.value)} placeholder="例如: 势力" />
          <span className="field-hint">将在世界目录下创建此文件夹.</span>
        </label>

        <div className="field modal-field">
          <span className="field-label">板块预设</span>
          <div className="section-preset-options">
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`section-preset-option ${preset === item.id ? 'active' : ''}`}
                aria-pressed={preset === item.id}
                onClick={() => setPreset(item.id)}
              >
                <span>{item.title}</span>
                <small>{item.description}</small>
              </button>
            ))}
          </div>
        </div>

        <div className="field modal-field">
          <span className="field-label">图标</span>
          <div className="section-icon-options">
            {SECTION_ICON_OPTIONS.map((item) => {
              const Icon = ICONS[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`section-icon-option ${icon === item.id ? 'active' : ''}`}
                  title={item.label}
                  aria-label={item.label}
                  aria-pressed={icon === item.id}
                  onClick={() => setIcon(item.id)}
                >
                  <Icon size={16} />
                </button>
              );
            })}
          </div>
        </div>

        {(preset === 'custom-card' || preset === 'custom-timeline') && (
          <div className="field modal-field">
            <div className="section-groups-heading">
              <span className="field-label">标签组</span>
              <button type="button" className="text-button" onClick={() => setFacetGroups((items) => [...items, ''])}>
                <Plus size={12} />
                添加标签组
              </button>
            </div>
            {facetGroups.length === 0 ? (
              <span className="field-hint">标签组可用于整理标签和筛选条目.</span>
            ) : (
              <div className="section-groups-list">
                {facetGroups.map((group, index) => (
                  <div className="section-group-row" key={index}>
                    <input
                      className="input"
                      value={group}
                      maxLength={40}
                      placeholder={`标签组 ${index + 1}`}
                      onChange={(event) =>
                        setFacetGroups((items) => items.map((item, itemIndex) => itemIndex === index ? event.target.value : item))
                      }
                    />
                    <button
                      type="button"
                      className="icon-button"
                      title="移除标签组"
                      onClick={() => setFacetGroups((items) => items.filter((_, itemIndex) => itemIndex !== index))}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {error && <div className="inline-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="button" onClick={onClose} disabled={submitting}>取消</button>
          <button type="submit" className="button primary" disabled={submitting}>
            {submitting && <Loader2 size={13} className="spin" />}
            创建板块
          </button>
        </div>
      </form>
    </div>
  );
}
