import { describe, expect, it } from 'vitest';
import {
  normalizeWorldPath,
  relativeInsideDirectory,
  resolveWithin,
  toPosixPath,
  validateEntryName
} from '../src/shared/paths';

describe('paths', () => {
  it('normalizes separators', () => {
    expect(toPosixPath('基础\\角色\\档案.md')).toBe('基础/角色/档案.md');
    expect(normalizeWorldPath('./基础/档案.md')).toBe('基础/档案.md');
  });

  it('rejects escaping and absolute paths', () => {
    expect(() => normalizeWorldPath('../secret')).toThrow();
    expect(() => normalizeWorldPath('/etc/passwd')).toThrow();
    expect(() => normalizeWorldPath('C:/secret')).toThrow();
    expect(() => normalizeWorldPath('a//b')).toThrow();
    expect(() => normalizeWorldPath('')).toThrow();
  });

  it('resolves relative references within the world', () => {
    expect(resolveWithin('基础/角色', '立绘.png')).toBe('基础/角色/立绘.png');
    expect(resolveWithin('基础/角色', '../城市/地图.png')).toBe('基础/城市/地图.png');
    expect(resolveWithin('基础', '../../outside.png')).toBeNull();
    expect(resolveWithin('基础', '/absolute.png')).toBeNull();
  });

  it('validates entry names', () => {
    expect(validateEntryName('新文档.md')).toBeNull();
    expect(validateEntryName('角色 1')).toBeNull();
    expect(validateEntryName('')).toBeTruthy();
    expect(validateEntryName('a/b')).toBeTruthy();
    expect(validateEntryName('CON')).toBeTruthy();
    expect(validateEntryName('name.')).toBeTruthy();
    expect(validateEntryName(' name')).toBeTruthy();
  });

  it('finds files inside a workspace directory', () => {
    expect(relativeInsideDirectory('C:\\World', 'c:/World/角色/档案.md')).toBe(
      '角色/档案.md'
    );
    expect(relativeInsideDirectory('/world', '/world/角色/档案.md')).toBe(
      '角色/档案.md'
    );
    expect(relativeInsideDirectory('C:\\World', 'C:\\Other\\档案.md')).toBeNull();
    expect(relativeInsideDirectory('/world', '/worldly/档案.md')).toBeNull();
  });
});