import { useState } from 'react';
import { Check, Loader2, Send } from 'lucide-react';
import type {
  AssistantQuestion,
  AssistantQuestionAnswer,
  AssistantQuestionField
} from '@shared/assistant';

interface QuestionDraft {
  selected: string[];
  custom: string;
}

function initialDrafts(question: AssistantQuestion): Record<string, QuestionDraft> {
  return Object.fromEntries(
    question.fields.map((field) => [field.key, { selected: [], custom: '' }])
  );
}

function hasAnswer(draft: QuestionDraft | undefined): boolean {
  return Boolean(draft && (draft.selected.length > 0 || draft.custom.trim()));
}

function answerFromDrafts(
  fields: AssistantQuestionField[],
  drafts: Record<string, QuestionDraft>
): AssistantQuestionAnswer {
  const answer: AssistantQuestionAnswer = {};
  for (const field of fields) {
    const draft = drafts[field.key] ?? { selected: [], custom: '' };
    const custom = draft.custom.trim();
    if (field.multiple) {
      const values = [...draft.selected];
      if (custom) {
        values.push(draft.selected.length > 0 ? `补充: ${custom}` : custom);
      }
      answer[field.key] = values;
      continue;
    }
    const selected = draft.selected[0];
    answer[field.key] = custom
      ? selected
        ? `${selected}\n补充: ${custom}`
        : custom
      : selected ?? '';
  }
  return answer;
}

export function AssistantQuestionComposer({
  question,
  onSubmit,
  onCancel
}: {
  question: AssistantQuestion;
  onSubmit: (answer: AssistantQuestionAnswer) => Promise<boolean>;
  onCancel: () => Promise<boolean>;
}) {
  const [drafts, setDrafts] = useState<Record<string, QuestionDraft>>(() =>
    initialDrafts(question)
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSubmit = question.fields.every((field) => hasAnswer(drafts[field.key]));

  const updateDraft = (key: string, patch: Partial<QuestionDraft>) => {
    setDrafts((current) => ({
      ...current,
      [key]: { ...(current[key] ?? { selected: [], custom: '' }), ...patch }
    }));
    setError(null);
  };

  const toggleOption = (field: AssistantQuestionField, value: string) => {
    setDrafts((current) => {
      const draft = current[field.key] ?? { selected: [], custom: '' };
      const selected = field.multiple
        ? draft.selected.includes(value)
          ? draft.selected.filter((item) => item !== value)
          : [...draft.selected, value]
        : draft.selected.includes(value)
          ? []
          : [value];
      return {
        ...current,
        [field.key]: { ...draft, selected }
      };
    });
    setError(null);
  };

  const submit = async () => {
    if (!canSubmit || submitting) {
      return;
    }
    setSubmitting(true);
    setError(null);
    const ok = await onSubmit(answerFromDrafts(question.fields, drafts));
    if (!ok) {
      setError('回答提交失败, 请重试.');
    }
    setSubmitting(false);
  };

  return (
    <div className="assistant-composer assistant-question-composer">
      <div className="assistant-question-head">
        <div>
          <span className="assistant-question-kicker">助手提问</span>
          <span className="assistant-question-count">
            {question.fields.length > 1 ? `${question.fields.length} 个问题` : '请选择或补充'}
          </span>
        </div>
        <button
          type="button"
          className="text-button"
          disabled={submitting}
          onClick={() => void onCancel()}
        >
          跳过
        </button>
      </div>
      <div className="assistant-question-list">
        {question.fields.map((field, fieldIndex) => {
          const draft = drafts[field.key] ?? { selected: [], custom: '' };
          return (
            <section className="assistant-question-field" key={field.key}>
              <div className="assistant-question-title-row">
                <span className="assistant-question-title">
                  {field.title || `问题 ${fieldIndex + 1}`}
                </span>
                {field.multiple && (
                  <span className="assistant-question-multi">可多选</span>
                )}
              </div>
              {field.description && (
                <p className="assistant-question-text">{field.description}</p>
              )}
              {field.options.length > 0 && (
                <div className="assistant-question-options">
                  {field.options.map((option) => {
                    const selected = draft.selected.includes(option.value);
                    return (
                      <button
                        type="button"
                        key={option.value}
                        className={`assistant-question-option${
                          selected ? ' selected' : ''
                        }`}
                        aria-pressed={selected}
                        onClick={() => toggleOption(field, option.value)}
                      >
                        <span className="assistant-question-option-check">
                          {selected && <Check size={12} />}
                        </span>
                        <span className="assistant-question-option-text">
                          <span className="assistant-question-option-label">
                            {option.label}
                          </span>
                          {option.description && (
                            <span className="assistant-question-option-description">
                              {option.description}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              {field.custom && (
                <label className="assistant-question-custom">
                  <span>补充建议 / 细化方案</span>
                  <textarea
                    rows={2}
                    value={draft.custom}
                    placeholder="也可以在这里输入自己的方案, 不是选项."
                    onChange={(event) =>
                      updateDraft(field.key, { custom: event.target.value })
                    }
                    onKeyDown={(event) => {
                      if (
                        event.key === 'Enter' &&
                        (event.ctrlKey || event.metaKey)
                      ) {
                        event.preventDefault();
                        void submit();
                      }
                    }}
                  />
                </label>
              )}
            </section>
          );
        })}
      </div>
      {error && <div className="assistant-question-error">{error}</div>}
      <div className="assistant-question-actions">
        <span className="assistant-question-hint">
          {canSubmit
            ? 'Ctrl + Enter 提交, 回答后会继续对话.'
            : '每个问题至少选择一个选项或填写自定义内容.'}
        </span>
        <button
          type="button"
          className="assistant-send"
          title="提交回答"
          disabled={!canSubmit || submitting}
          onClick={() => void submit()}
        >
          {submitting ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
        </button>
      </div>
    </div>
  );
}