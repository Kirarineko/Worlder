import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  ChevronDown,
  GitBranch,
  GitCommitHorizontal,
  History,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldAlert
} from 'lucide-react';
import type {
  GitBranch as GitBranchInfo,
  GitChange,
  GitCommit,
  GitIdentity,
  GitStatusData,
  WorldInfo
} from '@shared/types';
import { statusLabel } from '@shared/git';
import { buildCommitGraph } from '@shared/graph';
import { CommitGraph, graphWidthForRows } from './GitGraph';

interface Props {
  world: WorldInfo;
  gitVersion: string | null;
  status: GitStatusData | null;
  log: GitCommit[];
  branches: GitBranchInfo[];
  identity: GitIdentity | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onStage: (paths: string[]) => void;
  onUnstage: (paths: string[]) => void;
  onDiscard: (paths: string[], label: string) => void;
  onCommit: (message: string, amend: boolean) => Promise<boolean>;
  onPush: () => Promise<boolean>;
  onPull: () => Promise<boolean>;
  onOpenDiff: (path: string, staged: boolean) => void;
  onChangeMenu: (event: React.MouseEvent, change: GitChange, staged: boolean) => void;
  onOpenCommit: (hash: string, subject: string) => void;
  onCommitMenu: (event: React.MouseEvent, commit: GitCommit) => void;
  onOpenHistory: () => void;
  onCreateBranch: () => void;
  onCheckoutBranch: (name: string) => void;
  onOpenSettings: () => void;
  onInitGit: () => void;
}

function splitPath(path: string): { name: string; dir: string } {
  const index = path.lastIndexOf('/');
  return index === -1
    ? { name: path, dir: '' }
    : { name: path.slice(index + 1), dir: path.slice(0, index) };
}

function ChangeRow({
  change,
  staged,
  onOpenDiff,
  onStage,
  onUnstage,
  onDiscard,
  onContextMenu
}: {
  change: GitChange;
  staged: boolean;
  onOpenDiff: () => void;
  onStage: () => void;
  onUnstage: () => void;
  onDiscard: () => void;
  onContextMenu: (event: React.MouseEvent) => void;
}) {
  const { name, dir } = splitPath(change.path);
  return (
    <div
      className="change-row"
      role="button"
      tabIndex={0}
      title={change.path}
      onClick={onOpenDiff}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onContextMenu(event);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpenDiff();
        }
      }}
    >
      <span className={`change-status ${change.kind}`}>{statusLabel(change)}</span>
      <span className="change-name">{name}</span>
      {dir && <span className="change-dir">{dir}</span>}
      <span className="change-actions">
        {staged ? (
          <button
            type="button"
            className="icon-button tiny"
            title="取消暂存"
            onClick={(event) => {
              event.stopPropagation();
              onUnstage();
            }}
          >
            <ArrowDownToLine size={13} />
          </button>
        ) : (
          <button
            type="button"
            className="icon-button tiny"
            title="暂存"
            onClick={(event) => {
              event.stopPropagation();
              onStage();
            }}
          >
            <ArrowUpFromLine size={13} />
          </button>
        )}
        <button
          type="button"
          className="icon-button tiny danger"
          title="丢弃更改"
          onClick={(event) => {
            event.stopPropagation();
            onDiscard();
          }}
        >
          <RotateCcw size={13} />
        </button>
      </span>
    </div>
  );
}

