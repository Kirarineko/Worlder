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
  wheelReversed: boolean;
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

export function TabsBar({
  tabs,
  activeTabId,
  wheelReversed,
  onActivate,
  onClose,
  onContextMenu
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = scrollRef.current?.querySelector<HTMLElement>('.tab.active');
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTabId]);

  useEffect(() => {
    const element = scrollRef.current;
    if (!element) {
      return;
    }
    let target: number | null = null;
    let frame: number | null = null;
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const maxScroll = () => Math.max(0, element.scrollWidth - element.clientWidth);
    const stop = () => {
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
        frame = null;
      }
    };
    const step = () => {
      if (target === null) {
        frame = null;
        return;
      }
      const distance = target - element.scrollLeft;
      if (Math.abs(distance) < 0.6) {
        element.scrollLeft = target;
        target = null;
        frame = null;
        return;
      }
      element.scrollLeft += distance * 0.28;
      frame = window.requestAnimationFrame(step);
    };
    const animate = () => {
      if (frame === null) {
        frame = window.requestAnimationFrame(step);
      }
    };
    const onWheel = (event: WheelEvent) => {
      if (element.scrollWidth <= element.clientWidth) {
        return;
      }
      let delta = event.deltaY;
      if (!delta) {
        if (event.deltaX) {
          stop();
          target = null;
        }
        return;
      }
      if (event.deltaMode === 1) {
        delta *= 16;
      } else if (event.deltaMode === 2) {
        delta *= element.clientWidth;
      }
      event.preventDefault();
      const direction = wheelReversed ? delta : -delta;
      const next = (target ?? element.scrollLeft) + direction;
      target = Math.max(0, Math.min(maxScroll(), next));
      if (reduceMotion) {
        element.scrollLeft = target;
        target = null;
        return;
      }
      animate();
    };
    const onPointerDown = () => {
      stop();
      target = null;
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('pointerdown', onPointerDown);
    return () => {
      stop();
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('pointerdown', onPointerDown);
    };
  }, [tabs.length, wheelReversed]);

  if (tabs.length === 0) {
    return <div className="tabs-bar empty" ref={scrollRef} />;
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
            onMouseDown={(event) => {
              if (event.button === 1) {
                event.preventDefault();
              }
            }}
            onAuxClick={(event) => {
              if (event.button === 1) {
                event.preventDefault();
                onClose(tab.id);
              }
            }}
            onContextMenu={(event) => onContextMenu(event, tab)}
          >
            <Icon size={13} className="tab-icon" />
            <span className="tab-title">{tab.title}</span>
            {tab.kind === 'file' && tab.dirty ? (
              <button
                type="button"
                className="tab-dirty-button"
                aria-label="未保存, 点击关闭"
                title="未保存, 点击关闭"
                onClick={(event) => {
                  event.stopPropagation();
                  onClose(tab.id);
                }}
              >
                <span className="tab-dirty" />
              </button>
            ) : (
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
            )}
          </div>
        );
      })}
    </div>
  );
}