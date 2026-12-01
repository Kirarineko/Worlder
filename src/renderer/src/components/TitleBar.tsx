import { useEffect, useState } from 'react';
import { ChevronRight, GitBranch, Search, Settings, Sparkles } from 'lucide-react';
import type { OpenTab, Panel } from '../state/types';
import type { WorldInfo } from '@shared/types';

interface Props {
  world: WorldInfo | null;
  activeTab: OpenTab | null;
  activeSectionTitle: string | null;
  panel: Panel;
  platform: string;
  onToggleHome: () => void;
  onOpenSearch: () => void;
  onOpenGit: () => void;
  onOpenSettings: () => void;
  assistantOpen: boolean;
  onToggleAssistant: () => void;
}

function WindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let alive = true;
    void window.worlder
      .windowIsMaximized()
      .then((value) => {
        if (alive) {
          setMaximized(value);
        }
      })
      .catch(() => undefined);
    const off = window.worlder.onWindowState((state) => setMaximized(state.maximized));
    return () => {
      alive = false;
      off();
    };
  }, []);

  return (
    <div className="window-controls no-drag">
      <button
        type="button"
        className="window-control"
        title="最小化"
        aria-label="最小化"
        onClick={() => {
          void window.worlder.windowMinimize().catch(() => undefined);
        }}
      >
        <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
          <path d="M0.5 5h9" stroke="currentColor" strokeWidth="1" fill="none" />
        </svg>
      </button>
      <button
        type="button"
        className="window-control"
        title={maximized ? '还原' : '最大化'}
        aria-label={maximized ? '还原' : '最大化'}
        onClick={() => {
          void window.worlder.windowToggleMaximize().catch(() => undefined);
        }}
      >
        {maximized ? (
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
            <path
              d="M2.5 2.5v-2h7v7h-2M0.5 2.5h7v7h-7z"
              stroke="currentColor"
              strokeWidth="1"
              fill="none"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
            <path
              d="M0.5 0.5h9v9h-9z"
              stroke="currentColor"
              strokeWidth="1"
              fill="none"
            />
          </svg>
        )}
      </button>
      <button
        type="button"
        className="window-control close"
        title="关闭"
        aria-label="关闭"
        onClick={() => {
          void window.worlder.windowClose().catch(() => undefined);
        }}
      >
        <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
          <path
            d="M0.5 0.5l9 9M9.5 0.5l-9 9"
            stroke="currentColor"
            strokeWidth="1"
            fill="none"
          />
        </svg>
      </button>
    </div>
  );
}

export function TitleBar({
  world,
  activeTab,
  activeSectionTitle,
  panel,
  platform,
  onToggleHome,
  onOpenSearch,
  onOpenGit,
  onOpenSettings,
  assistantOpen,
  onToggleAssistant
}: Props) {
  const fileTitle =
    activeTab?.kind === 'file'
      ? activeTab.title
      : activeTab?.kind === 'history'
        ? 'Git 历史'
        : activeTab?.kind === 'calendar'
          ? '日历'
          : activeTab?.kind === 'settings'
            ? '设置'
            : activeTab?.kind === 'diff'
              ? activeTab.title
              : null;
  const showCrumbs = Boolean(world) && panel !== 'home';
  const panelLabel =
    panel === 'git'
      ? 'Git'
      : panel === 'search'
        ? '搜索'
        : panel === 'settings'
          ? '设置'
          : activeSectionTitle ?? '概览';
  const showFileCrumb = Boolean(fileTitle) && fileTitle !== panelLabel;

  return (
    <header className="titlebar">
      <div className="titlebar-left no-drag">
        <button
          type="button"
          className="titlebar-brand"
          onClick={onToggleHome}
          title="世界概览"
        >
          <span>Worlder</span>
        </button>
      </div>
      <div className="titlebar-center">
        {showCrumbs && world ? (
          <div className="breadcrumbs titlebar-crumbs">
            <span>{world.title}</span>
            <ChevronRight size={12} />
            <span>{panelLabel}</span>
            {showFileCrumb && (
              <>
                <ChevronRight size={12} />
                <span className="current">{fileTitle}</span>
              </>
            )}
          </div>
        ) : (
          <span className="titlebar-title">一个用于构建世界的桌面工作区</span>
        )}
      </div>
      <div className="titlebar-actions no-drag">
        <button
          type="button"
          className={`icon-button${assistantOpen ? ' active' : ''}`}
          title="AI 助手"
          disabled={!world}
          onClick={onToggleAssistant}
        >
          <Sparkles size={16} />
        </button>
        <button type="button" className="icon-button" title="搜索" onClick={onOpenSearch}>
          <Search size={16} />
        </button>
        <button type="button" className="icon-button" title="Git" onClick={onOpenGit}>
          <GitBranch size={16} />
        </button>
        <button type="button" className="icon-button" title="设置" onClick={onOpenSettings}>
          <Settings size={16} />
        </button>
      </div>
      {platform === 'linux' && <WindowControls />}
    </header>
  );
}