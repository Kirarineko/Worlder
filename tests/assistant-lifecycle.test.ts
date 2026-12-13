import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AssistantService } from '../src/main/assistant/service';
import type { SettingsService } from '../src/main/settings';
import type { Workspace } from '../src/main/workspace';

const mocks = vi.hoisted(() => ({ fork: vi.fn() }));

vi.mock('electron', () => ({
  app: { getPath: () => 'mock-user-data' },
  utilityProcess: { fork: mocks.fork }
}));
vi.mock('node:fs/promises', () => ({ mkdir: async () => undefined }));
vi.mock('../src/main/assistant/config', () => ({ buildOpenCodeRuntime: () => ({}) }));

class MockHost extends EventEmitter {
  running = true;
  holdInit = false;
  postMessage({ id, type }: { id: string; type: string }): void {
    queueMicrotask(() => {
      if (type === 'shutdown') {
        this.kill();
        this.emit('message', {
          kind: 'event',
          event: { type: 'status', status: { state: 'ready', worldRoot: 'world' } }
        });
      } else if (type !== 'init' || !this.holdInit) {
        this.emit('message', { kind: 'response', id, ok: true, result: [] });
      }
    });
  }

  kill(): void {
    this.running = false;
    this.emit('exit', 0);
  }
}

function createService(): AssistantService {
  return new AssistantService(
    { world: { isOpen: true, root: 'world' } } as Workspace,
    { assistantRuntimeSettings: () => ({}) } as unknown as SettingsService,
    'assistant.js'
  );
}

describe('assistant host lifecycle', () => {
  beforeEach(() => mocks.fork.mockReset());

  it('shares a host among concurrent calls and stops it', async () => {
    const child = new MockHost();
    mocks.fork.mockReturnValue(child);
    const service = createService();

    await Promise.all([service.listSessions(), service.listAgents(), service.listSkills()]);
    expect(mocks.fork).toHaveBeenCalledTimes(1);

    const states: string[] = [];
    service.on('event', (event) => {
      if (event.type === 'status') states.push(event.status.state);
    });
    await service.stop();
    expect(child.running).toBe(false);
    expect(states).toEqual(['idle']);
  });

  it('cancels a scheduled start before it spawns a process', async () => {
    const service = createService();
    const starting = expect(service.listSessions()).rejects.toThrow('助手启动已取消');
    await service.stop();
    await starting;
    expect(mocks.fork).not.toHaveBeenCalled();
  });

  it('stops an initializing host without disrupting the next start', async () => {
    const oldHost = new MockHost();
    const nextHost = new MockHost();
    oldHost.holdInit = true;
    mocks.fork.mockReturnValueOnce(oldHost).mockReturnValueOnce(nextHost);
    const service = createService();
    const starting = expect(service.listSessions()).rejects.toThrow('助手运行时已停止');
    await vi.waitFor(() => expect(mocks.fork).toHaveBeenCalledTimes(1));

    const stopping = service.stop();
    await Promise.all([starting, stopping, service.listAgents(), service.listSkills()]);
    expect(mocks.fork).toHaveBeenCalledTimes(2);
    expect(oldHost.running).toBe(false);
    expect(nextHost.running).toBe(true);
    await service.stop();
  });
});
