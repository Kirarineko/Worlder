import { useEffect, useRef } from 'react';
import {
  CalendarDays,
  FileDiff,
  FileText,
  History,
  Settings,
  X,
  type LucideIcon
} from 'lucide-react';
import type { OpenTab } from '../state/types';

interface Props {
  tabs: OpenTab[];
  activeTabId: string | null;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onContextMenu: (event: React.MouseEvent, tab: OpenTab) => void;
}

function iconFor(tab: OpenTab): LucideIcon {
  if (tab.kind === 'file') {
    return FileText;
  }
  if (tab.kind === 'diff') {
    return FileDiff;
  }
  if (tab.kind === 'history') {
    return History;
  }
  if (tab.kind === 'calendar') {
    return CalendarDays;
  }
  if (tab.kind === 'external') {
    return FileText;
  }
  return Settings;
}

export function TabsBar({ tabs, activeTabId, onActivate, onClose, onContextMenu }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = scrollRef.current?.querySelector<HTMLElement>('.tab.active');
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTabId]);

  if (tabs.length === 0) {
    return <div className="tabs-bar empty" />;
  }

  return (
    <div className="tabs-bar" ref={scrollRef} role="tablist">
      {tabs.map((tab) => {
        const Icon = iconFor(tab);
        const active = tab.id === activeTabId;
        const title =
          tab.kind === 'file'
            ? tab.path
            : tab.kind === 'diff'
              ? `${tab.title} ${tab.subtitle}`
              : tab.kind === 'external'
                ? tab.path
                : tab.title;
        return (
          <div
            key={tab.id}
            className={`tab ${active ? 'active' : ''}`}
            role="tab"
            aria-selected={active}
            tabIndex={0}
            title={title}
            onClick={() => onActivate(tab.id)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onActivate(tab.id);
              }
            }}
            onAuxClick={(event) => {
              if (event.button === 1) {
                onClose(tab.id);
              }
            }}
            onContextMenu={(event) => onContextMenu(event, tab)}
          >
            <Icon size={13} className="tab-icon" />
            <span className="tab-title">{tab.title}</span>
            {tab.kind === 'file' && tab.dirty && <span className="tab-dirty" title="未保存" />}
            <button
              type="button"
              className="tab-close"
              aria-label="关闭标签页"
              onClick={(event) => {
                event.stopPropagation();
                onClose(tab.id);
              }}
            >
              <X size={12} />
            </button>
          </div>
        );
      })}
    </div>
  );
}