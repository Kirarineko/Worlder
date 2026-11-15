import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastItem } from '../state/types';

interface Props {
  toasts: ToastItem[];
  onRemove: (id: number) => void;
}

const ICONS = {
  info: Info,
  success: CheckCircle2,
  error: AlertCircle
};

function Toast({ toast, onRemove }: { toast: ToastItem; onRemove: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(
      () => onRemove(toast.id),
      toast.kind === 'error' ? 7000 : 4000
    );
    return () => window.clearTimeout(timer);
  }, [toast, onRemove]);

  const Icon = ICONS[toast.kind];

  return (
    <div className={`toast ${toast.kind}`} role="status">
      <Icon size={16} />
      <span className="toast-message">{toast.message}</span>
      <button
        type="button"
        className="icon-button tiny"
        aria-label="关闭提示"
        onClick={() => onRemove(toast.id)}
      >
        <X size={13} />
      </button>
    </div>
  );
}

export function Toasts({ toasts, onRemove }: Props) {
  if (toasts.length === 0) {
    return null;
  }
  return (
    <div className="toast-stack">
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} onRemove={onRemove} />
      ))}
    </div>
  );
}