import { useEffect, useRef, useState, type RefObject } from 'react';
import { ChevronDown, ChevronUp, ListChecks, X } from 'lucide-react';
import {
  SearchQuery,
  findNext,
  findPrevious,
  replaceAll,
  replaceNext,
  selectMatches,
  setSearchQuery
} from '@codemirror/search';
import type { EditorView } from '@codemirror/view';

interface Props {
  open: boolean;
  viewRef: RefObject<EditorView | null>;
  onClose: () => void;
}

const MAX_MATCHES = 9999;

function makeQuery(
  search: string,
  replace: string,
  caseSensitive: boolean,
  regexp: boolean,
  wholeWord: boolean
): SearchQuery {
  return new SearchQuery({
    search,
    replace,
    caseSensitive,
    regexp,
    wholeWord
  });
}

export function EditorFindPanel({ open, viewRef, onClose }: Props) {
  const [search, setSearch] = useState('');
  const [replace, setReplace] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [regexp, setRegexp] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [count, setCount] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const [tooMany, setTooMany] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const updateCount = (view: EditorView, query: SearchQuery) => {
    if (!query.search) {
      setCount(0);
      setInvalid(false);
      setTooMany(false);
      return;
    }
    if (!query.valid) {
      setCount(0);
      setInvalid(true);
      setTooMany(false);
      return;
    }
    const cursor = query.getCursor(view.state);
    let total = 0;
    while (total < MAX_MATCHES && !cursor.next().done) {
      total += 1;
    }
    setCount(total);
    setInvalid(false);
    setTooMany(total >= MAX_MATCHES);
  };

  const applyQuery = (): SearchQuery | null => {
    const view = viewRef.current;
    if (!view) {
      return null;
    }
    const query = makeQuery(search, replace, caseSensitive, regexp, wholeWord);
    view.dispatch({ effects: setSearchQuery.of(query) });
    updateCount(view, query);
    return query;
  };

  useEffect(() => {
    if (!open) {
      return;
    }
    const view = viewRef.current;
    if (view) {
      const selection = view.state.selection.main;
      if (selection.from !== selection.to) {
        const selected = view.state.sliceDoc(selection.from, selection.to);
        if (selected && !selected.includes('\n')) {
          setSearch(selected);
        }
      }
    }
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, viewRef]);

  useEffect(() => {
    if (!open) {
      return;
    }
    applyQuery();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, search, replace, caseSensitive, regexp, wholeWord]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        viewRef.current?.focus();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose, open, viewRef]);

  if (!open) {
    return null;
  }

  const run = (command: (view: EditorView) => boolean) => {
    const view = viewRef.current;
    if (!view || !search) {
      return;
    }
    applyQuery();
    command(view);
    const query = makeQuery(search, replace, caseSensitive, regexp, wholeWord);
    updateCount(view, query);
  };

  const disabled = !search || invalid;
  const status = invalid
    ? '正则无效'
    : !search
      ? '输入关键词'
      : tooMany
        ? `${MAX_MATCHES}+ 处`
        : `${count} 处`;

  return (
    <div className="editor-find" role="dialog" aria-label="查找和替换">
      <div className="editor-find-row">
        <input
          ref={inputRef}
          className="editor-find-input"
          value={search}
          placeholder="查找"
          spellCheck={false}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              run(event.shiftKey ? findPrevious : findNext);
            } else if (event.key === 'Escape') {
              event.preventDefault();
              onClose();
              viewRef.current?.focus();
            }
          }}
        />
        <span className={`editor-find-count${invalid ? ' invalid' : ''}`}>{status}</span>
        <button
          type="button"
          className="icon-button"
          title="上一个"
          disabled={disabled}
          onClick={() => run(findPrevious)}
        >
          <ChevronUp size={14} />
        </button>
        <button
          type="button"
          className="icon-button"
          title="下一个"
          disabled={disabled}
          onClick={() => run(findNext)}
        >
          <ChevronDown size={14} />
        </button>
        <button
          type="button"
          className="icon-button"
          title="选择全部结果"
          disabled={disabled}
          onClick={() => run(selectMatches)}
        >
          <ListChecks size={14} />
        </button>
        <button
          type="button"
          className="icon-button"
          title="关闭"
          onClick={() => {
            onClose();
            viewRef.current?.focus();
          }}
        >
          <X size={14} />
        </button>
      </div>
      <div className="editor-find-row">
        <input
          className="editor-find-input"
          value={replace}
          placeholder="替换为"
          spellCheck={false}
          onChange={(event) => setReplace(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              run(replaceNext);
            } else if (event.key === 'Escape') {
              event.preventDefault();
              onClose();
              viewRef.current?.focus();
            }
          }}
        />
        <button
          type="button"
          className="button small"
          disabled={disabled}
          onClick={() => run(replaceNext)}
        >
          替换
        </button>
        <button
          type="button"
          className="button small"
          disabled={disabled}
          onClick={() => run(replaceAll)}
        >
          全部替换
        </button>
        <span className="editor-find-options">
          <button
            type="button"
            className={`find-option${caseSensitive ? ' active' : ''}`}
            title="区分大小写"
            aria-pressed={caseSensitive}
            onClick={() => setCaseSensitive((value) => !value)}
          >
            Aa
          </button>
          <button
            type="button"
            className={`find-option${regexp ? ' active' : ''}`}
            title="正则表达式"
            aria-pressed={regexp}
            onClick={() => setRegexp((value) => !value)}
          >
            .*
          </button>
          <button
            type="button"
            className={`find-option${wholeWord ? ' active' : ''}`}
            title="全词匹配"
            aria-pressed={wholeWord}
            onClick={() => setWholeWord((value) => !value)}
          >
            词
          </button>
        </span>
      </div>
    </div>
  );
}