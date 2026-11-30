import { describe, expect, it } from 'vitest';
import {
  assistantToolKind,
  buildToolDiff,
  filterReadLines,
  parseReadOutput
} from '../src/shared/tool-view';

describe('assistant tool view', () => {
  it('recognizes built-in tool names', () => {
    expect(assistantToolKind('edit')).toBe('edit');
    expect(assistantToolKind('opencode.tool.write')).toBe('write');
    expect(assistantToolKind('read')).toBe('read');
    expect(assistantToolKind('glob')).toBe('glob');
    expect(assistantToolKind('grep')).toBe('grep');
    expect(assistantToolKind('bash')).toBeNull();
  });

  it('builds line diffs with context and changed lines', () => {
    const result = buildToolDiff(
      '# 莱莉\n\n旧内容\n保持不变',
      '# 莱莉\n\n新内容\n保持不变'
    );
    expect(result.rows).toEqual([
      { type: 'context', text: '# 莱莉' },
      { type: 'context', text: '' },
      { type: 'removed', text: '旧内容' },
      { type: 'added', text: '新内容' },
      { type: 'context', text: '保持不变' }
    ]);
    expect(result.truncated).toBe(false);
  });

  it('parses read output and keeps the requested line range', () => {
    const parsed = parseReadOutput(
      [
        'Read file C:\\World\\基础\\档案.md, lines 10-12',
        '10: 第一行',
        '11: 第二行',
        '12: 第三行'
      ].join('\n')
    );
    expect(parsed.kind).toBe('file');
    expect(parsed.lines).toEqual([
      { number: 10, text: '第一行' },
      { number: 11, text: '第二行' },
      { number: 12, text: '第三行' }
    ]);
    expect(filterReadLines(parsed.lines, 11, 1)).toEqual([
      { number: 11, text: '第二行' }
    ]);
  });

  it('parses directory and raw read output', () => {
    const directory = parseReadOutput(
      ['Read directory C:\\World, entries 1-2', '基础', '角色'].join('\n')
    );
    expect(directory.kind).toBe('directory');
    expect(directory.entries).toEqual(['基础', '角色']);

    const raw = parseReadOutput('Image read successfully');
    expect(raw.kind).toBe('raw');
    expect(raw.lines).toEqual([]);
  });
});