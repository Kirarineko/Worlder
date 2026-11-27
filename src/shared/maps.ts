import type {
  MapCoordinate,
  MapFeature,
  MapGeometry,
  MapGeometryType,
  MapLayerConfig,
  MapLayerType,
  MapLineLodMode
} from './types';

export interface MapKindDefinition {
  kind: string;
  label: string;
  layer: string;
  geometry: 'point' | 'line' | 'polygon';
  classes: readonly string[];
  classLabels?: Record<string, string>;
  defaultClass: string;
  color: string;
}

export interface MapLayerDefinition {
  id: string;
  label: string;
  type: MapLayerType;
  file: string;
}

export interface MapLineStyleDefinition {
  id: string;
  label: string;
  width: number;
  dash: number[] | null;
  kinds?: readonly string[];
}

export const MAP_NOTE_MAX_LENGTH = 20000;

export const MAP_LINE_STYLES: readonly MapLineStyleDefinition[] = [
  { id: 'solid-thick', label: '粗实线', width: 3.4, dash: null },
  { id: 'solid-thin', label: '细实线', width: 1.3, dash: null },
  { id: 'dashed', label: '虚线', width: 2, dash: [9, 6] },
  { id: 'dash-dot', label: '点划线', width: 2, dash: [10, 5, 2, 5] },
  { id: 'dash-dot-dot', label: '双点划线', width: 2, dash: [10, 4, 2, 4, 2, 4] },
  { id: 'dotted', label: '点线', width: 2, dash: [2, 4] },
  { id: 'rail-two-tone', label: '双色交错', width: 2.4, dash: null, kinds: ['rail'] }
];

const LINE_STYLE_BY_ID = new Map(
  MAP_LINE_STYLES.map((definition) => [definition.id, definition])
);

export function mapLineStyleDefinition(id: unknown): MapLineStyleDefinition | null {
  return typeof id === 'string' ? LINE_STYLE_BY_ID.get(id) ?? null : null;
}

export function mapLineStylesForKind(kind: string): readonly MapLineStyleDefinition[] {
  const styles = MAP_LINE_STYLES.filter(
    (definition) => !definition.kinds || definition.kinds.includes(kind)
  );
  return [...styles].sort((left, right) => {
    const leftSpecific = left.kinds?.includes(kind) ? 0 : 1;
    const rightSpecific = right.kinds?.includes(kind) ? 0 : 1;
    return leftSpecific - rightSpecific;
  });
}

export const MAP_LAYER_DEFINITIONS: readonly MapLayerDefinition[] = [
  { id: 'cities', label: '城市', type: 'features', file: 'layers/cities.geojson' },
  { id: 'landmarks', label: '地标', type: 'features', file: 'layers/landmarks.geojson' },
  { id: 'roads', label: '道路', type: 'features', file: 'layers/roads.geojson' },
  { id: 'railways', label: '铁路', type: 'features', file: 'layers/railways.geojson' },
  { id: 'routes', label: '航线', type: 'features', file: 'layers/routes.geojson' },
  { id: 'lines', label: '线条', type: 'features', file: 'layers/lines.geojson' },
  { id: 'regions', label: '区域', type: 'features', file: 'layers/regions.geojson' },
  { id: 'coastlines', label: '海岸线', type: 'strokes', file: 'strokes/coastlines.geojson' },
  { id: 'rivers', label: '河流', type: 'strokes', file: 'strokes/rivers.geojson' },
  { id: 'borders', label: '国界', type: 'strokes', file: 'strokes/borders.geojson' }
];

