import { describe, expect, it } from 'vitest';
import { isAssistantAccessMode } from '../src/shared/assistant';
import {
  accessModeRules,
  permissionDecisionNotice
} from '../src/main/assistant/permissions';

describe('assistant access mode', () => {
  it('asks for shell commands and external paths in standard mode', () => {
    const rules = accessModeRules('standard');
    expect(rules).toEqual(
      expect.arrayContaining([
        { action: 'shell', resource: '*', effect: 'ask' },
        { action: 'external_directory', resource: '*', effect: 'ask' }
      ])
    );
  });

  it('keeps Git shell denies after the ask rule', () => {
    const rules = accessModeRules('standard');
    const ask = rules.findIndex(
      (rule) => rule.action === 'shell' && rule.resource === '*'
    );
    const deny = rules.findIndex(
      (rule) => rule.action === 'shell' && rule.resource === 'git *'
    );
    expect(ask).toBeGreaterThanOrEqual(0);
    expect(deny).toBeGreaterThan(ask);
  });

  it('uses no extra session rules in full mode', () => {
    expect(accessModeRules('full')).toEqual([]);
  });

  it('validates access mode values', () => {
    expect(isAssistantAccessMode('standard')).toBe(true);
    expect(isAssistantAccessMode('full')).toBe(true);
    expect(isAssistantAccessMode('open')).toBe(false);
  });
});

describe('permission decision notice', () => {
  const request = {
    action: 'external_directory',
    resources: ['C:/outside/*'],
    save: ['C:/outside/*']
  };

  it('tells the model that one request was allowed once', () => {
    const notice = permissionDecisionNotice(request, 'once');
    expect(notice).toContain('允许了一次');
    expect(notice).toContain('C:/outside/*');
    expect(notice).toContain('后续同类请求仍会询问');
  });

  it('tells the model that the range is always allowed', () => {
    const notice = permissionDecisionNotice(request, 'always');
    expect(notice).toContain('始终允许');
    expect(notice).toContain('始终允许范围');
    expect(notice).toContain('C:/outside/*');
  });

  it('tells the model that the request was rejected', () => {
    const notice = permissionDecisionNotice(request, 'reject');
    expect(notice).toContain('用户拒绝了');
    expect(notice).toContain('不要重试');
  });
});