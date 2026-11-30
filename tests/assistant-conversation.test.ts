import { describe, expect, it } from 'vitest';
import {
  appendAssistantDelta,
  appendAssistantUserMessage,
  applyAssistantTool,
  assistantAttachmentLocalPath,
  assistantFileNameParts,
  assistantToolInputText,
  assistantToolSummary,
  isAssistantImageAttachment,
  sameAssistantModel
} from '../src/shared/assistant';
import type { AssistantEvent, AssistantMessage } from '../src/shared/assistant';

function assistantMessage(id: string): AssistantMessage {
  return {
    id,
    role: 'assistant',
    text: '',
    reasoning: '',
    tools: [],
    createdAt: 1,
    completedAt: null,
    model: null,
    finish: null,
    error: null
  };
}

describe('assistant conversation helpers', () => {
  it('creates an assistant message from the first text delta', () => {
    const event: Extract<AssistantEvent, { type: 'delta' }> = {
      type: 'delta',
      sessionID: 's1',
      messageID: 'm1',
      kind: 'text',
      delta: 'Hello',
      createdAt: 12
    };
    const messages = appendAssistantDelta([], event);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({
      id: 'm1',
      role: 'assistant',
      text: 'Hello',
      createdAt: 12
    });
    expect(appendAssistantDelta(messages, { ...event, delta: ' world' })[0]?.text).toBe(
      'Hello world'
    );
  });

  it('keeps tool details across partial tool events', () => {
    const base = assistantMessage('m1');
    const started: Extract<AssistantEvent, { type: 'tool' }> = {
      type: 'tool',
      sessionID: 's1',
      messageID: 'm1',
      tool: {
        id: 't1',
        name: 'read',
        status: 'running',
        input: { filePath: 'a.md' },
        inputText: '',
        output: '',
        error: '',
        startedAt: 5,
        completedAt: null
      }
    };
    const running = applyAssistantTool([base], started);
    const completed = applyAssistantTool(running, {
      ...started,
      tool: {
        ...started.tool,
        name: '',
        input: null,
        status: 'completed',
        output: 'file body',
        completedAt: 9
      }
    });
    expect(completed[0]?.tools[0]).toMatchObject({
      id: 't1',
      name: 'read',
      status: 'completed',
      input: { filePath: 'a.md' },
      output: 'file body',
      startedAt: 5,
      completedAt: 9
    });
    expect(assistantToolSummary(completed[0]!.tools[0]!)).toBe('a.md');
    expect(assistantToolInputText(completed[0]!.tools[0]!)).toContain('a.md');
  });

  it('deduplicates user messages by id', () => {
    const message: AssistantMessage = {
      ...assistantMessage('u1'),
      role: 'user',
      text: 'hello'
    };
    expect(appendAssistantUserMessage([], message)).toEqual([message]);
    expect(appendAssistantUserMessage([message], message)).toHaveLength(1);
  });

  it('compares model refs including provider', () => {
    expect(
      sameAssistantModel(
        { providerID: 'a', modelID: 'm' },
        { providerID: 'a', modelID: 'm' }
      )
    ).toBe(true);
    expect(
      sameAssistantModel(
        { providerID: 'a', modelID: 'm' },
        { providerID: 'b', modelID: 'm' }
      )
    ).toBe(false);
  });

  it('recognizes image attachments and resolves local paths', () => {
    expect(
      isAssistantImageAttachment({
        uri: 'file:///C:/Pictures/cat.png',
        name: 'cat.png',
        mime: 'image/png'
      })
    ).toBe(true);
    expect(
      isAssistantImageAttachment({
        uri: 'file:///C:/Docs/notes.txt',
        name: 'notes.txt'
      })
    ).toBe(false);
    expect(
      assistantAttachmentLocalPath({
        uri: 'file:///C:/Pictures/My%20Cat.png',
        name: 'My Cat.png'
      })
    ).toBe('C:\\Pictures\\My Cat.png');
    expect(
      assistantAttachmentLocalPath({
        uri: 'https://example.com/a.png',
        name: 'a.png'
      })
    ).toBeNull();
  });

  it('keeps the extension when splitting file names', () => {
    expect(assistantFileNameParts('超级无敌巨长文件名称.exe')).toEqual({
      base: '超级无敌巨长文件名称',
      extension: '.exe'
    });
    expect(assistantFileNameParts('archive.tar.gz')).toEqual({
      base: 'archive.tar',
      extension: '.gz'
    });
    expect(assistantFileNameParts('.gitignore')).toEqual({
      base: '.gitignore',
      extension: ''
    });
    expect(assistantFileNameParts('README')).toEqual({
      base: 'README',
      extension: ''
    });
  });
});