import { describe, expect, it } from 'vitest';
import { parseFrontmatter } from '../src/shared/frontmatter';

describe('parseFrontmatter', () => {
  it('returns the body when there is no frontmatter', () => {
    const info = parseFrontmatter('# Hello\n\nText');
    expect(info.exists).toBe(false);
    expect(info.body).toBe('# Hello\n\nText');
    expect(info.fields).toEqual([]);
  });

  it('parses a YAML frontmatter block', () => {
    const info = parseFrontmatter(
      '---\ntitle: 欢迎\ntags: [a, b]\nnested:\n  value: 1\n---\n\n# Heading\n'
    );
    expect(info.exists).toBe(true);
    expect(info.error).toBeNull();
    expect(info.data).toEqual({ title: '欢迎', tags: ['a', 'b'], nested: { value: 1 } });
    expect(info.fields.map((field) => field.key)).toEqual(['title', 'tags', 'nested']);
    expect(info.body).toBe('# Heading\n');
    expect(info.prefix.endsWith('---\n\n')).toBe(true);
    expect(info.prefix + info.body).toBe(
      '---\ntitle: 欢迎\ntags: [a, b]\nnested:\n  value: 1\n---\n\n# Heading\n'
    );
    expect(info.lineOffset).toBe(7);
  });

  it('supports CRLF and the dot closing marker', () => {
    const info = parseFrontmatter('---\r\ntitle: Test\r\n...\r\nBody');
    expect(info.exists).toBe(true);
    expect(info.data).toEqual({ title: 'Test' });
    expect(info.body).toBe('Body');
  });

  it('reports an unclosed block', () => {
    const info = parseFrontmatter('---\ntitle: Test\nBody');
    expect(info.exists).toBe(true);
    expect(info.error).toContain('结束标记');
  });

  it('reports YAML syntax errors', () => {
    const info = parseFrontmatter('---\ntitle: [unclosed\n---\nBody');
    expect(info.exists).toBe(true);
    expect(info.error).toBeTruthy();
    expect(info.fields).toEqual([]);
  });

  it('rejects a non-map YAML document', () => {
    const info = parseFrontmatter('---\n- one\n- two\n---\nBody');
    expect(info.exists).toBe(true);
    expect(info.error).toContain('键值对');
  });
});