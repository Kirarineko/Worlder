import { describe, expect, it } from 'vitest';
import {
  parseFrontmatter,
  setFrontmatterField
} from '../src/shared/frontmatter';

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

describe('setFrontmatterField', () => {
  it('updates a scalar field and preserves the body', () => {
    const source = '---\nname: 旧名\ntags: [a, b]\n---\n\n# 标题\n\n正文\n';
    const next = setFrontmatterField(source, 'name', '新名');
    const info = parseFrontmatter(next);

    expect(info.data).toEqual({ name: '新名', tags: ['a', 'b'] });
    expect(info.body).toBe('# 标题\n\n正文\n');
    expect(next).toContain('---\n\n# 标题');
  });

  it('updates arrays and nested objects', () => {
    const source = '---\naliases: []\nnameOther:\n  en: Old\n---\nBody';
    const withAliases = setFrontmatterField(source, 'aliases', ['甲', '乙']);
    const withRecord = setFrontmatterField(withAliases, 'nameOther', {
      en: 'New',
      zh: '新'
    });
    const info = parseFrontmatter(withRecord);

    expect(info.data).toEqual({
      aliases: ['甲', '乙'],
      nameOther: { en: 'New', zh: '新' }
    });
    expect(info.body).toBe('Body');
  });

  it('keeps YAML comments when editing a field', () => {
    const source = '---\n# keep me\nname: Old\ntags: []\n---\nBody';
    const next = setFrontmatterField(source, 'name', 'New');

    expect(next).toContain('# keep me');
    expect(parseFrontmatter(next).data).toEqual({ name: 'New', tags: [] });
  });

  it('preserves CRLF line endings', () => {
    const source = '---\r\nname: Old\r\n---\r\n\r\nBody\r\n';
    const next = setFrontmatterField(source, 'name', 'New');

    expect(next).toContain('\r\n');
    expect(next).not.toMatch(/[^\r]\n/);
    expect(parseFrontmatter(next).data).toEqual({ name: 'New' });
  });

  it('does not edit invalid frontmatter', () => {
    const source = '---\nname: [broken\n---\nBody';
    expect(setFrontmatterField(source, 'name', 'Next')).toBe(source);
  });
});