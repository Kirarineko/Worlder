import { describe, expect, it } from 'vitest';
import defaultPrompt from '../src/main/assistant/prompts/01-system/default.md?raw';
import providerGpt from '../src/main/assistant/prompts/01-system/provider-gpt.md?raw';
import providerGptAstra from '../src/main/assistant/prompts/01-system/provider-gpt-astra.md?raw';
import providerKimi from '../src/main/assistant/prompts/01-system/provider-kimi.md?raw';
import providerMeta from '../src/main/assistant/prompts/01-system/provider-meta.md?raw';
import providerTrinity from '../src/main/assistant/prompts/01-system/provider-trinity.md?raw';
import providerAnthropicAppend from '../src/main/assistant/prompts/01-system/provider-anthropic-append.md?raw';
import explorePrompt from '../src/main/assistant/prompts/02-agents/explore.md?raw';
import summaryPrompt from '../src/main/assistant/prompts/02-agents/summary.md?raw';
import {
  applyWorlderPrompt,
  createWorlderPromptPlugin,
  renderPrompt,
  selectProviderPrompt,
  withWorlderAgentConfig,
  WORLDER_AGENT_CONFIG,
  type WorlderPromptEvent
} from '../src/main/assistant/prompt-plugin';

function event(
  agent: string,
  modelID: string,
  tools: Record<string, unknown> = { read: {}, write: {}, edit: {}, shell: {} }
): WorlderPromptEvent {
  return {
    agent,
    model: { id: modelID, providerID: 'test' },
    system: [{ type: 'text', text: 'old prompt' }],
    tools
  };
}

describe('Worlder prompts', () => {
  it('selects provider prompts by model id', () => {
    expect(selectProviderPrompt('deepseek-v4')).toBe(defaultPrompt);
    expect(selectProviderPrompt('gpt-5')).toBe(providerGpt);
    expect(selectProviderPrompt('gpt-5-astra')).toBe(providerGptAstra);
    expect(selectProviderPrompt('kimi-k2')).toBe(providerKimi);
    expect(selectProviderPrompt('trinity-large')).toBe(providerTrinity);
    expect(selectProviderPrompt('claude-sonnet')).toBe(
      `${defaultPrompt}\n\n${providerAnthropicAppend}`
    );
    expect(selectProviderPrompt('muse-spark', 'Muse Spark')).toBe(
      providerMeta.replaceAll('{{MODEL_NAME}}', 'Muse Spark')
    );
  });

  it('renders tool guidance only for available tools', () => {
    const rendered = renderPrompt('before\n${OPENCODE_TOOL_GUIDANCE}\nafter', {
      shell: {},
      write: {},
      edit: {}
    });
    expect(rendered).toContain('Prefer dedicated tools');
    expect(rendered).toContain('Use the write tool');
    expect(rendered).toContain('Use the edit tool');
    expect(rendered).not.toContain('${OPENCODE_TOOL_GUIDANCE}');

    const withoutTools = renderPrompt('before\n${OPENCODE_TOOL_GUIDANCE}\nafter', {});
    expect(withoutTools).toBe('before\n\nafter');
  });

  it('applies the base prompt to primary agents', () => {
    const input = event('build', 'gpt-5');
    applyWorlderPrompt(input);
    expect(input.system[0]?.text).toBe(renderPrompt(providerGpt, input.tools));
    expect(input.system[0]?.text).not.toContain('${OPENCODE_TOOL_GUIDANCE}');
  });

  it('keeps dedicated agent prompts', () => {
    const explore = event('explore', 'gpt-5');
    applyWorlderPrompt(explore);
    expect(explore.system[0]?.text).toBe(explorePrompt);

    const summary = event('summary', 'gpt-5');
    applyWorlderPrompt(summary);
    expect(summary.system[0]?.text).toBe(summaryPrompt);

    const title = event('title', 'gpt-5');
    applyWorlderPrompt(title);
    expect(title.system[0]?.text).toBe('old prompt');
  });

  it('creates a system part when the event has none', () => {
    const input = event('build', 'deepseek');
    input.system = [];
    applyWorlderPrompt(input);
    expect(input.system).toHaveLength(1);
    expect(input.system[0]?.text).toContain('Worlder');
  });

  it('registers context, compaction and generate hooks', async () => {
    const hooks = new Map<string, (input: unknown) => void>();
    const cleanups: Array<() => void> = [];
    const plugin = createWorlderPromptPlugin();
    const cleanup = await plugin.setup({
      session: {
        hook: async (name: string, callback: (input: unknown) => void) => {
          hooks.set(name, callback);
          return {
            dispose: async () => {
              cleanups.push(() => undefined);
            }
          };
        }
      }
    } as never);

    expect([...hooks.keys()]).toEqual(['context', 'compaction', 'generate']);
    const input = event('build', 'deepseek');
    hooks.get('context')?.(input);
    expect(input.system[0]?.text).toContain('Worlder');

    if (typeof cleanup === 'function') {
      await cleanup();
    }
    expect(cleanups).toHaveLength(3);
  });

  it('keeps configured agent prompts free of placeholders', () => {
    expect(Object.keys(WORLDER_AGENT_CONFIG).sort()).toEqual([
      'build',
      'compaction',
      'general',
      'plan'
    ]);
    for (const config of Object.values(WORLDER_AGENT_CONFIG)) {
      expect(config.system).toContain('Worlder');
      expect(config.system).not.toContain('${OPENCODE_TOOL_GUIDANCE}');
    }
    const merged = withWorlderAgentConfig({
      build: { description: 'custom' },
      custom: { system: 'custom prompt' }
    });
    expect(merged.build).toMatchObject({
      description: 'custom',
      system: WORLDER_AGENT_CONFIG.build.system
    });
    expect(merged.custom).toEqual({ system: 'custom prompt' });
  });
});