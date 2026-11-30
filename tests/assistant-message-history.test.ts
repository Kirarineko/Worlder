import { describe, expect, it } from 'vitest';
import {
  collectMessageHistory,
  type MessageHistoryQuery
} from '../src/main/assistant/message-history';

interface TestMessage {
  id: string;
}

describe('assistant message history pagination', () => {
  it('never combines cursor with order', async () => {
    const calls: MessageHistoryQuery[] = [];
    const pages = [
      { data: [{ id: '1' }, { id: '2' }], cursor: { next: 'cursor-2' } },
      { data: [{ id: '3' }], cursor: { next: null } }
    ];
    const result = await collectMessageHistory(async (input) => {
      calls.push(input);
      return pages[calls.length - 1]!;
    });
    expect(calls).toEqual([
      { limit: 200, order: 'asc' },
      { limit: 200, cursor: 'cursor-2' }
    ]);
    expect(result.map((message) => message.id)).toEqual(['1', '2', '3']);
  });

  it('deduplicates pages and stops when there is no new data', async () => {
    const calls: MessageHistoryQuery[] = [];
    const pages = [
      { data: [{ id: '1' }, { id: '2' }], cursor: { next: 'next' } },
      { data: [{ id: '2' }], cursor: { next: 'next' } }
    ];
    const result = await collectMessageHistory(async (input) => {
      calls.push(input);
      return pages[calls.length - 1] ?? { data: [], cursor: {} };
    });
    expect(calls).toHaveLength(2);
    expect(result).toEqual([{ id: '1' }, { id: '2' }] satisfies TestMessage[]);
  });
});