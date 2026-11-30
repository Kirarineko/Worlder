export type AssistantToolKind = 'edit' | 'write' | 'read' | 'glob' | 'grep';

export type ToolDiffRowType = 'context' | 'added' | 'removed' | 'ellipsis';

export interface ToolDiffRow {
  type: ToolDiffRowType;
  text: string;
}

export interface ToolDiffResult {
  rows: ToolDiffRow[];
  truncated: boolean;
}

export interface ReadLine {
  number: number;
  text: string;
}

export interface ParsedReadOutput {
  kind: 'file' | 'directory' | 'raw';
  title: string;
  lines: ReadLine[];
  entries: string[];
  notes: string[];
}

export function assistantToolKind(name: string): AssistantToolKind | null {
  const base =
    name
      .trim()
      .toLowerCase()
      .split(/[./\\:]/)
      .filter(Boolean)
      .pop() ?? '';
  return base === 'edit' ||
    base === 'write' ||
    base === 'read' ||
    base === 'glob' ||
    base === 'grep'
    ? base
    : null;
}

function splitLines(value: string): string[] {
  const normalized = value.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!normalized) {
    return [];
  }
  const lines = normalized.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

export function splitToolContent(value: string): string[] {
  return splitLines(value);
}

export function buildToolDiff(
  oldText: string,
  newText: string,
  maxChangedLines = 240
): ToolDiffResult {
  const oldLines = splitLines(oldText);
  const newLines = splitLines(newText);
  let prefix = 0;
  while (
    prefix < oldLines.length &&
    prefix < newLines.length &&
    oldLines[prefix] === newLines[prefix]
  ) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < oldLines.length - prefix &&
    suffix < newLines.length - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const removed = oldLines.slice(prefix, oldLines.length - suffix);
  const added = newLines.slice(prefix, newLines.length - suffix);
  const rows: ToolDiffRow[] = [];
  const contextLines = 3;
  if (prefix > contextLines) {
    rows.push({ type: 'ellipsis', text: `${prefix - contextLines} 行未显示` });
  }
  for (const text of oldLines.slice(Math.max(0, prefix - contextLines), prefix)) {
    rows.push({ type: 'context', text });
  }
  const perSide = Math.max(1, Math.floor(maxChangedLines / 2));
  let truncated = false;
  for (const text of removed.slice(0, perSide)) {
    rows.push({ type: 'removed', text });
  }
  if (removed.length > perSide) {
    truncated = true;
    rows.push({ type: 'ellipsis', text: `${removed.length - perSide} 行删除内容未显示` });
  }
  for (const text of added.slice(0, perSide)) {
    rows.push({ type: 'added', text });
  }
  if (added.length > perSide) {
    truncated = true;
    rows.push({ type: 'ellipsis', text: `${added.length - perSide} 行新增内容未显示` });
  }
  for (const text of oldLines.slice(
    oldLines.length - suffix,
    oldLines.length - suffix + contextLines
  )) {
    rows.push({ type: 'context', text });
  }
  if (suffix > contextLines) {
    rows.push({ type: 'ellipsis', text: `${suffix - contextLines} 行未显示` });
  }
  return { rows, truncated };
}

export function parseReadOutput(output: string): ParsedReadOutput {
  const rawLines = output.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const title = rawLines[0]?.trim() ?? '';
  let kind: ParsedReadOutput['kind'] = 'raw';
  let startIndex = 0;
  if (title.startsWith('Read file ')) {
    kind = 'file';
    startIndex = 1;
  } else if (title.startsWith('Read directory ')) {
    kind = 'directory';
    startIndex = 1;
  }
  const lines: ReadLine[] = [];
  const entries: string[] = [];
  const notes: string[] = [];
  for (let index = startIndex; index < rawLines.length; index += 1) {
    const line = rawLines[index] ?? '';
    if (!line) {
      continue;
    }
    if (line.startsWith('[Output truncated')) {
      notes.push(line);
      continue;
    }
    if (kind !== 'directory') {
      const match = /^(\d+): ?(.*)$/.exec(line);
      if (match) {
        kind = 'file';
        lines.push({
          number: Number(match[1]),
          text: match[2] ?? ''
        });
        continue;
      }
    }
    if (kind === 'directory') {
      entries.push(line);
    } else {
      notes.push(line);
    }
  }
  return { kind, title, lines, entries, notes };
}

export function filterReadLines(
  lines: ReadLine[],
  offset?: number,
  limit?: number
): ReadLine[] {
  const start =
    offset !== undefined && Number.isFinite(offset) && offset > 0
      ? Math.floor(offset)
      : limit !== undefined && Number.isFinite(limit) && limit > 0
        ? 1
        : undefined;
  const count =
    limit !== undefined && Number.isFinite(limit) && limit > 0
      ? Math.floor(limit)
      : undefined;
  if (start === undefined) {
    return lines;
  }
  const end = count === undefined ? undefined : start + count - 1;
  return lines.filter(
    (line) => line.number >= start && (end === undefined || line.number <= end)
  );
}