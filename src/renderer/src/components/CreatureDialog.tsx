import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bug,
  ChevronDown,
  ChevronRight,
  Loader2
} from 'lucide-react';
import type {
  CreatureSnapshot,
  CreatureSpeciesNode,
  CreatureTaxonNode
} from '@shared/types';
import { DEFAULT_CREATURE_LEVELS } from '@shared/creatures';
import { validateEntryName } from '@shared/paths';
import type { CreatureDialogRequest } from '../state/types';

interface Props {
  request: CreatureDialogRequest | null;
  onClose: () => void;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function suggestionsFor(
  snapshot: CreatureSnapshot | null,
  depth: number,
  values: string[]
): string[] {
  if (!snapshot) {
    return [];
  }
  let node: CreatureTaxonNode = snapshot.tree;
  for (let index = 0; index < depth; index += 1) {
    const name = values[index]?.trim();
    if (!name) {
      return [];
    }
    const child = node.children.find(
      (item): item is CreatureTaxonNode => item.kind === 'taxon' && item.name === name
    );
    if (!child) {
      return [];
    }
    node = child;
  }
  return node.children
    .filter((item): item is CreatureTaxonNode => item.kind === 'taxon')
    .map((item) => item.name)
    .slice(0, 60);
}

function speciesSuggestionsFor(
  snapshot: CreatureSnapshot | null,
  values: string[]
): string[] {
  if (!snapshot) {
    return [];
  }
  let node: CreatureTaxonNode = snapshot.tree;
  for (const value of values) {
    const name = value.trim();
    if (!name) {
      return [];
    }
    const child = node.children.find(
      (item): item is CreatureTaxonNode => item.kind === 'taxon' && item.name === name
    );
    if (!child) {
      return [];
    }
    node = child;
  }
  return node.children
    .filter((item): item is CreatureSpeciesNode => item.kind === 'species')
    .map((item) => item.name)
    .slice(0, 60);
}

function CreatureComboBox({
  value,
  suggestions,
  placeholder,
  autoFocus,
  onChange
}: {
  value: string;
  suggestions: string[];
  placeholder: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [placement, setPlacement] = useState<'down' | 'up'>('down');
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHighlight(-1);
  }, [suggestions, value]);

  useLayoutEffect(() => {
    if (!open || !inputRef.current) {
      return;
    }
    const rect = inputRef.current.getBoundingClientRect();
    const scroller = inputRef.current
      .closest('.creature-form-scroll')
      ?.getBoundingClientRect();
    const bottom = scroller?.bottom ?? window.innerHeight;
    const height = Math.min(168, suggestions.length * 26 + 6);
    setPlacement(bottom - rect.bottom < height + 8 ? 'up' : 'down');
  }, [open, suggestions.length]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, []);

  const choose = (item: string) => {
    onChange(item);
    inputRef.current?.focus();
    setOpen(false);
  };

