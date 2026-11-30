import {
  assistantProviderPreset,
  normalizeAssistantModelEfforts
} from '../../shared/assistant';
import type { AssistantProviderProtocol } from '../../shared/assistant';
import type { AssistantRuntimeSettings } from './types';

export const GIT_DENY_RULES = [
  { action: 'shell', resource: 'git *', effect: 'deny' },
  { action: 'shell', resource: 'git.exe *', effect: 'deny' },
  { action: 'shell', resource: 'gh *', effect: 'deny' },
  { action: 'shell', resource: 'gh.exe *', effect: 'deny' },
  { action: 'shell', resource: '*/git *', effect: 'deny' },
  { action: 'shell', resource: '*/git.exe *', effect: 'deny' },
  { action: 'shell', resource: '*/gh *', effect: 'deny' },
  { action: 'shell', resource: '*/gh.exe *', effect: 'deny' },
  { action: 'read', resource: '.git/**', effect: 'deny' },
  { action: 'read', resource: '**/.git/**', effect: 'deny' },
  { action: 'edit', resource: '.git/**', effect: 'deny' },
  { action: 'edit', resource: '**/.git/**', effect: 'deny' },
  { action: 'read', resource: '.gitignore', effect: 'deny' },
  { action: 'read', resource: '**/.gitignore', effect: 'deny' },
  { action: 'edit', resource: '.gitignore', effect: 'deny' },
  { action: 'edit', resource: '**/.gitignore', effect: 'deny' },
  { action: 'read', resource: '.gitattributes', effect: 'deny' },
  { action: 'read', resource: '**/.gitattributes', effect: 'deny' },
  { action: 'edit', resource: '.gitattributes', effect: 'deny' },
  { action: 'edit', resource: '**/.gitattributes', effect: 'deny' }
] as const;

export const EXTERNAL_DIRECTORY_RULES = [
  { action: 'external_directory', resource: '*', effect: 'ask' }
] as const;

function packageForProtocol(protocol: AssistantProviderProtocol): string {
  if (protocol === 'openai-responses') {
    return '@opencode/ai/providers/openai-compatible/responses';
  }
  if (protocol === 'anthropic') {
    return '@opencode/ai/providers/anthropic-compatible';
  }
  if (protocol === 'gemini') {
    return '@opencode/ai/providers/google';
  }
  return 'aisdk:@ai-sdk/openai-compatible';
}

export interface OpenCodeRuntimeConfig {
  config: Record<string, unknown>;
  providerIDs: string[];
  allowedModels: Array<{ providerID: string; modelID: string }>;
}

export function buildOpenCodeRuntime(settings: AssistantRuntimeSettings): OpenCodeRuntimeConfig {
  const providers: Record<string, unknown> = {};
  const allowedModels: Array<{ providerID: string; modelID: string }> = [];
  for (const provider of settings.providers) {
    const preset = assistantProviderPreset(provider.kind);
    const apiKey = provider.resolvedApiKey.trim();
    if (preset.needsKey && !apiKey) {
      continue;
    }
    const baseUrl = provider.baseUrl.trim() || preset.baseUrl;
    const enabledModels = provider.models.filter(
      (model) => model.enabled && model.id.trim()
    );
    if (!baseUrl || enabledModels.length === 0) {
      continue;
    }
    providers[provider.id] = {
      name: provider.name || preset.label,
      package: packageForProtocol(provider.protocol),
      settings: {
        apiKey: apiKey || 'worlder-local',
        baseURL: baseUrl
      },
      models: Object.fromEntries(
        enabledModels.map((model) => {
          const modelID = model.id.trim();
          const efforts = normalizeAssistantModelEfforts(model.efforts);
          return [
            modelID,
            {
              name: modelID,
              ...(model.contextLimit && model.contextLimit > 0
                ? { limit: { context: model.contextLimit } }
                : {}),
              ...(efforts.length > 0
                ? {
                    capabilities: {
                      reasoning: { supported: true, effort: efforts }
                    }
                  }
                : { variants: [] })
            }
          ];
        })
      )
    };
    for (const model of enabledModels) {
      allowedModels.push({ providerID: provider.id, modelID: model.id.trim() });
    }
  }
  return {
    providerIDs: Object.keys(providers),
    allowedModels,
    config: {
      update: 'disable',
      share: 'disabled',
      snapshots: false,
      permissions: [...GIT_DENY_RULES, ...EXTERNAL_DIRECTORY_RULES],
      policies: [
        { action: 'mcp.use', resource: '*', effect: 'deny' },
        { action: 'integration.connect', resource: '*', effect: 'deny' }
      ],
      providers
    }
  };
}