export const MAP_KINDS: readonly MapKindDefinition[] = [
  {
    kind: 'city',
    label: '城市',
    layer: 'cities',
    geometry: 'point',
    classes: ['capital', 'city', 'town', 'village'],
    classLabels: { capital: '首都', city: '城市', town: '城镇', village: '村庄' },
    defaultClass: 'city',
    color: '#ffd60a'
  },
  {
    kind: 'landmark',
    label: '地标',
    layer: 'landmarks',
    geometry: 'point',
    classes: ['natural', 'building', 'ruin', 'other'],
    classLabels: { natural: '自然', building: '建筑', ruin: '遗迹', other: '其他' },
    defaultClass: 'other',
    color: '#64d2ff'
  },
  {
    kind: 'road',
    label: '道路',
    layer: 'roads',
    geometry: 'line',
    classes: ['highway', 'main', 'local'],
    classLabels: { highway: '高速', main: '主干', local: '小路' },
    defaultClass: 'main',
    color: '#d8b36a'
  },
  {
    kind: 'rail',
    label: '铁路',
    layer: 'railways',
    geometry: 'line',
    classes: ['main', 'branch'],
    classLabels: { main: '干线', branch: '支线' },
    defaultClass: 'main',
    color: '#bf5af2'
  },
  {
    kind: 'air',
    label: '航线',
    layer: 'routes',
    geometry: 'line',
    classes: ['default'],
    defaultClass: 'default',
    color: '#0a84ff'
  },
  {
    kind: 'basic-line',
    label: '基础线条',
    layer: 'lines',
    geometry: 'line',
    classes: [],
    defaultClass: 'default',
    color: '#c7c7cc'
  },
  {
    kind: 'region',
    label: '区域',
    layer: 'regions',
    geometry: 'polygon',
    classes: ['default'],
    defaultClass: 'default',
    color: '#30d158'
  },
  {
    kind: 'coastline',
    label: '海岸线',
    layer: 'coastlines',
    geometry: 'line',
    classes: ['default'],
    defaultClass: 'default',
    color: '#64d2ff'
  },
  {
    kind: 'river',
    label: '河流',
    layer: 'rivers',
    geometry: 'line',
    classes: ['default'],
    defaultClass: 'default',
    color: '#3a9bff'
  },
  {
    kind: 'border',
    label: '国界',
    layer: 'borders',
    geometry: 'line',
    classes: ['default'],
    defaultClass: 'default',
    color: '#ff9f0a'
  }
];

const LEGACY_CONTOUR_KIND: MapKindDefinition = {
  kind: 'contour',
  label: '等高线',
  layer: 'contours',
  geometry: 'line',
  classes: ['default'],
  defaultClass: 'default',
  color: '#c89b6d'
};

const KIND_BY_ID = new Map([
  ...MAP_KINDS.map((definition) => [definition.kind, definition] as const),
  ['contour', LEGACY_CONTOUR_KIND] as const
]);
const LAYER_BY_ID = new Map(
  MAP_LAYER_DEFINITIONS.map((definition) => [definition.id, definition])
);

const CLASS_MIN_ZOOM: Record<string, Record<string, number>> = {
  city: { capital: 0, city: 1, town: 3, village: 5 },
  landmark: { natural: 1, building: 1, ruin: 3, other: 2 },
  road: { highway: 0, main: 2, local: 4 },
  rail: { main: 1, branch: 3 }
};

const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });

export const MAP_GEOMETRY_TYPES = new Set<MapGeometryType>([
  'Point',
  'MultiPoint',
  'LineString',
  'MultiLineString',
  'Polygon',
  'MultiPolygon'
]);

export function defaultMapLayers(): MapLayerConfig[] {
  return MAP_LAYER_DEFINITIONS.map((definition) => ({
    id: definition.id,
    type: definition.type,
    file: definition.file,
    visible: true
  }));
}

export function mapLayerDefinition(id: string): MapLayerDefinition | null {
  return LAYER_BY_ID.get(id) ?? null;
}

export function mapLayerLabel(id: string): string {
  if (id === 'contours') {
    return '等高线';
  }
  return LAYER_BY_ID.get(id)?.label ?? id;
}

export function mapKindDefinition(kind: string): MapKindDefinition {
  return KIND_BY_ID.get(kind) ?? KIND_BY_ID.get('landmark')!;
}

export function mapKindLabel(kind: string): string {
  return mapKindDefinition(kind).label;
}

export function mapClassLabel(kind: string, className: string): string {
  if (className === 'default') {
    return '默认';
  }
  const definition = mapKindDefinition(kind);
  return definition.classLabels?.[className] ?? className;
}

const ROAD_CLASS_COLORS: Record<string, string> = {
  highway: '#b8860b',
  main: '#e3b341',
  local: '#ffffff'
};

