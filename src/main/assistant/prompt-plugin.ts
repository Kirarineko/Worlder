import type { Plugin as PluginTypes } from '@opencode/plugin';
import defaultPrompt from './prompts/01-system/default.md?raw';
import providerGpt from './prompts/01-system/provider-gpt.md?raw';
import providerGptAstra from './prompts/01-system/provider-gpt-astra.md?raw';
import providerKimi from './prompts/01-system/provider-kimi.md?raw';
import providerMeta from './prompts/01-system/provider-meta.md?raw';
import providerTrinity from './prompts/01-system/provider-trinity.md?raw';
import providerAnthropicAppend from './prompts/01-system/provider-anthropic-append.md?raw';
import toolGuidance from './prompts/01-system/tool-guidance.md?raw';
import explorePrompt from './prompts/02-agents/explore.md?raw';
import summaryPrompt from './prompts/02-agents/summary.md?raw';

const BASE_AGENTS = new Set(['build', 'plan', 'general', 'compaction']);

const AGENT_PROMPTS: Record<string, string> = {
  explore: explorePrompt,
  summary: summaryPrompt
};

export interface WorlderPromptEvent {
  agent: string;
  model: {
    id: string;
    providerID?: string;
  };
  system: Array<{
    type: 'text';
    text: string;
    [key: string]: unknown;
  }>;
  tools: Record<string, unknown>;
}

function guidanceSection(tool: string): string {
  const marker = `## When \`${tool}\` is present`;
  const start = toolGuidance.indexOf(marker);
  if (start < 0) {
    return '';
  }
  const body = toolGuidance.slice(start + marker.length);
  const next = body.search(/\n## /);
  return (next < 0 ? body : body.slice(0, next)).trim();
}

export function renderToolGuidance(tools: Record<string, unknown>): string {
  return ['shell', 'write', 'edit']
    .filter((tool) => Object.hasOwn(tools, tool))
    .map(guidanceSection)
    .filter(Boolean)
    .join('\n');
}

export function renderPrompt(prompt: string, tools: Record<string, unknown>): string {
  return prompt.replace('${OPENCODE_TOOL_GUIDANCE}', renderToolGuidance(tools));
}

export function selectProviderPrompt(modelID: string, modelName = modelID): string {
  const id = modelID.toLowerCase();
  let prompt = defaultPrompt;
  if (id.includes('gpt')) {
    prompt = id.includes('astra') ? providerGptAstra : providerGpt;
  }
  if (id.includes('claude')) {
    prompt = `${prompt}\n\n${providerAnthropicAppend}`;
  }
  if (id.includes('kimi')) {
    prompt = providerKimi;
  }
  if (id.includes('trinity')) {
    prompt = providerTrinity;
  }
  if (id.includes('muse')) {
    prompt = providerMeta.replaceAll('{{MODEL_NAME}}', modelName);
  }
  return prompt;
}

function setSystem(event: WorlderPromptEvent, text: string): void {
  const current = event.system[0];
  if (current) {
    event.system[0] = { ...current, text };
    return;
  }
  event.system.push({ type: 'text', text });
}

export function applyWorlderPrompt(event: WorlderPromptEvent): void {
  const dedicated = AGENT_PROMPTS[event.agent];
  if (dedicated) {
    setSystem(event, dedicated);
    return;
  }
  if (!BASE_AGENTS.has(event.agent)) {
    return;
  }
  setSystem(event, renderPrompt(selectProviderPrompt(event.model.id), event.tools));
}

export const WORLDER_AGENT_CONFIG = {
  build: { system: defaultPrompt.replace('${OPENCODE_TOOL_GUIDANCE}', '') },
  plan: { system: defaultPrompt.replace('${OPENCODE_TOOL_GUIDANCE}', '') },
  general: { system: defaultPrompt.replace('${OPENCODE_TOOL_GUIDANCE}', '') },
  compaction: { system: defaultPrompt.replace('${OPENCODE_TOOL_GUIDANCE}', '') }
};

export function withWorlderAgentConfig(configured: unknown): Record<string, unknown> {
  const current =
    configured && typeof configured === 'object' && !Array.isArray(configured)
      ? (configured as Record<string, unknown>)
      : {};
  const agents: Record<string, unknown> = { ...current };
  for (const [id, prompt] of Object.entries(WORLDER_AGENT_CONFIG)) {
    const existing = current[id];
    agents[id] = {
      ...(existing && typeof existing === 'object' && !Array.isArray(existing)
        ? existing
        : {}),
      ...prompt
    };
  }
  return agents;
}

export function createWorlderPromptPlugin(): PluginTypes.Plugin {
  return {
    id: 'worlder.prompt',
    setup: async (ctx) => {
      const registrations = await Promise.all([
        ctx.session.hook('context', (event) =>
          applyWorlderPrompt(event as unknown as WorlderPromptEvent)
        ),
        ctx.session.hook('compaction', (event) =>
          applyWorlderPrompt(event as unknown as WorlderPromptEvent)
        ),
        ctx.session.hook('generate', (event) =>
          applyWorlderPrompt(event as unknown as WorlderPromptEvent)
        )
      ]);
      return async () => {
        await Promise.all(registrations.map((registration) => registration.dispose()));
      };
    }
  };
}