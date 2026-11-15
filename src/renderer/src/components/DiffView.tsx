import { Copy, Loader2 } from 'lucide-react';
import type { DiffTab } from '../state/types';

interface Props {
  tab: DiffTab;
  onCopy: (value: string) => void;
}

const MAX_LINES = 5000;

function lineClass(line: string): string {
  if (line.startsWith('diff --git') || line.startsWith('index ')) {
    return 'diff-meta';
  }
  if (line.startsWith('+++') || line.startsWith('---')) {
    return 'diff-file';
  }
  if (line.startsWith('@@')) {
    return 'diff-hunk';
  }
  if (line.startsWith('+')) {
    return 'diff-add';
  }
  if (line.startsWith('-')) {
    return 'diff-del';
  }
  return 'diff-context';
}

export function DiffView({ tab, onCopy }: Props) {
  const lines = tab.diff.split('\n');
  const shown = lines.slice(0, MAX_LINES);
  return (
    <div className="diff-view">
      <div className="editor-toolbar">
        <div className="diff-heading">
          <span className="diff-title">{tab.title}</span>
          <span className="diff-subtitle">{tab.subtitle}</span>
        </div>
        <div className="editor-tools">
          <button
            type="button"
            className="icon-button"
            title="复制路径或哈希"
            onClick={() => onCopy(tab.copyValue)}
          >
            <Copy size={14} />
          </button>
        </div>
      </div>
      <div className="diff-scroll">
        {tab.loading ? (
          <div className="editor-loading">
            <Loader2 size={18} className="spin" />
            <span>正在读取差异</span>
          </div>
        ) : (
          <pre className="diff-pre">
            {shown.map((line, index) => (
              <div key={index} className={`diff-line ${lineClass(line)}`}>
                <span className="diff-line-number">{index + 1}</span>
                <span className="diff-line-text">{line || ' '}</span>
              </div>
            ))}
          </pre>
        )}
        {(tab.truncated || lines.length > MAX_LINES) && (
          <div className="diff-truncated">差异过长, 只显示前 {Math.min(lines.length, MAX_LINES)} 行</div>
        )}
      </div>
    </div>
  );
}