export function mapRoadClassColor(className: string): string {
  return ROAD_CLASS_COLORS[className] ?? mapKindDefinition('road').color;
}

export function mapKindsForGeometry(
  geometry: 'point' | 'line' | 'polygon'
): MapKindDefinition[] {
  if (geometry === 'polygon') {
    return MAP_KINDS.filter(
      (definition) =>
        definition.kind === 'region' ||
        definition.kind === 'border' ||
        definition.kind === 'coastline'
    );
  }
  return MAP_KINDS.filter((definition) => definition.geometry === geometry);
}

export function mapFeatureKind(feature: MapFeature): string {
  const kind = feature.properties?.kind;
  return typeof kind === 'string' && KIND_BY_ID.has(kind) ? kind : 'landmark';
}

export function mapFeatureName(feature: MapFeature): string {
  const name = feature.properties?.name;
  return typeof name === 'string' && name.trim().length > 0 ? name.trim() : '';
}

export function mapFeatureLabel(feature: MapFeature): string {
  return (
    mapFeatureName(feature) ||
    mapKindLabel(mapFeatureKind(feature)) ||
    feature.id ||
    '未命名要素'
  );
}

export function mapFeatureClass(feature: MapFeature): string {
  const value = feature.properties?.class;
  return typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : mapKindDefinition(mapFeatureKind(feature)).defaultClass;
}

export function mapFeatureClassMinZoom(feature: MapFeature): number {
  const kind = mapFeatureKind(feature);
  const value = CLASS_MIN_ZOOM[kind]?.[mapFeatureClass(feature)];
  return typeof value === 'number' ? value : 0;
}

export function mapFeatureLabelConfig(feature: MapFeature): {
  offset: [number, number];
  minZoom: number;
  priority: number;
  lod: MapLineLodMode;
} {
  const raw = feature.properties?.label;
  const label =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const rawOffset = Array.isArray(label.offset) ? label.offset : [];
  const offsetX = typeof rawOffset[0] === 'number' ? rawOffset[0] : 9;
  const offsetY = typeof rawOffset[1] === 'number' ? rawOffset[1] : -9;
  const minZoom =
    typeof label.minZoom === 'number' && Number.isFinite(label.minZoom)
      ? label.minZoom
      : mapFeatureClassMinZoom(feature);
  const priority =
    typeof label.priority === 'number' && Number.isFinite(label.priority)
      ? label.priority
      : 0;
  const lod: MapLineLodMode = label.lod === 'collapse' ? 'collapse' : 'hide';
  return { offset: [offsetX, offsetY], minZoom, priority, lod };
}

export function mapFeatureLineLodMode(
  feature: MapFeature,
  zoom: number
): 'full' | MapLineLodMode {
  const label = mapFeatureLabelConfig(feature);
  return zoom >= label.minZoom ? 'full' : label.lod;
}

export function mapFeaturePointLodMode(
  feature: MapFeature,
  zoom: number
): 'full' | 'dot' | 'hidden' {
  if (zoom >= mapFeatureLabelConfig(feature).minZoom) {
    return 'full';
  }
  return mapFeatureKind(feature) === 'city' ? 'dot' : 'hidden';
}

export function mapFeatureDocPath(feature: MapFeature): string | null {
  const raw = feature.properties?.doc;
  if (typeof raw !== 'string') {
    return null;
  }
  const value = raw.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  if (
    !value ||
    value.startsWith('/') ||
    /^[a-zA-Z]:/.test(value) ||
    value.split('/').some((part) => !part || part === '.' || part === '..')
  ) {
    return null;
  }
  return value;
}

export interface MapSubMapLink {
  mapId: string;
  label: string;
}

export function mapFeatureSubMaps(feature: MapFeature): MapSubMapLink[] {
  const raw = feature.properties?.subMaps;
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: MapSubMapLink[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const value = item as Record<string, unknown>;
    if (typeof value.mapId !== 'string' || !value.mapId.trim()) {
      continue;
    }
    result.push({
      mapId: value.mapId,
      label: typeof value.label === 'string' ? value.label : ''
    });
  }
  return result;
}

