import type { GitCommit } from './types';

export interface GraphParent {
  hash: string;
  lane: number;
}

export interface GraphRow {
  commit: GitCommit;
  lane: number;
  inputLanes: Array<string | null>;
  outputLanes: Array<string | null>;
  parents: GraphParent[];
  laneCount: number;
}

function firstFreeLane(lanes: Array<string | null>, start: number): number {
  for (let index = Math.max(0, start); index < lanes.length; index += 1) {
    if (lanes[index] === null) {
      return index;
    }
  }
  lanes.push(null);
  return lanes.length - 1;
}

export function buildCommitGraph(commits: GitCommit[]): GraphRow[] {
  const visible = new Set(commits.map((commit) => commit.hash));
  const lanes: Array<string | null> = [];
  const rows: GraphRow[] = [];

  for (const commit of commits) {
    let lane = lanes.indexOf(commit.hash);
    if (lane === -1) {
      lane = firstFreeLane(lanes, 0);
      lanes[lane] = commit.hash;
    }

    const inputLanes = [...lanes];
    const outputLanes = [...lanes];
    outputLanes[lane] = null;

    const parents: GraphParent[] = [];
    const visibleParents = commit.parents.filter((parent) => visible.has(parent));
    let insertAfter = lane;

    visibleParents.forEach((parent, index) => {
      let target = outputLanes.indexOf(parent);
      if (target === -1) {
        if (index === 0) {
          target = lane;
          outputLanes[lane] = parent;
        } else {
          target = firstFreeLane(outputLanes, insertAfter + 1);
          outputLanes[target] = parent;
        }
      }
      parents.push({ hash: parent, lane: target });
      insertAfter = target;
    });

    while (outputLanes.length > 0 && outputLanes[outputLanes.length - 1] === null) {
      outputLanes.pop();
    }

    const laneCount = Math.max(1, inputLanes.length, outputLanes.length);
    rows.push({
      commit,
      lane,
      inputLanes,
      outputLanes,
      parents,
      laneCount
    });

    lanes.length = 0;
    lanes.push(...outputLanes);
  }

  return rows;
}