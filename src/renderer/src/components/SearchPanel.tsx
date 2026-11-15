import { useEffect, useMemo, useRef } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import type { SearchMatch, SearchResponse } from '@shared/types';

interface Props {
  query: string;
  onQueryChange: (value: string) => void;
  response: SearchResponse | null;
  loading: boolean;
  error: string | null;
  onOpen: (path: string, line: number) => void;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) {
    return <>{text}</>;
  }
  const parts = text.split(new RegExp(`(${escapeRegExp(query)})`, 'ig'));
  return (
    <>
      {parts.map((part, index) =>
        part.toLowerCase() === query.toLowerCase() ? (
          <mark key={`${part}-${index}`}>{part}</mark>
        ) : (
          <span key={`${part}-${index}`}>{part}</span>
        )
      )}
    </>
  );
}

export function SearchPanel({ query, onQueryChange, response, loading, error, onOpen }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const groups = useMemo(() => {
    const map = new Map<string, SearchMatch[]>();
    for (const match of response?.matches ?? []) {
      const list = map.get(match.path) ?? [];
      list.push(match);
      map.set(match.path, list);
    }
    return [...map.entries()];
  }, [response]);

  return (
    <div className="search-panel">
      <div className="pane-header">
        <span className="pane-title">搜索</span>
        {response && <span className="pane-count">{response.matches.length}</span>}
      </div>
      <div className="search-input-wrap">
        <Search size={14} className="search-icon" />
        <input
          ref={inputRef}
          className="search-input"
          value={query}
          placeholder="搜索文档内容"
          spellCheck={false}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              const first = response?.matches[0];
              if (first) {
                onOpen(first.path, first.line);
              }
            }
          }}
        />
        {loading && <Loader2 size={14} className="spin search-loading" />}
        {!loading && query && (
          <button
            type="button"
            className="icon-button tiny search-clear"
            aria-label="清空搜索"
            onClick={() => onQueryChange('')}
          >
            <X size={13} />
          </button>
        )}
      </div>
      <div className="search-scroll">
        {!query.trim() && (
          <div className="search-hint">
            <span>输入关键词搜索所有板块</span>
            <span className="kbd">Ctrl+Shift+F</span>
          </div>
        )}
        {error && <div className="inline-error">{error}</div>}
        {query.trim() && !loading && !error && response && response.matches.length === 0 && (
          <div className="explorer-empty">没有找到匹配内容</div>
        )}
        {response?.truncated && (
          <div className="search-truncated">结果过多, 只显示前 {response.matches.length} 条</div>
        )}
        {groups.map(([path, matches]) => (
          <div key={path} className="search-group">
            <div className="search-file" title={path}>
              <span className="search-file-name">{path.split('/').pop()}</span>
              <span className="search-file-dir">{path.split('/').slice(0, -1).join('/')}</span>
            </div>
            {matches.map((match) => (
              <button
                key={`${match.path}:${match.line}`}
                type="button"
                className="search-result"
                onClick={() => onOpen(match.path, match.line)}
              >
                <span className="search-line">{match.line}</span>
                <span className="search-text">
                  <Highlight text={match.text} query={query.trim()} />
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}