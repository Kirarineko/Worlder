import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createWorlderPromptPlugin,
  withWorlderAgentConfig
} from '../src/main/assistant/prompt-plugin';

const dirs: string[] = [];
const servers: ReturnType<typeof createServer>[] = [];
const envKeys = [
  'OPENCODE_DISABLE_FREE_MODELS',
  'OPENCODE_CONFIG_DIR',
  'XDG_CONFIG_HOME',
  'XDG_DATA_HOME',
  'XDG_CACHE_HOME',
  'XDG_STATE_HOME'
];
const envBackup = new Map<string, string | undefined>();
const nodeMajor = Number(process.versions.node.split('.')[0]);
// The SDK uses resource-management syntax that Node 22 cannot parse.
const runtimeDescribe = nodeMajor >= 24 ? describe : describe.skip;

afterEach(async () => {
  for (const key of envKeys) {
    const value = envBackup.get(key);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  envBackup.clear();
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        })
    )
  );
  await Promise.all(
    dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))
  );
});

runtimeDescribe('Worlder prompt runtime', () => {
  it(
    'sends the selected provider prompt to the model',
    async () => {
      const dir = await mkdtemp(join(tmpdir(), 'worlder-prompt-runtime-'));
      dirs.push(dir);
      const worldDir = join(dir, 'world');
      await mkdir(worldDir, { recursive: true });
      await writeFile(
        join(worldDir, 'AGENTS.md'),
        '# World rules\n\nMARKER_WORLD_INSTRUCTIONS\n',
        'utf8'
      );
      for (const key of envKeys) {
        envBackup.set(key, process.env[key]);
      }
      process.env.OPENCODE_DISABLE_FREE_MODELS = '1';
      process.env.OPENCODE_CONFIG_DIR = join(dir, 'opencode');
      process.env.XDG_CONFIG_HOME = join(dir, 'xdg-config');
      process.env.XDG_DATA_HOME = join(dir, 'xdg-data');
      process.env.XDG_CACHE_HOME = join(dir, 'xdg-cache');
      process.env.XDG_STATE_HOME = join(dir, 'xdg-state');
      await Promise.all(
        [
          process.env.OPENCODE_CONFIG_DIR,
          process.env.XDG_CONFIG_HOME,
          process.env.XDG_DATA_HOME,
          process.env.XDG_CACHE_HOME,
          process.env.XDG_STATE_HOME
        ].map((path) => mkdir(path as string, { recursive: true }))
      );

      let resolveRequest: (body: Record<string, unknown>) => void = () => undefined;
      const requestSeen = new Promise<Record<string, unknown>>((resolve) => {
        resolveRequest = resolve;
      });
      const seen: Array<Record<string, unknown>> = [];

      const server = createServer((request, response) => {
        const chunks: Buffer[] = [];
        request.on('data', (chunk) => chunks.push(chunk as Buffer));
        request.on('end', () => {
          let body: Record<string, unknown> = {};
          try {
            body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<
              string,
              unknown
            >;
          } catch {
            body = {};
          }
          seen.push(body);
          if (request.url?.includes('/chat/completions')) {
            const messages = Array.isArray(body.messages)
              ? (body.messages as Array<Record<string, unknown>>)
              : [];
            const system = messages
              .filter((message) => message.role === 'system')
              .map((message) =>
                typeof message.content === 'string' ? message.content : ''
              )
              .join('\n');
            if (system.includes('You are the built-in AI assistant of Worlder')) {
              resolveRequest(body);
            }
            if (body.stream === true) {
              response.writeHead(200, { 'content-type': 'text/event-stream' });
              response.end(
                `data: ${JSON.stringify({
                  id: 'chatcmpl-test',
                  object: 'chat.completion.chunk',
                  created: 0,
                  model: 'gpt-5',
                  choices: [
                    {
                      index: 0,
                      delta: { role: 'assistant', content: 'ok' },
                      finish_reason: 'stop'
                    }
                  ]
                })}\n\ndata: [DONE]\n\n`
              );
              return;
            }
            response.writeHead(200, { 'content-type': 'application/json' });
            response.end(
              JSON.stringify({
                id: 'chatcmpl-test',
                object: 'chat.completion',
                created: 0,
                model: 'gpt-5',
                choices: [
                  {
                    index: 0,
                    message: { role: 'assistant', content: 'ok' },
                    finish_reason: 'stop'
                  }
                ],
                usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }
              })
            );
            return;
          }
          response.writeHead(200, { 'content-type': 'application/json' });
          response.end(JSON.stringify({ data: [] }));
        });
      });
      servers.push(server);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      const port = (server.address() as AddressInfo).port;

      const { OpenCode } = await import('@opencode/sdk');
      const opencode = await OpenCode.create({
        database: { path: join(dir, 'sessions.db') },
        plugins: [createWorlderPromptPlugin()],
        config: {
          project: false,
          content: JSON.stringify({
            update: 'disable',
            share: 'disabled',
            snapshots: false,
            permissions: [],
            instructions: [join(worldDir, 'AGENTS.md')],
            policies: [
              { action: 'mcp.use', resource: '*', effect: 'deny' },
              { action: 'integration.connect', resource: '*', effect: 'deny' }
            ],
            agents: withWorlderAgentConfig({}),
            providers: {
              test: {
                name: 'Test',
                package: 'aisdk:@ai-sdk/openai-compatible',
                settings: {
                  apiKey: 'test',
                  baseURL: `http://127.0.0.1:${port}/v1`
                },
                models: {
                  'gpt-5': { name: 'GPT-5' }
                }
              }
            }
          })
        },
        instructions: { claude: false },
        log: { level: 'error', emit: () => undefined }
      });

      try {
        const session = await opencode.sessions.create({
          location: { directory: worldDir },
          model: { providerID: 'test', id: 'gpt-5' },
          permissions: []
        });
        await opencode.sessions.update({
          sessionID: session.id,
          title: 'hello'
        });
        await opencode.sessions.prompt({
          sessionID: session.id,
          text: 'hello'
        });
        const body = await Promise.race([
          requestSeen,
          new Promise<Record<string, unknown>>((_resolve, reject) => {
            setTimeout(
              () => reject(new Error(`model request timeout after ${seen.length} request(s)`)),
              20_000
            );
          })
        ]);
        const messages = Array.isArray(body.messages)
          ? (body.messages as Array<Record<string, unknown>>)
          : [];
        const system = messages
          .filter((message) => message.role === 'system')
          .map((message) =>
            typeof message.content === 'string' ? message.content : ''
          )
          .join('\n');
        expect(system).toContain('You are the built-in AI assistant of Worlder');
        expect(system).toContain('Prefer dedicated tools');
        expect(system).toContain('MARKER_WORLD_INSTRUCTIONS');
        expect(system).not.toContain('You name conversations');
        expect(system).not.toContain('${OPENCODE_TOOL_GUIDANCE}');
        const chatBodies = seen.filter((item) => Array.isArray(item.messages));
        expect(chatBodies).toHaveLength(1);
      } finally {
        await opencode.close();
      }
    },
    60_000
  );
});