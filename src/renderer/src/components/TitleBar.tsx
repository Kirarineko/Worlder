import { BookOpenText, ChevronRight, GitBranch, Search, Settings } from 'lucide-react';
import type { OpenTab, Panel } from '../state/types';
import type { WorldInfo } from '@shared/types';

interface Props {
  world: WorldInfo | null;
  activeTab: OpenTab | null;
  activeSectionTitle: string | null;
  panel: Panel;
  onToggleHome: () => void;
  onOpenSearch: () => void;
  onOpenGit: () => void;
  onOpenSettings: () => void;
}

export function TitleBar({
  world,
  activeTab,
  activeSectionTitle,
  panel,
  onToggleHome,
  onOpenSearch,
  onOpenGit,
  onOpenSettings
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
          <BookOpenText size={20} strokeWidth={1.7} />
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
    </header>
  );
}