function flattenGeometryCoordinates(geometry: MapGeometry): MapCoordinate[] {
  const result: MapCoordinate[] = [];
  const visit = (value: unknown, depth: number): void => {
    if (
      Array.isArray(value) &&
      value.length >= 2 &&
      typeof value[0] === 'number' &&
      typeof value[1] === 'number' &&
      Number.isFinite(value[0]) &&
      Number.isFinite(value[1])
    ) {
      result.push([value[0], value[1]]);
      return;
    }
    if (depth > 5 || !Array.isArray(value)) {
      return;
    }
    for (const child of value) {
      visit(child, depth + 1);
    }
  };
  visit(geometry.coordinates, 0);
  return result;
}

export function mapFeaturePoint(feature: MapFeature): MapCoordinate | null {
  const points = flattenGeometryCoordinates(feature.geometry);
  if (points.length === 0) {
    return null;
  }
  if (feature.geometry.type === 'Point') {
    return points[0] ?? null;
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return [(minX + maxX) / 2, (minY + maxY) / 2];
}

export function mapFeatureMatchesQuery(feature: MapFeature, query: string): boolean {
  const value = query.trim().toLowerCase();
  if (!value) {
    return true;
  }
  const properties = feature.properties ?? {};
  const aliases = Array.isArray(properties.aliases)
    ? properties.aliases.filter((item): item is string => typeof item === 'string')
    : [];
  const haystack = [
    mapFeatureName(feature),
    mapKindLabel(mapFeatureKind(feature)),
    mapFeatureClass(feature),
    mapFeatureDocPath(feature) ?? '',
    feature.id ?? '',
    ...aliases
  ];
  return haystack.some((item) => item.toLowerCase().includes(value));
}

export function newMapFeatureId(): string {
  const cryptoObject = globalThis.crypto;
  if (cryptoObject && typeof cryptoObject.randomUUID === 'function') {
    return `map_${cryptoObject.randomUUID()}`;
  }
  return `map_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface NewMapFeatureOptions {
  name?: string;
  properties?: Record<string, unknown>;
  id?: string;
}

export function newMapFeature(
  kind: string,
  geometry: MapGeometry,
  options: NewMapFeatureOptions = {}
): MapFeature {
  const definition = mapKindDefinition(kind);
  return {
    type: 'Feature',
    id: options.id ?? newMapFeatureId(),
    geometry,
    properties: {
      kind: definition.kind,
      class: definition.defaultClass,
      name: options.name ?? `新${definition.label}`,
      ...options.properties
    }
  };
}

export function emptyFeatureCollection(features: MapFeature[] = []): {
  type: 'FeatureCollection';
  features: MapFeature[];
} {
  return { type: 'FeatureCollection', features };
}

export function sortMapFeatures(features: MapFeature[]): MapFeature[] {
  return [...features].sort((a, b) => {
    const idCompare = collator.compare(a.id ?? '', b.id ?? '');
    if (idCompare !== 0) {
      return idCompare;
    }
    return collator.compare(mapFeatureLabel(a), mapFeatureLabel(b));
  });
}

export function mapFeatureCounts(features: MapFeature[]): {
  total: number;
  points: number;
  lines: number;
} {
  let points = 0;
  let lines = 0;
  for (const feature of features) {
    switch (feature.geometry.type) {
      case 'Point':
      case 'MultiPoint':
        points += 1;
        break;
      case 'LineString':
      case 'MultiLineString':
      case 'Polygon':
      case 'MultiPolygon':
        lines += 1;
        break;
      default:
        break;
    }
  }
  return { total: features.length, points, lines };
}

export function defaultMapStyleDocument(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    city: {
      capital: { minZoom: 0, size: 18 },
      city: { minZoom: 1, size: 14 },
      town: { minZoom: 3, size: 11 },
      village: { minZoom: 5, size: 9 }
    },
    road: {
      highway: { minZoom: 0, width: 3, color: '#d8b36a' },
      main: { minZoom: 2, width: 2, color: '#b89552' },
      local: { minZoom: 4, width: 1, color: '#8f7440' }
    }
  };
}