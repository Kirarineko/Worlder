import { GitBranch, ShieldAlert } from 'lucide-react';
import type { GitStatusData, WorldInfo } from '@shared/types';
import type { OpenTab } from '../state/types';

interface Props {
  world: WorldInfo | null;
  gitStatus: GitStatusData | null;
  activeTab: OpenTab | null;
  cursor: { line: number; column: number } | null;
  onOpenGit: () => void;
}

export function StatusBar({ world, gitStatus, activeTab, cursor, onOpenGit }: Props) {
  const changes = gitStatus
    ? new Set(gitStatus.changes.map((change) => change.path)).size
    : 0;
  const staged = gitStatus
    ? new Set(
        gitStatus.changes.filter((change) => change.staged).map((change) => change.path)
      ).size
    : 0;
  const branchLabel = gitStatus?.isRepo
    ? gitStatus.detached
      ? '分离 HEAD'
      : gitStatus.branch ?? '未命名分支'
    : 'Git 未初始化';
  const saveLabel =
    activeTab?.kind === 'file' && activeTab.fileKind === 'text'
      ? activeTab.loading
        ? '载入中'
        : activeTab.dirty
          ? '未保存'
          : '已保存'
      : null;
  const isTextFile = activeTab?.kind === 'file' && activeTab.fileKind === 'text';

  return (
    <footer className="statusbar">
      <div className="status-left">
        <button
          type="button"
          className="status-item status-button"
          onClick={onOpenGit}
          title="打开 Git"
        >
          <GitBranch size={12} />
          <span>{world ? branchLabel : '没有打开世界'}</span>
        </button>
        {world && changes > 0 && (
          <button type="button" className="status-item status-button" onClick={onOpenGit}>
            <span className="status-dot accent" />
            <span>{staged} 已暂存</span>
            <span>{changes} 更改</span>
          </button>
        )}
        {gitStatus && gitStatus.conflictCount > 0 && (
          <span className="status-item danger">
            <ShieldAlert size={12} />
            <span>{gitStatus.conflictCount} 冲突</span>
          </span>
        )}
      </div>
      <div className="status-right">
        {activeTab?.kind === 'file' && activeTab.path && (
          <span className="status-item mono status-path">{activeTab.path}</span>
        )}
        {saveLabel && <span className="status-item">{saveLabel}</span>}
        {isTextFile && cursor && (
          <span className="status-item">
            行 {cursor.line}, 列 {cursor.column}
          </span>
        )}
        {isTextFile && <span className="status-item">UTF-8</span>}
        {isTextFile && <span className="status-item">LF</span>}
      </div>
    </footer>
  );
}