export function GitPanel({
  world,
  gitVersion,
  status,
  log,
  branches,
  identity,
  loading,
  error,
  onRefresh,
  onStage,
  onUnstage,
  onDiscard,
  onCommit,
  onPush,
  onPull,
  onOpenDiff,
  onChangeMenu,
  onOpenCommit,
  onCommitMenu,
  onOpenHistory,
  onCreateBranch,
  onCheckoutBranch,
  onOpenSettings,
  onInitGit
}: Props) {
  const [message, setMessage] = useState('');
  const [amend, setAmend] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [branchOpen, setBranchOpen] = useState(false);
  const branchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!branchOpen) {
      return;
    }
    const onPointer = (event: PointerEvent) => {
      if (!branchRef.current?.contains(event.target as Node)) {
        setBranchOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBranchOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [branchOpen]);

  const isRepo = Boolean(status?.isRepo);
  const staged = status?.changes.filter((change) => change.staged) ?? [];
  const unstaged = status?.changes.filter((change) => change.unstaged) ?? [];
  const conflicts = status?.conflictCount ?? 0;
  const changeCount = status
    ? new Set(status.changes.map((change) => change.path)).size
    : 0;
  const branchName = status?.detached
    ? '分离 HEAD'
    : status?.branch ?? (isRepo ? '未命名分支' : '未初始化');
  const graphRows = useMemo(() => buildCommitGraph(log), [log]);
  const miniGraphWidth = useMemo(
    () => graphWidthForRows(graphRows, 12, 8),
    [graphRows]
  );

  const submitCommit = async () => {
    if (!message.trim() || staged.length === 0 || committing) {
      return;
    }
    setCommitting(true);
    const ok = await onCommit(message, amend);
    setCommitting(false);
    if (ok) {
      setMessage('');
      setAmend(false);
    }
  };

  const push = async () => {
    if (pushing) {
      return;
    }
    setPushing(true);
    await onPush();
    setPushing(false);
  };

  const pull = async () => {
    if (pulling) {
      return;
    }
    setPulling(true);
    await onPull();
    setPulling(false);
  };

  return (
    <div className="git-panel">
      <div className="pane-header">
        <span className="pane-title">Git</span>
        {status && isRepo && <span className="pane-count">{changeCount}</span>}
        <span className="pane-actions">
          {loading && <Loader2 size={13} className="spin" />}
          <button type="button" className="icon-button" title="刷新" onClick={onRefresh}>
            <RefreshCw size={14} />
          </button>
        </span>
      </div>

      {!isRepo ? (
        <div className="git-empty">
          {!gitVersion ? (
            <>
              <ShieldAlert size={28} />
              <div className="git-empty-title">没有找到 Git</div>
              <p>Worlder 使用系统 Git 管理版本历史。请先安装 Git, 或在设置中指定 Git 可执行文件路径。</p>
            </>
          ) : (
            <>
              <GitBranch size={28} />
              <div className="git-empty-title">这个目录还不是 Git 仓库</div>
              <p>初始化后, 每次提交都会成为世界历史中的一个检查点。</p>
              <button type="button" className="button primary" onClick={onInitGit}>
                初始化 Git 仓库
              </button>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="git-branch-row" ref={branchRef}>
            <button
              type="button"
              className="git-branch-button"
              onClick={() => setBranchOpen((open) => !open)}
            >
              <GitBranch size={14} />
              <span>{branchName}</span>
              <ChevronDown size={12} />
            </button>
            <button
              type="button"
              className="icon-button tiny"
              title="新建分支"
              onClick={onCreateBranch}
            >
              <Plus size={13} />
            </button>
            <button
              type="button"
              className={`git-sync-button${(status?.behind ?? 0) > 0 ? ' has-changes' : ''}`}
              title={
                status?.upstream
                  ? `拉取远程更改${status.behind > 0 ? `, 云端有 ${status.behind} 个新提交` : ''}`
                  : '当前分支没有远程上游'
              }
              disabled={pulling}
              onClick={() => {
                setBranchOpen(false);
                void pull();
              }}
            >
              {pulling ? (
                <Loader2 size={13} className="spin" />
              ) : (
                <ArrowDownToLine size={13} />
              )}
              <span>拉取</span>
              {(status?.behind ?? 0) > 0 && (
                <span className="git-sync-count">{status?.behind}</span>
              )}
            </button>
            {branchOpen && (
              <div className="branch-popover">
                <div className="branch-popover-title">分支</div>
                {branches.length === 0 && (
                  <div className="branch-empty">还没有分支</div>
                )}
                {branches.map((branch) => (
                  <button
                    key={branch.name}
                    type="button"
                    className={`branch-item ${branch.current ? 'active' : ''}`}
                    onClick={() => {
                      setBranchOpen(false);
                      if (!branch.current) {
                        onCheckoutBranch(branch.name);
                      }
                    }}
                  >
                    <GitBranch size={13} />
                    <span>{branch.name}</span>
                    {branch.current && <Check size={13} />}
                  </button>
                ))}
                <div className="branch-divider" />
                <button
                  type="button"
                  className="branch-item"
                  onClick={() => {
                    setBranchOpen(false);
                    onCreateBranch();
                  }}
                >
                  <Plus size={13} />
                  <span>新建分支</span>
                </button>
              </div>
            )}
          </div>

          {(!identity || !identity.name || !identity.email) && (
            <div className="git-notice">
              <span>提交前需要 Git 用户名和邮箱</span>
              <button type="button" className="button small" onClick={onOpenSettings}>
                <Settings2 size={12} />
                设置身份
              </button>
            </div>
          )}

          {error && <div className="inline-error git-error">{error}</div>}
          {conflicts > 0 && (
            <div className="inline-error git-error">
              <ShieldAlert size={14} />
              <span>{conflicts} 个文件存在冲突, 请先解决</span>
            </div>
          )}

          <div className="git-scroll">
            <div className="commit-box">
              <textarea
                className="commit-input"
                value={message}
                placeholder="提交信息"
                rows={3}
                onChange={(event) => setMessage(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
                    event.preventDefault();
                    void submitCommit();
                  }
                }}
              />
              <div className="commit-actions">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={amend}
                    disabled={!status?.oid}
                    onChange={(event) => setAmend(event.target.checked)}
                  />
                  <span>Amend</span>
                </label>
                <span className="commit-buttons">
                  <button
                    type="button"
                    className="button small primary"
                    disabled={!message.trim() || staged.length === 0 || committing}
                    onClick={() => void submitCommit()}
                  >
                    {committing && <Loader2 size={13} className="spin" />}
                    提交
                    {staged.length > 0 && <span className="button-count">{staged.length}</span>}
                  </button>
                  <button
                    type="button"
                    className="button small push-button"
                    title={status?.upstream ? '推送到远程' : '当前分支没有远程上游'}
                    disabled={pushing || pulling}
                    onClick={() => void push()}
                  >
                    {pushing ? (
                      <Loader2 size={13} className="spin" />
                    ) : (
                      <ArrowUpFromLine size={13} />
                    )}
                    推送
                    {(status?.ahead ?? 0) > 0 && (
                      <span className="button-count">{status?.ahead}</span>
                    )}
                  </button>
                </span>
              </div>
            </div>

            {staged.length > 0 && (
              <div className="change-group">
                <div className="change-group-header">
                  <span>已暂存</span>
                  <span>{staged.length}</span>
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="全部取消暂存"
                    onClick={() => onUnstage(staged.map((change) => change.path))}
                  >
                    <ArrowDownToLine size={13} />
                  </button>
                </div>
                {staged.map((change) => (
                  <ChangeRow
                    key={`staged:${change.path}`}
                    change={change}
                    staged
                    onOpenDiff={() => onOpenDiff(change.path, true)}
                    onStage={() => onStage([change.path])}
                    onUnstage={() => onUnstage([change.path])}
                    onDiscard={() => onDiscard([change.path], `丢弃 ${change.path} 的更改?`)}
                    onContextMenu={(event) => onChangeMenu(event, change, true)}
                  />
                ))}
              </div>
            )}

            {unstaged.length > 0 && (
              <div className="change-group">
                <div className="change-group-header">
                  <span>更改</span>
                  <span>{unstaged.length}</span>
                  <button
                    type="button"
                    className="icon-button tiny"
                    title="全部暂存"
                    onClick={() => onStage(unstaged.map((change) => change.path))}
                  >
                    <ArrowUpFromLine size={13} />
                  </button>
                </div>
                {unstaged.map((change) => (
                  <ChangeRow
                    key={`worktree:${change.path}`}
                    change={change}
                    staged={false}
                    onOpenDiff={() => onOpenDiff(change.path, false)}
                    onStage={() => onStage([change.path])}
                    onUnstage={() => onUnstage([change.path])}
                    onDiscard={() => onDiscard([change.path], `丢弃 ${change.path} 的更改?`)}
                    onContextMenu={(event) => onChangeMenu(event, change, false)}
                  />
                ))}
              </div>
            )}

            {staged.length === 0 && unstaged.length === 0 && (
              <div className="git-clean">
                <Check size={20} />
                <span>工作区没有更改</span>
              </div>
            )}

            <div className="git-history-block">
              <div className="git-section-header">
                <span>
                  <History size={13} />
                  历史
                </span>
                <button type="button" className="text-button" onClick={onOpenHistory}>
                  查看全部
                </button>
              </div>
              {log.slice(0, 8).map((commit, index) => (
                <button
                  key={commit.hash}
                  type="button"
                  className="history-mini-row"
                  title={commit.subject}
                  onClick={() => onOpenCommit(commit.hash, commit.subject)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onCommitMenu(event, commit);
                  }}
                >
                  <span
                    className="history-mini-graph"
                    style={{ width: miniGraphWidth }}
                    aria-hidden="true"
                  >
                    {graphRows[index] && (
                      <CommitGraph
                        row={graphRows[index]}
                        width={miniGraphWidth}
                        rowHeight={24}
                        laneWidth={12}
                        nodeOffset={8}
                        compact
                      />
                    )}
                  </span>
                  <span className="history-mini-hash">{commit.hash.slice(0, 7)}</span>
                  <span className="history-mini-message">{commit.subject}</span>
                </button>
              ))}
              {log.length === 0 && (
                <div className="history-empty">还没有提交</div>
              )}
            </div>
          </div>

          <div className="git-footer">
            <GitCommitHorizontal size={12} />
            <span>{log.length > 0 ? `${log.length} 个近期提交` : '新的世界, 新的历史'}</span>
          </div>
        </>
      )}
    </div>
  );
}