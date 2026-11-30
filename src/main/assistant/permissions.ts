import type { AssistantAccessMode } from '../../shared/assistant';
import { GIT_DENY_RULES } from './config';

export interface AssistantPermissionRule {
  action: string;
  resource: string;
  effect: 'allow' | 'ask' | 'deny';
}

const SHELL_DENY_RULES = GIT_DENY_RULES.filter(
  (rule) => rule.action === 'shell'
).map(
  (rule): AssistantPermissionRule => ({
    action: rule.action,
    resource: rule.resource,
    effect: rule.effect
  })
);

export function accessModeRules(mode: AssistantAccessMode): AssistantPermissionRule[] {
  if (mode === 'full') {
    return [];
  }
  return [
    { action: 'shell', resource: '*', effect: 'ask' },
    { action: 'external_directory', resource: '*', effect: 'ask' },
    ...SHELL_DENY_RULES
  ];
}

export function describePermissionAction(action: string): string {
  if (action === 'external_directory') {
    return '访问工作区外路径';
  }
  if (action === 'shell') {
    return ' shell 命令';
  }
  if (action === 'read') {
    return '读取';
  }
  if (action === 'edit') {
    return '编辑';
  }
  return ` ${action}`;
}

function compact(value: string, limit = 240): string {
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length > limit ? `${text.slice(0, limit)}...` : text;
}

export interface PermissionDecisionInput {
  action: string;
  resources: readonly string[];
  save?: readonly string[];
}

export function permissionDecisionNotice(
  permission: PermissionDecisionInput,
  decision: 'once' | 'always' | 'reject'
): string {
  const target = describePermissionAction(permission.action);
  const detail = permission.resources
    .map((resource) => compact(resource))
    .filter(Boolean)
    .join('\n');
  const detailBlock = detail ? `\n请求内容:\n${detail}` : '';
  if (decision === 'reject') {
    return [
      `[Worlder 权限决定] 用户拒绝了本次${target}请求.`,
      '不要重试同一操作, 除非用户明确要求.',
      detailBlock
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (decision === 'always') {
    const scope = (permission.save ?? [])
      .map((item) => compact(item))
      .filter(Boolean)
      .join(', ');
    return [
      `[Worlder 权限决定] 用户允许了本次${target}请求, 并在当前工作区始终允许该范围.`,
      '后续相同范围的请求会自动通过, 其他范围仍会询问.',
      '请根据工具结果继续.',
      detailBlock,
      scope ? `始终允许范围:\n${scope}` : ''
    ]
      .filter(Boolean)
      .join('\n');
  }
  return [
    `[Worlder 权限决定] 用户允许了一次本次${target}请求.`,
    '后续同类请求仍会询问.',
    '请根据工具结果继续.',
    detailBlock
  ]
    .filter(Boolean)
    .join('\n');
}