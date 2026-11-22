export interface BezierDraftNode {
  point: [number, number];
  handleIn: [number, number] | null;
  handleOut: [number, number] | null;
}

function autoHandles(nodes: BezierDraftNode[]): Array<{
  handleIn: [number, number];
  handleOut: [number, number];
}> {
  return nodes.map((node, index) => {
    const previous = nodes[index - 1]?.point;
    const next = nodes[index + 1]?.point;
    if (!previous && !next) {
      return { handleIn: [...node.point], handleOut: [...node.point] };
    }
    const before = previous ?? node.point;
    const after = next ?? node.point;
    const divisor = previous && next ? 6 : 3;
    const dx = (after[0] - before[0]) / divisor;
    const dy = (after[1] - before[1]) / divisor;
    return {
      handleIn: [node.point[0] - dx, node.point[1] - dy],
      handleOut: [node.point[0] + dx, node.point[1] + dy]
    };
  });
}

export function sampleBezier(
  nodes: BezierDraftNode[],
  steps = 20
): Array<[number, number]> {
  if (nodes.length === 0) {
    return [];
  }
  if (nodes.length === 1) {
    return [[...nodes[0]!.point]];
  }
  const auto = autoHandles(nodes);
  const points: Array<[number, number]> = [];
  for (let index = 0; index < nodes.length - 1; index += 1) {
    const current = nodes[index]!;
    const next = nodes[index + 1]!;
    const start = current.point;
    const end = next.point;
    const controlA = current.handleOut ?? auto[index]!.handleOut;
    const controlB = next.handleIn ?? auto[index + 1]!.handleIn;
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      const mt = 1 - t;
      const x =
        mt * mt * mt * start[0] +
        3 * mt * mt * t * controlA[0] +
        3 * mt * t * t * controlB[0] +
        t * t * t * end[0];
      const y =
        mt * mt * mt * start[1] +
        3 * mt * mt * t * controlA[1] +
        3 * mt * t * t * controlB[1] +
        t * t * t * end[1];
      if (step === 0 && index > 0) {
        continue;
      }
      points.push([x, y]);
    }
  }
  return points;
}