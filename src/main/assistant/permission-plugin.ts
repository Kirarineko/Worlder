import type { Plugin as PluginTypes } from '@opencode/plugin';
import type { AssistantAccessMode } from '../../shared/assistant';
import { isDangerousShellCommand } from './shell-guard';

export function createPermissionPlugin(
  getMode: () => AssistantAccessMode
): PluginTypes.Plugin {
  return {
    id: 'worlder.permission',
    setup: async (ctx) => {
      await ctx.permission.hook('evaluate', (event) => {
        if (event.action === 'shell' && event.effect !== 'deny') {
          const dangerous = event.resources.find(isDangerousShellCommand);
          if (dangerous) {
            event.effect = 'deny';
            event.message =
              'Worlder 已拦截危险命令. 请改用文件工具, 或让用户手动执行.';
            return;
          }
        }
        if (getMode() === 'full' && event.effect === 'ask') {
          event.effect = 'allow';
        }
      });
    }
  };
}