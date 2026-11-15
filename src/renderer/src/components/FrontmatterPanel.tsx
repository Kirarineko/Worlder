import { AlignLeft, Braces, EyeOff, PencilLine } from 'lucide-react';
import type { FrontmatterInfo } from '@shared/frontmatter';
import { formatFrontmatterValue } from '@shared/frontmatter';

interface Props {
  info: FrontmatterInfo;
  onEditSource: () => void;
  onHide: () => void;
}

export function FrontmatterPanel({ info, onEditSource, onHide }: Props) {
  return (
    <section className="frontmatter-panel" aria-label="YAML 属性">
      <div className="frontmatter-header">
        <span className="frontmatter-title">
          <Braces size={13} />
          属性
        </span>
        <span className="frontmatter-badge">YAML</span>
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
          {info.fields.map((field) => (
            <div key={field.key} className="property-row">
              <span className="property-key">{field.key}</span>
              <span className="property-value">
                {Array.isArray(field.value) ? (
                  field.value.length === 0 ? (
                    <span className="muted">空</span>
                  ) : (
                    field.value.map((item, index) => (
                      <span className="property-chip" key={`${field.key}-${index}`}>
                        {formatFrontmatterValue(item)}
                      </span>
                    ))
                  )
                ) : (
                  formatFrontmatterValue(field.value)
                )}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}