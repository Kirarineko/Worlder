import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import type { DialogRequest } from '../state/types';

interface Props {
  request: DialogRequest | null;
  onClose: () => void;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function Dialog({ request, onClose }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!request) {
      return;
    }
    setError(null);
    setSubmitting(false);
    setValue(request.kind === 'prompt' ? request.initialValue ?? '' : '');
    if (request.kind === 'prompt') {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 20);
      return () => window.clearTimeout(timer);
    }
  }, [request]);

  if (!request) {
    return null;
  }

  const submit = async () => {
    if (submitting) {
      return;
    }
    if (request.kind === 'prompt') {
      const validation = request.validate?.(value) ?? null;
      if (validation) {
        setError(validation);
        return;
      }
    }
    setSubmitting(true);
    setError(null);
    try {
      if (request.kind === 'prompt') {
        await request.submit(value);
      } else {
        await request.submit();
      }
      onClose();
    } catch (submitError) {
      setError(messageOf(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  const discard = async () => {
    if (submitting || request.kind !== 'save') {
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await request.discard();
      onClose();
    } catch (discardError) {
      setError(messageOf(discardError));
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
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !submitting) {
            onClose();
          }
          if (
            event.key === 'Enter' &&
            (request.kind === 'prompt' || request.kind === 'save') &&
            !event.shiftKey
          ) {
            event.preventDefault();
            void submit();
          }
        }}
      >
        <h2 id="dialog-title" className="modal-title">
          {request.title}
        </h2>
        <p className="modal-description">{request.description}</p>
        {request.kind !== 'prompt' && request.detail && (
          <p className="modal-detail">{request.detail}</p>
        )}
        {request.kind === 'prompt' && (
          <label className="field modal-field">
            <span className="field-label">{request.label}</span>
            <input
              ref={inputRef}
              className="input"
              value={value}
              placeholder={request.placeholder}
              onChange={(event) => {
                setValue(event.target.value);
                setError(null);
              }}
            />
          </label>
        )}
        {error && (
          <div className="inline-error">
            <AlertCircle size={14} />
            <span>{error}</span>
          </div>
        )}
        <div className="modal-actions">
          {request.kind === 'save' ? (
            <>
              <button
                type="button"
                className="button"
                onClick={onClose}
                disabled={submitting}
              >
                取消
              </button>
              <button
                type="button"
                className="button danger"
                onClick={() => void discard()}
                disabled={submitting}
              >
                {request.discardLabel ?? '放弃更改'}
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => void submit()}
                disabled={submitting}
              >
                {submitting && <Loader2 size={13} className="spin" />}
                {request.saveLabel ?? '保存更改'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="button"
                onClick={onClose}
                disabled={submitting}
              >
                取消
              </button>
              <button
                type="button"
                className={`button ${request.danger ? 'danger' : 'primary'}`}
                onClick={() => void submit()}
                disabled={submitting}
              >
                {submitting && <Loader2 size={13} className="spin" />}
                {request.confirmLabel ?? '确定'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}