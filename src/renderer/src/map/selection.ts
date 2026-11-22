import type Geometry from 'ol/geom/Geometry';
import Point from 'ol/geom/Point';
import MultiPoint from 'ol/geom/MultiPoint';
import LineString from 'ol/geom/LineString';
import MultiLineString from 'ol/geom/MultiLineString';
import Polygon from 'ol/geom/Polygon';
import MultiPolygon from 'ol/geom/MultiPolygon';

type Position = [number, number];

function pointInPolygon(point: Position, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (point[1] > Math.min(a[1], b[1]) && point[1] <= Math.max(a[1], b[1])) {
      const denominator = b[1] - a[1] || Number.EPSILON;
      const x = ((point[1] - a[1]) * (b[0] - a[0])) / denominator + a[0];
      if (point[0] <= x) {
        inside = !inside;
      }
    }
  }
  return inside;
}

function orientation(a: Position, b: Position, c: Position): number {
  const value = (b[1] - a[1]) * (c[0] - b[0]) - (b[0] - a[0]) * (c[1] - b[1]);
  if (Math.abs(value) < 1e-9) {
    return 0;
  }
  return value > 0 ? 1 : 2;
}

function onSegment(a: Position, b: Position, c: Position): boolean {
  return (
    b[0] <= Math.max(a[0], c[0]) &&
    b[0] >= Math.min(a[0], c[0]) &&
    b[1] <= Math.max(a[1], c[1]) &&
    b[1] >= Math.min(a[1], c[1])
  );
}

function segmentsIntersect(a: Position, b: Position, c: Position, d: Position): boolean {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if (o1 !== o2 && o3 !== o4) {
    return true;
  }
  if (o1 === 0 && onSegment(a, c, b)) {
    return true;
  }
  if (o2 === 0 && onSegment(a, d, b)) {
    return true;
  }
  if (o3 === 0 && onSegment(c, a, d)) {
    return true;
  }
  if (o4 === 0 && onSegment(c, b, d)) {
    return true;
  }
  return false;
}

function lineIntersectsPolygon(line: Position[], ring: Position[]): boolean {
  if (line.some((point) => pointInPolygon(point, ring))) {
    return true;
  }
  for (let index = 0; index < line.length - 1; index += 1) {
    const a = line[index]!;
    const b = line[index + 1]!;
    for (let i = 0; i < ring.length; i += 1) {
      const c = ring[i]!;
      const d = ring[(i + 1) % ring.length]!;
      if (segmentsIntersect(a, b, c, d)) {
        return true;
      }
    }
  }
  return false;
}

function ringIntersectsPolygon(ring: Position[], selection: Position[]): boolean {
  return lineIntersectsPolygon([...ring, ring[0] ?? [0, 0]], selection);
}

export function geometryIntersectsSelection(
  geometry: Geometry,
  selection: Position[]
): boolean {
  if (selection.length < 3) {
    return false;
  }
  if (geometry instanceof Point) {
    return pointInPolygon(geometry.getCoordinates() as Position, selection);
  }
  if (geometry instanceof MultiPoint) {
    return (geometry.getCoordinates() as Position[]).some((point) =>
      pointInPolygon(point, selection)
    );
  }
  if (geometry instanceof LineString) {
    return lineIntersectsPolygon(geometry.getCoordinates() as Position[], selection);
  }
  if (geometry instanceof MultiLineString) {
    return (geometry.getCoordinates() as Position[][]).some((line) =>
      lineIntersectsPolygon(line, selection)
    );
  }
  if (geometry instanceof Polygon) {
    return (geometry.getCoordinates() as Position[][]).some((ring) =>
      ringIntersectsPolygon(ring, selection)
    );
  }
  if (geometry instanceof MultiPolygon) {
    return (geometry.getCoordinates() as Position[][][]).some((polygon) =>
      polygon.some((ring) => ringIntersectsPolygon(ring, selection))
    );
  }
  return false;
}

export function selectionPolygon(points: Position[]): Position[] {
  if (points.length < 3) {
    return points;
  }
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (first[0] === last[0] && first[1] === last[1]) {
    return points.slice(0, -1);
  }
  return points;
}