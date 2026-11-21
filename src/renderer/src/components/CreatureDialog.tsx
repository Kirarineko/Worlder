import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Bug, ChevronRight, Loader2 } from 'lucide-react';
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
          <label className="field">
            <span className="field-label">物种名 · {levels.at(-1)}</span>
            <input
              className="input"
              value={name}
              autoFocus
              list="creature-species-name"
              placeholder="例如 家猫"
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />
            <datalist id="creature-species-name">
              {speciesSuggestions.map((item) => (
                <option value={item} key={item} />
              ))}
            </datalist>
          </label>

          <div className="creature-form-section-title">
            上级分类 · {levels.slice(0, -1).join(' / ')}
          </div>
          <div className="creature-form-levels">
            {levels.slice(0, -1).map((level, index) => (
              <label className="creature-form-level" key={`${level}-${index}`}>
                <span className="creature-form-level-index">{index + 1}</span>
                <span className="creature-form-level-label">{level}</span>
                <input
                  className="input"
                  value={values[index] ?? ''}
                  list={`creature-level-${index}`}
                  placeholder={`填写${level}`}
                  onChange={(event) => {
                    const next = [...values];
                    next[index] = event.target.value;
                    for (let later = index + 1; later < next.length; later += 1) {
                      next[later] = '';
                    }
                    setValues(next);
                    setError(null);
                  }}
                />
                <datalist id={`creature-level-${index}`}>
                  {suggestions[index]?.map((item) => (
                    <option value={item} key={item} />
                  ))}
                </datalist>
              </label>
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