import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';

export interface MenuAction {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  hint?: string;
}

export interface ContextMenuModel {
  x: number;
  y: number;
  primary: MenuAction[];
  secondary: MenuAction[];
}

interface Props {
  menu: ContextMenuModel | null;
  onClose: () => void;
}

export function ContextMenu({ menu, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    if (!menu || !ref.current) {
      return;
    }
    const rect = ref.current.getBoundingClientRect();
    const margin = 8;
    const left = Math.max(margin, Math.min(menu.x, window.innerWidth - rect.width - margin));
    const top = Math.max(margin, Math.min(menu.y, window.innerHeight - rect.height - margin));
    setPosition({ left, top });
  }, [menu]);

  useEffect(() => {
    if (!menu) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) {
        onClose();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu, onClose]);

  if (!menu) {
    return null;
  }

  const primary = menu.primary.slice(0, 6);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }
    event.preventDefault();
    const items = Array.from(
      ref.current?.querySelectorAll<HTMLButtonElement>('[data-menu-action="true"]') ?? []
    );
    if (items.length === 0) {
      return;
    }
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const next = (current + delta + items.length) % items.length;
    items[next]?.focus();
  };

  return createPortal(
    <div
      ref={ref}
      className="context-menu"
      style={{ left: position.left, top: position.top }}
      role="menu"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      onContextMenu={(event) => event.preventDefault()}
    >
      {primary.length > 0 && (
        <div
          className="context-primary"
          style={{
            gridTemplateColumns: `repeat(${primary.length}, minmax(0, 1fr))`
          }}
        >
          {primary.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                type="button"
                className={`context-primary-action${action.danger ? ' danger' : ''}`}
                data-menu-action="true"
                disabled={action.disabled}
                onClick={() => {
                  onClose();
                  action.onSelect();
                }}
              >
                <Icon size={20} strokeWidth={1.7} />
                <span>{action.label}</span>
              </button>
            );
          })}
        </div>
      )}
      {primary.length > 0 && menu.secondary.length > 0 && <div className="context-divider" />}
      {menu.secondary.length > 0 && (
        <div className="context-secondary">
          {menu.secondary.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                type="button"
                className={`context-secondary-action${action.danger ? ' danger' : ''}`}
                data-menu-action="true"
                disabled={action.disabled}
                onClick={() => {
                  onClose();
                  action.onSelect();
                }}
              >
                <Icon size={14} strokeWidth={1.8} />
                <span>{action.label}</span>
                {action.hint && <span className="context-hint">{action.hint}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>,
    document.body
  );
}