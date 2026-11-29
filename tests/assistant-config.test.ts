import { describe, expect, it } from 'vitest';
import { normalizeAssistantModelEntries } from '../src/shared/assistant';
import { buildOpenCodeRuntime } from '../src/main/assistant/config';
import type { AssistantRuntimeSettings } from '../src/main/assistant/types';

function runtimeSettings(): AssistantRuntimeSettings {
  return {
    providers: [
      {
        id: 'deepseek',
        kind: 'deepseek',
        protocol: 'openai-chat',
        name: 'DeepSeek',
        baseUrl: 'https://api.deepseek.com/v1',
        models: [
          { id: 'deepseek-chat', enabled: true },
          { id: 'deepseek-reasoner', enabled: false }
        ],
        apiKey: '',
        apiKeyEncrypted: false,
        resolvedApiKey: 'sk-deepseek'
      },
      {
        id: 'router',
        kind: 'openai-compatible',
        protocol: 'openai-responses',
        name: 'Local Router',
        baseUrl: 'http://127.0.0.1:9000/v1',
        models: [{ id: 'model-a', enabled: true }],
        apiKey: '',
        apiKeyEncrypted: false,
        resolvedApiKey: 'sk-router'
      },
      {
        id: 'claude',
        kind: 'anthropic',
        protocol: 'anthropic',
        name: 'Anthropic',
        baseUrl: 'https://api.anthropic.com',
        models: [{ id: 'claude-sonnet', enabled: true }],
        apiKey: '',
        apiKeyEncrypted: false,
        resolvedApiKey: 'sk-anthropic'
      },
      {
        id: 'gemini',
        kind: 'google',
        protocol: 'gemini',
        name: 'Gemini',
        baseUrl: 'https://generativelanguage.googleapis.com',
        models: [{ id: 'gemini-pro', enabled: true }],
        apiKey: '',
        apiKeyEncrypted: false,
        resolvedApiKey: 'sk-google'
      },
      {
        id: 'local',
        kind: 'ollama',
        protocol: 'openai-chat',
        name: 'Ollama',
        baseUrl: 'http://127.0.0.1:11434/v1',
        models: [{ id: 'llama3.2', enabled: true }],
        apiKey: '',
        apiKeyEncrypted: false,
        resolvedApiKey: ''
      },
      {
        id: 'unused',
        kind: 'openai',
        protocol: 'openai-chat',
        name: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        models: [{ id: 'gpt', enabled: true }],
        apiKey: '',
        apiKeyEncrypted: false,
        resolvedApiKey: ''
      }
    ],
    defaultModel: { providerID: 'deepseek', modelID: 'deepseek-chat' }
  };
}

describe('assistant runtime config', () => {
  it('builds explicit providers and enabled models', () => {
    const runtime = buildOpenCodeRuntime(runtimeSettings());
    expect(runtime.providerIDs).toEqual([
      'deepseek',
      'router',
      'claude',
      'gemini',
      'local'
    ]);
    const providers = runtime.config.providers as Record<string, unknown>;
    expect(providers.deepseek).toMatchObject({
      name: 'DeepSeek',
      package: 'aisdk:@ai-sdk/openai-compatible',
      settings: {
        apiKey: 'sk-deepseek',
        baseURL: 'https://api.deepseek.com/v1'
      },
      models: {
        'deepseek-chat': { name: 'deepseek-chat' }
      }
    });
    expect(providers.router).toMatchObject({
      package: '@opencode/ai/providers/openai-compatible/responses'
    });
    expect(providers.claude).toMatchObject({
      package: '@opencode/ai/providers/anthropic-compatible'
    });
    expect(providers.gemini).toMatchObject({
      package: '@opencode/ai/providers/google'
    });
    expect(providers.local).toMatchObject({
      settings: {
        apiKey: 'worlder-local',
        baseURL: 'http://127.0.0.1:11434/v1'
      }
    });
    expect(providers.unused).toBeUndefined();
    expect(runtime.allowedModels).toEqual([
      { providerID: 'deepseek', modelID: 'deepseek-chat' },
      { providerID: 'router', modelID: 'model-a' },
      { providerID: 'claude', modelID: 'claude-sonnet' },
      { providerID: 'gemini', modelID: 'gemini-pro' },
      { providerID: 'local', modelID: 'llama3.2' }
    ]);
  });

  it('denies Git access and MCP by default', () => {
    const runtime = buildOpenCodeRuntime(runtimeSettings());
    expect(runtime.config.snapshots).toBe(false);
    expect(runtime.config.permissions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'shell', resource: 'git *', effect: 'deny' }),
        expect.objectContaining({ action: 'read', resource: '.git/**', effect: 'deny' })
      ])
    );
    expect(runtime.config.policies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'mcp.use', resource: '*', effect: 'deny' })
      ])
    );
  });
});

describe('assistant model entries', () => {
  it('normalizes legacy ids and enabled state', () => {
    expect(
      normalizeAssistantModelEntries([
        ' a ',
        { id: 'b', enabled: false },
        { id: 'a', enabled: true },
        { id: ' ', enabled: true },
        ''
      ])
    ).toEqual([
      { id: 'a', enabled: true },
      { id: 'b', enabled: false }
    ]);
  });
});