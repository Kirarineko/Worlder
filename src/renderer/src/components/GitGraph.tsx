import type { GraphRow } from '@shared/graph';

export const GRAPH_COLORS = [
  '#0a84ff',
  '#30d158',
  '#ff9f0a',
  '#ff453a',
  '#bf5af2',
  '#64d2ff',
  '#ffd60a',
  '#ff6b9d'
];

export function laneColor(lane: number): string {
  return GRAPH_COLORS[lane % GRAPH_COLORS.length] ?? GRAPH_COLORS[0] ?? '#0a84ff';
}

export function graphWidthForRows(
  rows: GraphRow[],
  laneWidth: number,
  nodeOffset: number
): number {
  const maxLanes = Math.max(1, ...rows.map((row) => row.laneCount));
  return Math.max(nodeOffset * 2 + 8, nodeOffset * 2 + (maxLanes - 1) * laneWidth + 8);
}

interface Props {
  row: GraphRow;
  width: number;
  rowHeight?: number;
  laneWidth?: number;
  nodeOffset?: number;
  compact?: boolean;
}

export function CommitGraph({
  row,
  width,
  rowHeight = 36,
  laneWidth = 16,
  nodeOffset = 12,
  compact = false
}: Props) {
  const centerY = rowHeight / 2;
  const xFor = (lane: number) => nodeOffset + lane * laneWidth;
  const hasHead = row.commit.refs.some((ref) => ref.kind === 'head');
  const passThrough: Array<{ key: string; x1: number; x2: number; color: string }> = [];

  row.inputLanes.forEach((hash, index) => {
    if (!hash || hash === row.commit.hash) {
      return;
    }
    const target = row.outputLanes.indexOf(hash);
    if (target === -1) {
      return;
    }
    passThrough.push({
      key: `${hash}-${index}`,
      x1: xFor(index),
      x2: xFor(target),
      color: laneColor(target)
    });
  });

  return (
    <svg className="commit-graph-svg" width={width} height={rowHeight} aria-hidden="true">
      {passThrough.map((line) => (
        <line
          key={line.key}
          x1={line.x1}
          y1={0}
          x2={line.x2}
          y2={rowHeight}
          stroke={line.color}
          strokeWidth={compact ? 1.3 : 1.5}
          strokeLinecap="round"
          opacity={0.85}
        />
      ))}
      {row.parents.map((parent) => {
        const targetX = xFor(parent.lane);
        const startX = xFor(row.lane);
        const color = laneColor(parent.lane);
        if (targetX === startX) {
          return (
            <line
              key={parent.hash}
              x1={startX}
              y1={centerY}
              x2={targetX}
              y2={rowHeight}
              stroke={color}
              strokeWidth={compact ? 1.4 : 1.7}
              strokeLinecap="round"
            />
          );
        }
        return (
          <path
            key={parent.hash}
            d={`M ${startX} ${centerY} C ${startX} ${centerY + rowHeight * 0.22}, ${targetX} ${
              rowHeight - rowHeight * 0.22
            }, ${targetX} ${rowHeight}`}
            fill="none"
            stroke={color}
            strokeWidth={compact ? 1.4 : 1.7}
            strokeLinecap="round"
          />
        );
      })}
      <line
        x1={xFor(row.lane)}
        y1={0}
        x2={xFor(row.lane)}
        y2={centerY}
        stroke={laneColor(row.lane)}
        strokeWidth={compact ? 1.3 : 1.5}
      />
      <circle
        cx={xFor(row.lane)}
        cy={centerY}
        r={compact ? 3.2 : hasHead ? 5.5 : 4}
        fill={laneColor(row.lane)}
        stroke="#2c2c2e"
        strokeWidth={compact ? 1.6 : 2}
      />
      {hasHead && !compact && (
        <circle
          cx={xFor(row.lane)}
          cy={centerY}
          r={8.5}
          fill="none"
          stroke={laneColor(row.lane)}
          strokeWidth={1}
          opacity={0.55}
        />
      )}
    </svg>
  );
}