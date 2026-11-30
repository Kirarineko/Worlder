import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const context = vi.hoisted(() => ({ userData: '' }));

vi.mock('electron', () => ({
  app: {
    getPath: () => context.userData
  },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (value: string) => Buffer.from(`enc:${value}`, 'utf8'),
    decryptString: (value: Buffer) => value.toString('utf8').replace(/^enc:/, '')
  }
}));

import { SettingsService } from '../src/main/settings';

let dirs: string[] = [];

beforeEach(async () => {
  const dir = await mkdtemp(join(tmpdir(), 'worlder-assistant-settings-'));
  dirs.push(dir);
  context.userData = dir;
});

afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50));
  await Promise.all(
    dirs.splice(0).map((dir) =>
      rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 })
    )
  );
});

describe('assistant settings', () => {
  it('stores keys encrypted and never exposes them in the public view', async () => {
    const service = new SettingsService();
    const view = service.updateAssistantSettings({
      providers: [
        {
          id: 'deepseek',
          kind: 'deepseek',
          protocol: 'openai-chat',
          name: 'DeepSeek',
          baseUrl: 'https://api.deepseek.com/v1',
          models: [{ id: 'deepseek-chat', enabled: true, efforts: [] }],
          apiKey: 'sk-secret'
        }
      ],
      defaultModel: { providerID: 'deepseek', modelID: 'deepseek-chat' }
    });
    expect(view.keyStorage).toBe('os');
    expect(view.providers[0]).toMatchObject({
      id: 'deepseek',
      kind: 'deepseek',
      hasApiKey: true
    });
    expect('apiKey' in (view.providers[0] as object)).toBe(false);

    await vi.waitFor(() => {
      expect(existsSync(join(context.userData, 'settings.json'))).toBe(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    const raw = await readFile(join(context.userData, 'settings.json'), 'utf8');
    expect(raw).not.toContain('sk-secret');

    const runtime = service.assistantRuntimeSettings();
    expect(runtime.providers[0]?.resolvedApiKey).toBe('sk-secret');

    const reopened = new SettingsService();
    expect(reopened.assistantSettings().providers[0]?.hasApiKey).toBe(true);
    expect(reopened.assistantRuntimeSettings().providers[0]?.resolvedApiKey).toBe(
      'sk-secret'
    );
  });

  it('keeps a stored key when the update omits it, and clears it with null', () => {
    const service = new SettingsService();
    service.updateAssistantSettings({
      providers: [
        {
          id: 'router',
          kind: 'openai-compatible',
          protocol: 'openai-chat',
          name: 'Router',
          baseUrl: 'http://127.0.0.1:9000/v1',
          models: [{ id: 'model-a', enabled: true, efforts: [] }],
          apiKey: 'sk-router'
        }
      ],
      defaultModel: { providerID: 'router', modelID: 'model-a' }
    });
    service.updateAssistantSettings({
      providers: [
        {
          id: 'router',
          kind: 'openai-compatible',
          protocol: 'openai-chat',
          name: 'Router',
          baseUrl: 'http://127.0.0.1:9000/v1',
          models: [
            { id: 'model-a', enabled: true, efforts: [] },
            { id: 'model-b', enabled: false, efforts: [] }
          ]
        }
      ],
      defaultModel: null
    });
    expect(service.assistantSettings().providers[0]?.hasApiKey).toBe(true);
    expect(service.assistantRuntimeSettings().providers[0]?.models).toEqual([
      { id: 'model-a', enabled: true, efforts: [] },
      { id: 'model-b', enabled: false, efforts: [] }
    ]);

    service.updateAssistantSettings({
      providers: [
        {
          id: 'router',
          kind: 'openai-compatible',
          protocol: 'openai-chat',
          name: 'Router',
          baseUrl: 'http://127.0.0.1:9000/v1',
          models: [{ id: 'model-a', enabled: true, efforts: [] }],
          apiKey: null
        }
      ],
      defaultModel: null
    });
    expect(service.assistantSettings().providers[0]?.hasApiKey).toBe(false);
    expect(service.assistantRuntimeSettings().providers[0]?.resolvedApiKey).toBe('');
  });

  it('keeps model efforts and default variant', () => {
    const service = new SettingsService();
    service.updateAssistantSettings({
      providers: [
        {
          id: 'router',
          kind: 'openai-compatible',
          protocol: 'openai-chat',
          name: 'Router',
          baseUrl: 'http://127.0.0.1:9000/v1',
          models: [
            {
              id: 'model-a',
              enabled: true,
              efforts: ['low', 'high', 'ultra-custom']
            }
          ]
        }
      ],
      defaultModel: {
        providerID: 'router',
        modelID: 'model-a',
        variant: 'high'
      }
    });
    expect(service.assistantSettings().providers[0]?.models).toEqual([
      {
        id: 'model-a',
        enabled: true,
        efforts: ['low', 'high', 'ultra-custom']
      }
    ]);
    expect(service.assistantSettings().defaultModel).toEqual({
      providerID: 'router',
      modelID: 'model-a',
      variant: 'high'
    });
  });

  it('drops default models whose provider is not configured', () => {
    const service = new SettingsService();
    service.updateAssistantSettings({
      providers: [
        {
          id: 'local',
          kind: 'ollama',
          protocol: 'openai-chat',
          name: 'Ollama',
          baseUrl: 'http://127.0.0.1:11434/v1',
          models: [{ id: 'llama3.2', enabled: true, efforts: [] }]
        }
      ],
      defaultModel: { providerID: 'deepseek', modelID: 'deepseek-chat' }
    });
    expect(service.assistantSettings().defaultModel).toBeNull();
    expect(
      service.setAssistantDefaultModel({ providerID: 'deepseek', modelID: 'x' }).defaultModel
    ).toBeNull();
    expect(
      service.setAssistantDefaultModel({
        providerID: 'local',
        modelID: 'llama3.2'
      }).defaultModel
    ).toEqual({ providerID: 'local', modelID: 'llama3.2' });
  });

  it('persists access mode and keeps it when providers update', async () => {
    const service = new SettingsService();
    expect(service.assistantSettings().accessMode).toBe('standard');
    service.setAssistantAccessMode('full');
    expect(service.assistantSettings().accessMode).toBe('full');
    service.updateAssistantSettings({ providers: [], defaultModel: null });
    expect(service.assistantSettings().accessMode).toBe('full');
    await vi.waitFor(() => {
      expect(existsSync(join(context.userData, 'settings.json'))).toBe(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(new SettingsService().assistantSettings().accessMode).toBe('full');
    service.setAssistantAccessMode('standard');
    expect(service.assistantSettings().accessMode).toBe('standard');
  });

  it('rejects duplicate provider ids', () => {
    const service = new SettingsService();
    expect(() =>
      service.updateAssistantSettings({
        providers: [
          {
            id: 'same',
            kind: 'manual',
            protocol: 'openai-chat',
            name: 'One',
            baseUrl: 'https://one.example.com/v1',
            models: [{ id: 'model', enabled: true, efforts: [] }]
          },
          {
            id: 'same',
            kind: 'manual',
            protocol: 'openai-chat',
            name: 'Two',
            baseUrl: 'https://two.example.com/v1',
            models: [{ id: 'model', enabled: true, efforts: [] }]
          }
        ],
        defaultModel: null
      })
    ).toThrow('提供商 ID 重复');
  });
});