import type { ReactNode } from 'react';
import { assistantToolInputText } from '@shared/assistant';
import type { AssistantToolPart } from '@shared/assistant';
import {
  assistantToolKind,
  buildToolDiff,
  filterReadLines,
  parseReadOutput,
  splitToolContent
} from '@shared/tool-view';
import type { ReadLine, ToolDiffRow } from '@shared/tool-view';

function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stringField(
  record: Record<string, unknown>,
  keys: string[]
): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string') {
      return value;
    }
  }
  return undefined;
}

function numberField(
  record: Record<string, unknown>,
  key: string
): number | undefined {
  const value = record[key];
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function ToolFileHeader({
  label,
  path,
  meta
}: {
  label: string;
  path: string;
  meta?: string;
}) {
  return (
    <div className="assistant-tool-file">
      <span className="assistant-tool-file-label">{label}</span>
      <span className="assistant-tool-file-path" title={path}>
        {path}
      </span>
      {meta && <span className="assistant-tool-file-meta">{meta}</span>}
    </div>
  );
}

function CodeLines({
  lines,
  truncated
}: {
  lines: ReadLine[];
  truncated?: boolean;
}) {
  return (
    <>
      <div className="assistant-tool-code">
        {lines.map((line) => (
          <div className="assistant-tool-code-line" key={`${line.number}:${line.text}`}>
            <span className="assistant-tool-code-number">{line.number}</span>
            <span className="assistant-tool-code-text">{line.text || ' '}</span>
          </div>
        ))}
      </div>
      {truncated && (
        <span className="assistant-tool-note">内容过长, 只显示前面部分.</span>
      )}
    </>
  );
}

function DiffRows({ rows }: { rows: ToolDiffRow[] }) {
  return (
    <div className="assistant-tool-diff">
      {rows.map((row, index) => (
        <div
          className={`assistant-tool-diff-line ${row.type}`}
          key={`${index}:${row.type}:${row.text.slice(0, 24)}`}
        >
          <span className="assistant-tool-diff-marker">
            {row.type === 'added' ? '+' : row.type === 'removed' ? '-' : ' '}
          </span>
          <span className="assistant-tool-diff-text">{row.text || ' '}</span>
        </div>
      ))}
    </div>
  );
}

function ErrorSection({ error }: { error: string }) {
  return (
    <div className="assistant-tool-section error">
      <span>错误</span>
      <pre>{error}</pre>
    </div>
  );
}

function RawDetails({ tool }: { tool: AssistantToolPart }) {
  const inputText = assistantToolInputText(tool);
  return (
    <>
      {inputText && (
        <div className="assistant-tool-section">
          <span>参数</span>
          <pre>{inputText}</pre>
        </div>
      )}
      {tool.output && (
        <div className="assistant-tool-section">
          <span>结果</span>
          <pre>{tool.output}</pre>
        </div>
      )}
      {tool.error && <ErrorSection error={tool.error} />}
    </>
  );
}

function EditDetails({
  path,
  oldText,
  newText,
  replaceAll
}: {
  path: string;
  oldText: string;
  newText: string;
  replaceAll: boolean;
}) {
  const diff = buildToolDiff(oldText, newText);
  return (
    <div className="assistant-tool-structured">
      <ToolFileHeader
        label="修改文件"
        path={path || '未提供路径'}
        meta={replaceAll ? '全部替换' : undefined}
      />
      {oldText === newText ? (
        <div className="assistant-tool-empty">修改前后内容相同.</div>
      ) : (
        <DiffRows rows={diff.rows} />
      )}
      {diff.truncated && (
        <span className="assistant-tool-note">差异过长, 只显示前面部分.</span>
      )}
    </div>
  );
}

function WriteDetails({ path, content }: { path: string; content: string }) {
  const lines = splitToolContent(content);
  const limit = 500;
  const visible = lines.slice(0, limit).map((text, index) => ({
    number: index + 1,
    text
  }));
  return (
    <div className="assistant-tool-structured">
      <ToolFileHeader label="写入文件" path={path || '未提供路径'} />
      {visible.length === 0 ? (
        <div className="assistant-tool-empty">空文件</div>
      ) : (
        <CodeLines lines={visible} truncated={lines.length > limit} />
      )}
    </div>
  );
}

function readPath(title: string): string {
  return title
    .replace(/^Read (?:file|directory) /, '')
    .replace(/, (?:lines \d|entries \d|0 (?:lines|entries)).*$/, '');
}

function ReadDetails({
  output,
  path,
  offset,
  limit
}: {
  output: string;
  path: string;
  offset?: number;
  limit?: number;
}) {
  const parsed = parseReadOutput(output);
  const lines = filterReadLines(parsed.lines, offset, limit);
  const shownPath = path || readPath(parsed.title);
  const range =
    lines.length > 0
      ? `${lines[0]?.number}-${lines[lines.length - 1]?.number} 行`
      : parsed.kind === 'file'
        ? '0 行'
        : undefined;
  return (
    <div className="assistant-tool-structured">
      <ToolFileHeader
        label={parsed.kind === 'directory' ? '浏览目录' : '读取'}
        path={shownPath || '未提供路径'}
        meta={range}
      />
      {parsed.kind === 'file' && lines.length === 0 && (
        <div className="assistant-tool-empty">没有读取到行.</div>
      )}
      {parsed.kind === 'file' && lines.length > 0 && <CodeLines lines={lines} />}
      {parsed.kind === 'directory' && (
        <div className="assistant-tool-code">
          {parsed.entries.length === 0 && (
            <div className="assistant-tool-empty">空目录</div>
          )}
          {parsed.entries.map((entry, index) => (
            <div className="assistant-tool-code-line" key={`${index}:${entry}`}>
              <span className="assistant-tool-code-text">{entry}</span>
            </div>
          ))}
        </div>
      )}
      {parsed.kind === 'raw' && <pre className="assistant-tool-raw">{output}</pre>}
      {parsed.kind !== 'raw' &&
        parsed.notes.map((note, index) => (
          <span className="assistant-tool-note" key={`${index}:${note}`}>
            {note}
          </span>
        ))}
    </div>
  );
}

function SearchDetails({ pattern }: { pattern: string }) {
  return (
    <div className="assistant-tool-structured">
      <div className="assistant-tool-search">
        <span>搜索关键词</span>
        <code>{pattern}</code>
      </div>
    </div>
  );
}

export function AssistantToolDetails({ tool }: { tool: AssistantToolPart }) {
  const input = recordOf(tool.input);
  const kind = assistantToolKind(tool.name);
  let content: ReactNode = null;
  if (input && kind === 'edit') {
    const oldText = stringField(input, ['oldString', 'old_string']);
    const newText = stringField(input, ['newString', 'new_string']);
    if (oldText !== undefined && newText !== undefined) {
      content = (
        <EditDetails
          path={stringField(input, ['path', 'filePath', 'file_path']) ?? ''}
          oldText={oldText}
          newText={newText}
          replaceAll={input.replaceAll === true}
        />
      );
    }
  } else if (input && kind === 'write') {
    const fileContent = stringField(input, ['content']);
    if (fileContent !== undefined) {
      content = (
        <WriteDetails
          path={stringField(input, ['path', 'filePath', 'file_path']) ?? ''}
          content={fileContent}
        />
      );
    }
  } else if (input && kind === 'read' && tool.output) {
    content = (
      <ReadDetails
        output={tool.output}
        path={stringField(input, ['path', 'filePath', 'file_path']) ?? ''}
        offset={numberField(input, 'offset')}
        limit={numberField(input, 'limit')}
      />
    );
  } else if (input && (kind === 'glob' || kind === 'grep')) {
    const pattern = stringField(input, ['pattern', 'query'])?.trim();
    if (pattern) {
      content = <SearchDetails pattern={pattern} />;
    }
  }
  if (!content) {
    return <RawDetails tool={tool} />;
  }
  return (
    <>
      {content}
      {tool.error && <ErrorSection error={tool.error} />}
    </>
  );
}