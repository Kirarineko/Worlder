import { describe, expect, it } from 'vitest';
import { buildCommitGraph } from '../src/shared/graph';
import type { GitCommit } from '../src/shared/types';

function commit(hash: string, parents: string[]): GitCommit {
  return {
    hash,
    parents,
    author: 'Tester',
    email: 'tester@example.com',
    date: '2026-11-15T10:00:00+08:00',
    subject: hash,
    refs: []
  };
}

describe('buildCommitGraph', () => {
  it('keeps a linear history in one lane', () => {
    const rows = buildCommitGraph([
      commit('c', ['b']),
      commit('b', ['a']),
      commit('a', [])
    ]);
    expect(rows.map((row) => row.lane)).toEqual([0, 0, 0]);
    expect(rows[0]?.parents).toEqual([{ hash: 'b', lane: 0 }]);
    expect(rows[1]?.parents).toEqual([{ hash: 'a', lane: 0 }]);
    expect(rows[2]?.parents).toEqual([]);
  });

  it('creates a second lane for a merge parent and closes it later', () => {
    const rows = buildCommitGraph([
      commit('m', ['a', 'b']),
      commit('a', ['base']),
      commit('b', ['base']),
      commit('base', [])
    ]);
    expect(rows[0]?.lane).toBe(0);
    expect(rows[0]?.parents).toEqual([
      { hash: 'a', lane: 0 },
      { hash: 'b', lane: 1 }
    ]);
    expect(rows[1]?.lane).toBe(0);
    expect(rows[2]?.lane).toBe(1);
    expect(rows[2]?.parents).toEqual([{ hash: 'base', lane: 0 }]);
    expect(rows[3]?.lane).toBe(0);
  });

  it('reuses a lane after a disconnected tip ends', () => {
    const rows = buildCommitGraph([
      commit('x', []),
      commit('y', [])
    ]);
    expect(rows[0]?.lane).toBe(0);
    expect(rows[0]?.outputLanes).toEqual([]);
    expect(rows[1]?.lane).toBe(0);
  });
});