  return (
    <div className="creature-combo" ref={containerRef}>
      <input
        ref={inputRef}
        className="input creature-combo-input"
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setHighlight(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            event.stopPropagation();
            if (suggestions.length === 0) {
              return;
            }
            setOpen(true);
            setHighlight((prev) => Math.min(prev + 1, suggestions.length - 1));
            return;
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault();
            event.stopPropagation();
            if (suggestions.length === 0) {
              return;
            }
            setOpen(true);
            setHighlight((prev) => Math.max(prev - 1, 0));
            return;
          }
          if (event.key === 'Enter' && open) {
            event.preventDefault();
            event.stopPropagation();
            const item = suggestions[highlight];
            if (item) {
              choose(item);
            }
            return;
          }
          if (event.key === 'Escape' && open) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
          }
        }}
      />
      {suggestions.length > 0 && (
        <button
          type="button"
          className="creature-combo-toggle"
          tabIndex={-1}
          title="展开建议"
          onMouseDown={(event) => {
            event.preventDefault();
            if (document.activeElement === inputRef.current && open) {
              setOpen(false);
              return;
            }
            inputRef.current?.focus();
            setOpen(true);
          }}
        >
          <ChevronDown size={12} />
        </button>
      )}
      {open && suggestions.length > 0 && (
        <div className={`creature-combo-menu ${placement}`} role="listbox">
          {suggestions.map((item, index) => (
            <button
              type="button"
              role="option"
              aria-selected={index === highlight}
              className={`creature-combo-option${index === highlight ? ' active' : ''}`}
              key={item}
              onMouseDown={(event) => {
                event.preventDefault();
                choose(item);
              }}
              onMouseEnter={() => setHighlight(index)}
            >
              {item}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function CreatureDialog({ request, onClose }: Props) {
  const [name, setName] = useState('');
  const [values, setValues] = useState<string[]>([]);
  const [summary, setSummary] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!request) {
      return;
    }
    const levels = request.snapshot?.levels ?? [...DEFAULT_CREATURE_LEVELS];
    const initial = request.initialTaxonPath ?? [];
    setName('');
    setValues(levels.slice(0, -1).map((_, index) => initial[index] ?? ''));
    setSummary('');
    setError(null);
    setSubmitting(false);
  }, [request]);

  const levels = request?.snapshot?.levels ?? [...DEFAULT_CREATURE_LEVELS];
  const suggestions = useMemo(
    () =>
      levels
        .slice(0, -1)
        .map((_, index) => suggestionsFor(request?.snapshot ?? null, index, values)),
    [levels, request?.snapshot, values]
  );
  const speciesSuggestions = useMemo(
    () => speciesSuggestionsFor(request?.snapshot ?? null, values),
    [request?.snapshot, values]
  );

  if (!request) {
    return null;
  }

  const submit = async () => {
    if (submitting) {
      return;
    }
    const nameError = validateEntryName(name);
    if (nameError) {
      setError(nameError);
      return;
    }
    const levelsError = values
      .map((value, index) => {
        const valueError = validateEntryName(value.trim());
        return valueError ? `第 ${index + 1} 级: ${valueError}` : null;
      })
      .find((item) => item !== null);
    if (levelsError) {
      setError(levelsError);
      return;
    }
    const taxonPath = values.map((value) => value.trim());
    const targetPath = `${request.section.path}/${taxonPath.join('/')}/${name.trim()}`;
    if (request.snapshot?.species.some((item) => item.path === targetPath)) {
      setError('这个分类下已有同名物种');
      return;
    }
    const prefix = `${request.section.path}`;
    let current = prefix;
    for (const value of taxonPath) {
      current = `${current}/${value}`;
      if (
        request.snapshot?.species.some(
          (item) => item.path === current && item.depth < 7
        )
      ) {
        setError(`「${value}」已经是物种目录, 不能继续作为分类`);
        return;
      }
    }
    setSubmitting(true);
    setError(null);
    try {
      await request.submit({ name: name.trim(), taxonPath, summary });
      onClose();
    } catch (submitError) {
      setError(messageOf(submitError));
    } finally {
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
      <div
        className="modal creature-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="creature-dialog-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !submitting) {
            onClose();
          }
          if (
            event.key === 'Enter' &&
            !event.shiftKey &&
            (event.target as HTMLElement).tagName !== 'TEXTAREA'
          ) {
            event.preventDefault();
            void submit();
          }
        }}
      >
        <div className="creature-modal-head">
          <span className="creature-modal-icon">
            <Bug size={18} />
          </span>
          <div>
            <h2 id="creature-dialog-title" className="modal-title">
              新建物种
            </h2>
            <p className="modal-description">
              七级分类都要填写, 缺失的目录会自动创建.
            </p>
          </div>
        </div>

        <div className="creature-form-scroll">
          <div className="field">
            <span className="field-label">物种名 · {levels.at(-1)}</span>
            <CreatureComboBox
              value={name}
              suggestions={speciesSuggestions}
              placeholder="例如 家猫"
              autoFocus
              onChange={(value) => {
                setName(value);
                setError(null);
              }}
            />
          </div>

          <div className="creature-form-section-title">
            上级分类 · {levels.slice(0, -1).join(' / ')}
          </div>
          <div className="creature-form-levels">
            {levels.slice(0, -1).map((level, index) => (
              <div className="creature-form-level" key={`${level}-${index}`}>
                <span className="creature-form-level-index">{index + 1}</span>
                <span className="creature-form-level-label">{level}</span>
                <CreatureComboBox
                  value={values[index] ?? ''}
                  suggestions={suggestions[index] ?? []}
                  placeholder={`填写${level}`}
                  onChange={(value) => {
                    const next = [...values];
                    next[index] = value;
                    for (let later = index + 1; later < next.length; later += 1) {
                      next[later] = '';
                    }
                    setValues(next);
                    setError(null);
                  }}
                />
              </div>
            ))}
          </div>

          <div className="creature-form-preview">
            <span>{request.section.path}</span>
            {values
              .filter((value) => value.trim())
              .map((value, index) => (
                <span className="creature-form-preview-part" key={`${value}-${index}`}>
                  <ChevronRight size={11} />
                  {value.trim()}
                </span>
              ))}
            <span className="creature-form-preview-part">
              <ChevronRight size={11} />
              {name.trim() || '新物种'}
            </span>
          </div>

          <label className="field">
            <span className="field-label">简介</span>
            <textarea
              className="input creature-form-summary"
              rows={2}
              value={summary}
              placeholder="一句话描述这种生物"
              onChange={(event) => setSummary(event.target.value)}
            />
          </label>
        </div>

        {error && (
          <div className="inline-error">
            <AlertCircle size={14} />
            <span>{error}</span>
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="button" onClick={onClose} disabled={submitting}>
            取消
          </button>
          <button
            type="button"
            className="button primary"
            onClick={() => void submit()}
            disabled={submitting}
          >
            {submitting && <Loader2 size={13} className="spin" />}
            创建物种
          </button>
        </div>
      </div>
    </div>
  );
}