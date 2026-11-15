import { useMemo, useState } from 'react';
import { GitCommitHorizontal, RefreshCw, Search } from 'lucide-react';
import type { GitCommit, GitRef } from '@shared/types';
import { buildCommitGraph } from '@shared/graph';
import { CommitGraph, graphWidthForRows } from './GitGraph';

interface Props {
  commits: GitCommit[];
  loading: boolean;
  error: string | null;
  onOpenCommit: (hash: string, subject: string) => void;
  onCommitMenu: (event: React.MouseEvent, commit: GitCommit) => void;
  onRefresh: () => void;
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value.slice(0, 10);
  }
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
}

function RefChip({ gitRef }: { gitRef: GitRef }) {
  return (
    <span className={`ref-chip ${gitRef.kind}`} title={gitRef.name}>
      {gitRef.name}
    </span>
  );
}

export function GitHistoryView({
  commits,
  loading,
  error,
  onOpenCommit,
  onCommitMenu,
  onRefresh
}: Props) {
  const [query, setQuery] = useState('');
  const rows = useMemo(() => buildCommitGraph(commits), [commits]);
  const graphWidth = useMemo(() => graphWidthForRows(rows, 16, 12), [rows]);
  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) {
      return rows;
    }
    return rows.filter(
      (row) =>
        row.commit.subject.toLowerCase().includes(text) ||
        row.commit.author.toLowerCase().includes(text) ||
        row.commit.hash.toLowerCase().includes(text) ||
        row.commit.refs.some((ref) => ref.name.toLowerCase().includes(text))
    );
  }, [query, rows]);

  return (
    <div className="history-view">
      <div className="history-toolbar">
        <div className="history-title">
          <GitCommitHorizontal size={15} />
          <span>Git 历史</span>
          <span className="pane-count">{commits.length}</span>
        </div>
        <div className="history-tools">
          <div className="search-inline">
            <Search size={13} />
            <input
              className="search-inline-input"
              value={query}
              placeholder="筛选提交"
              spellCheck={false}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <button type="button" className="icon-button" title="刷新" onClick={onRefresh}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>
      {error && <div className="inline-error">{error}</div>}
      {commits.length === 0 && !loading && (
        <div className="explorer-empty">还没有提交</div>
      )}
      {filtered.length === 0 && commits.length > 0 && (
        <div className="explorer-empty">没有匹配的提交</div>
      )}
      <div className="history-scroll">
        {filtered.map((row) => (
          <button
            key={row.commit.hash}
            type="button"
            className="history-row"
            onClick={() => onOpenCommit(row.commit.hash, row.commit.subject)}
            onContextMenu={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onCommitMenu(event, row.commit);
            }}
            title={`${row.commit.hash}\n${row.commit.subject}`}
          >
            <span className="history-graph" style={{ width: graphWidth }}>
              <CommitGraph row={row} width={graphWidth} />
            </span>
            <span className="history-hash">{row.commit.hash.slice(0, 7)}</span>
            <span className="history-subject">
              {row.commit.subject}
              {row.commit.refs.length > 0 && (
                <span className="history-refs">
                  {row.commit.refs.map((ref, index) => (
                    <RefChip key={`${ref.kind}:${ref.name}:${index}`} gitRef={ref} />
                  ))}
                </span>
              )}
            </span>
            <span className="history-author">{row.commit.author}</span>
            <span className="history-date">{formatDate(row.commit.date)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}