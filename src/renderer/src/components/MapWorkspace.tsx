import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  Brush,
  Crosshair,
  ExternalLink,
  Hand,
  LassoSelect,
  Map as MapIcon,
  MapPin,
  Maximize,
  Minus,
  MousePointer2,
  Pencil,
  Pentagon,
  Redo2,
  RefreshCw,
  Search,
  Spline,
  Trash2,
  Undo2,
  Waypoints,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import OlMap from 'ol/Map';
import type MapBrowserEvent from 'ol/MapBrowserEvent';
import View from 'ol/View';
import Collection from 'ol/Collection';
import Feature from 'ol/Feature';
import ImageLayer from 'ol/layer/Image';
import VectorLayer from 'ol/layer/Vector';
import Projection from 'ol/proj/Projection';
import ImageStatic from 'ol/source/ImageStatic';
import VectorSource from 'ol/source/Vector';
import Point from 'ol/geom/Point';
import MultiPoint from 'ol/geom/MultiPoint';
import LineString from 'ol/geom/LineString';
import MultiLineString from 'ol/geom/MultiLineString';
import Polygon from 'ol/geom/Polygon';
import MultiPolygon from 'ol/geom/MultiPolygon';
import type Geometry from 'ol/geom/Geometry';
import Draw from 'ol/interaction/Draw';
import Modify from 'ol/interaction/Modify';
import DragPan from 'ol/interaction/DragPan';
import DoubleClickZoom from 'ol/interaction/DoubleClickZoom';
import { defaults as defaultInteractions } from 'ol/interaction/defaults';
import {
  Circle as CircleStyle,
  Fill,
  Icon,
  RegularShape,
  Stroke,
  Style,
  Text
} from 'ol/style';
import 'ol/ol.css';
import type {
  MapDetail,
  MapFeature,
  MapGeometry,
  MapGeometryType,
  MapLayer,
  MapNotes,
  MapSummary,
  SectionInfo
} from '@shared/types';
import { assetUrl } from '@shared/api';
import { asString } from '@shared/entries';
import { parseFrontmatter } from '@shared/frontmatter';
import {
  mapClassLabel,
  mapFeatureDocPath,
  mapFeatureLabel,
  mapFeatureLabelConfig,
  mapFeatureLineLodMode,
  mapFeatureMatchesQuery,
  mapFeatureName,
  mapFeaturePointLodMode,
  mapFeatureSubMaps,
  mapKindDefinition,
  mapKindLabel,
  mapLineStyleDefinition,
  mapRoadClassColor,
  newMapFeatureId
} from '@shared/maps';
import { MapInspector } from './MapInspector';
import { DocumentPickerDialog } from './DocumentPickerDialog';
import { registerFlushHandler } from '../state/saveRegistry';
import { sampleBezier, type BezierDraftNode } from '../map/bezier';
import { landmarkIconDataUrl, normalizeLandmarkIconColor } from '../map/icons';
import { geometryIntersectsSelection, selectionPolygon, bufferPolyline } from '../map/selection';
import type { MapSelection, MapSelectionPatch, MapTool } from '../map/types';

interface Props {
  detail: MapDetail;
  maps: MapSummary[];
  sections: SectionInfo[];
  saving: boolean;
  updatedAt: number | null;
  onSaveLayer: (layerId: string, features: MapFeature[]) => Promise<void>;
  onOpenDoc: (path: string) => void;
  onOpenMap: (slug: string) => void;
  onUpdateNotes: (notes: Partial<MapNotes>) => Promise<void>;
  onRefresh: () => void;
}

interface LayerRef {
  layer: VectorLayer<VectorSource>;
  source: VectorSource;
  config: MapLayer;
}

interface MapSnapshotState {
  layers: Map<string, MapFeature[]>;
}

interface ToolDefinition {
  tool: MapTool;
  label: string;
  icon: LucideIcon;
}

const TOOL_GROUPS: ToolDefinition[][] = [
  [
    { tool: 'select', label: '选择', icon: MousePointer2 },
    { tool: 'pan', label: '抓手', icon: Hand }
  ],
  [
    { tool: 'point', label: '放置点', icon: MapPin },
    { tool: 'straight', label: '直线', icon: Minus },
    { tool: 'freehand', label: '自由画笔', icon: Pencil },
    { tool: 'bezier', label: '贝塞尔曲线', icon: Spline },
    { tool: 'polyline', label: '折线', icon: Waypoints }
  ],
  [
    { tool: 'lasso', label: '套索选择', icon: LassoSelect },
    { tool: 'select-brush', label: '选区画笔', icon: Brush },
    { tool: 'polygon-select', label: '多边形选区', icon: Pentagon }
  ]
];

const LINE_DRAW_TOOLS = new Set<MapTool>(['straight', 'freehand']);
const CUSTOM_TOOLS = new Set<MapTool>([
  'bezier',
  'polyline',
  'lasso',
  'select-brush',
  'polygon-select'
]);
const CLICK_ADD_TOOLS = new Set<MapTool>([
  'bezier',
  'polyline',
  'polygon-select'
]);
const DRAFT_HINT: Partial<Record<MapTool, string>> = {
  point: '单击放置点要素',
  straight: '单击两次画直线',
  freehand: '按住拖动绘制',
  bezier: '单击加节点, 拖动调手柄, 回车结束',
  polyline: '单击加点, 回车结束',
  lasso: '按住拖出套索',
  'select-brush': '按住涂抹选择',
  'polygon-select': '单击加点, 回车闭合'
};

function flipCoordinates(value: unknown, height: number): unknown {
  if (Array.isArray(value)) {
    if (
      value.length >= 2 &&
      typeof value[0] === 'number' &&
      typeof value[1] === 'number'
    ) {
      return [value[0], height - value[1]];
    }
    return value.map((item) => flipCoordinates(item, height));
  }
  return value;
}

function geometryToOl(geometry: MapGeometry, height: number): Point | MultiPoint | LineString | MultiLineString | Polygon | MultiPolygon {
  const coordinates = flipCoordinates(geometry.coordinates, height);
  switch (geometry.type) {
    case 'Point':
      return new Point(coordinates as number[]);
    case 'MultiPoint':
      return new MultiPoint(coordinates as number[][]);
    case 'LineString':
      return new LineString(coordinates as number[][]);
    case 'MultiLineString':
      return new MultiLineString(coordinates as number[][][]);
    case 'Polygon':
      return new Polygon(coordinates as number[][][]);
    case 'MultiPolygon':
      return new MultiPolygon(coordinates as number[][][][]);
    default:
      return new Point(coordinates as number[]);
  }
}

function geometryFromOl(geometry: Geometry | null, height: number): MapGeometry | null {
  if (!geometry) {
    return null;
  }
  const typed = geometry as
    | Point
    | MultiPoint
    | LineString
    | MultiLineString
    | Polygon
    | MultiPolygon;
  const type = typed.getType() as MapGeometryType;
  if (!['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'].includes(type)) {
    return null;
  }
  return {
    type,
    coordinates: flipCoordinates(typed.getCoordinates(), height)
  };
}

function toOlFeature(feature: MapFeature, layerId: string, height: number): Feature {
  const geometry = geometryToOl(feature.geometry, height);
  const result = new Feature({ geometry });
  result.setId(feature.id ?? newMapFeatureId());
  for (const [key, value] of Object.entries(feature.properties ?? {})) {
    result.set(key, value);
  }
  result.set('__layerId', layerId);
  return result;
}

function fromOlFeature(feature: Feature, height: number): MapFeature | null {
  const geometry = geometryFromOl(feature.getGeometry() ?? null, height);
  if (!geometry) {
    return null;
  }
  const properties: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(feature.getProperties())) {
    if (
      key === 'geometry' ||
      key === '__selected' ||
      key === '__card' ||
      key === '__layerId'
    ) {
      continue;
    }
    properties[key] = value;
  }
  return {
    type: 'Feature',
    id: String(feature.getId() ?? newMapFeatureId()),
    geometry,
    properties
  };
}

function selectionFromFeature(feature: Feature): MapSelection {
  const properties = feature.getProperties();
  const geometryType = (feature.getGeometry()?.getType() ?? 'Point') as MapGeometryType;
  const synthetic: MapFeature = {
    type: 'Feature',
    id: String(feature.getId() ?? ''),
    geometry: { type: geometryType, coordinates: [] },
    properties
  };
  const label = mapFeatureLabelConfig(synthetic);
  const doc = mapFeatureDocPath(synthetic);
  const kind = typeof properties.kind === 'string' ? properties.kind : 'landmark';
  const definition = mapKindDefinition(kind);
  const color =
    typeof properties.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(properties.color)
      ? properties.color
      : definition.color;
  return {
    layerId: String(feature.get('__layerId') ?? definition.layer),
    id: String(feature.getId() ?? ''),
    kind: definition.kind,
    className:
      typeof properties.class === 'string' && properties.class.trim()
        ? properties.class.trim()
        : definition.defaultClass,
    name: typeof properties.name === 'string' ? properties.name : '',
    doc: doc ?? '',
    icon: typeof properties.icon === 'string' ? properties.icon : '',
    iconColor: normalizeLandmarkIconColor(properties.iconColor),
    lineStyle: mapLineStyleDefinition(properties.lineStyle)?.id ?? '',
    labelOffset: label.offset,
    labelMinZoom: label.minZoom,
    labelPriority: label.priority,
    labelLod: label.lod,
    color,
    subMaps: mapFeatureSubMaps(synthetic),
    geometryType
  };
}

function styleText(feature: Feature): Text | null {
  const properties = feature.getProperties();
  const geometry = feature.getGeometry();
  if (!geometry) {
    return null;
  }
  const synthetic: MapFeature = {
    type: 'Feature',
    id: String(feature.getId() ?? ''),
    geometry: { type: geometry.getType() as MapGeometryType, coordinates: [] },
    properties
  };
  const name = mapFeatureName(synthetic);
  if (!name) {
    return null;
  }
  const label = mapFeatureLabelConfig(synthetic);
  return new Text({
    text: name,
    font: '500 11.5px "Segoe UI Variable Text", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
    fill: new Fill({ color: 'rgba(255, 255, 255, 0.9)' }),
    stroke: new Stroke({ color: 'rgba(18, 18, 20, 0.82)', width: 2.2 }),
    offsetX: label.offset[0],
    offsetY: label.offset[1],
    textAlign: 'left',
    textBaseline: 'middle',
    overflow: true,
    padding: [2, 4, 2, 4]
  });
}

function lineLabelStyle(text: Text, priority: number): Style {
  text.setPlacement('line');
  text.setTextBaseline('bottom');
  text.setOffsetY(-4);
  text.setOverflow(true);
  return new Style({ text, zIndex: 100 + priority });
}

function styleForFeature(feature: Feature, view: View): Style | Style[] | void {
  const geometry = feature.getGeometry();
  if (!geometry) {
    return undefined;
  }
  const properties = feature.getProperties();
  const synthetic: MapFeature = {
    type: 'Feature',
    id: String(feature.getId() ?? ''),
    geometry: { type: geometry.getType() as MapGeometryType, coordinates: [] },
    properties
  };
  const definition = mapKindDefinition(String(properties.kind ?? 'landmark'));
  const className =
    typeof properties.class === 'string' ? properties.class : definition.defaultClass;
  const selected = feature.get('__selected') === true;
  const card = feature.get('__card') === true;
  const zoom = view.getZoom() ?? 0;
  const label = mapFeatureLabelConfig(synthetic);
  const showLabel = zoom >= label.minZoom;
  const text = showLabel ? styleText(feature) : null;
  const geometryType = geometry.getType();
  const dim = Math.max(0.78, Math.min(1.35, 0.88 + zoom * 0.055));
  const ringColor = 'rgba(10, 132, 255, 0.95)';

  if (geometryType === 'Point' || geometryType === 'MultiPoint') {
    const styles: Style[] = [];
    const isCity = definition.kind === 'city';
    const lod = mapFeaturePointLodMode(synthetic, zoom);
    const cityVisual =
      className === 'capital'
        ? { color: '#ff453a', radius: 5.4, ring: true }
        : className === 'town'
          ? { color: '#ff9f0a', radius: 4, ring: false }
          : className === 'village'
            ? { color: '#ffd60a', radius: 3.2, ring: false }
            : { color: '#ff453a', radius: 4.6, ring: false };
    const radius = isCity ? cityVisual.radius : 4.8;
    const size = radius * dim;
    if (lod === 'hidden') {
      if (!selected && !card) {
        return [];
      }
      return [
        new Style({
          image: new CircleStyle({
            radius: size + 4.5,
            stroke: new Stroke({ color: ringColor, width: 2 }),
            declutterMode: 'none'
          }),
          zIndex: 19
        })
      ];
    }
    if (lod === 'dot') {
      if (selected || card) {
        styles.push(
          new Style({
            image: new CircleStyle({
              radius: 6,
              stroke: new Stroke({ color: ringColor, width: 2 }),
              declutterMode: 'none'
            }),
            zIndex: 19
          })
        );
      }
      styles.push(
        new Style({
          image: new CircleStyle({
            radius: 1.5,
            fill: new Fill({ color: cityVisual.color }),
            declutterMode: 'none'
          }),
          zIndex: 20
        })
      );
      return styles;
    }
    const iconId =
      !isCity && typeof properties.icon === 'string' ? properties.icon : '';
    const iconUrl = iconId
      ? landmarkIconDataUrl(iconId, normalizeLandmarkIconColor(properties.iconColor))
      : '';
    const iconScale = dim * 0.62;
    if (isCity && cityVisual.ring) {
      styles.push(
        new Style({
          image: new CircleStyle({
            radius: size + 4.2,
            stroke: new Stroke({ color: '#ff453a', width: 1.6 }),
            declutterMode: 'none'
          }),
          zIndex: 18
        })
      );
    }
    if ((selected || card) && !iconUrl) {
      styles.push(
        new Style({
          image: new CircleStyle({
            radius: isCity && cityVisual.ring ? size + 7.6 : size + 4.5,
            stroke: new Stroke({ color: ringColor, width: 2 }),
            declutterMode: 'none'
          }),
          zIndex: 19
        })
      );
    }
    const image = isCity
      ? new CircleStyle({
          radius: size,
          fill: new Fill({ color: cityVisual.color }),
          stroke: new Stroke({ color: 'rgba(20, 20, 22, 0.9)', width: 1.2 }),
          declutterMode: 'none'
        })
      : iconUrl
        ? new Icon({
            src: iconUrl,
            scale: iconScale,
            anchor: [0.5, 0.5],
            declutterMode: 'none'
          })
        : new RegularShape({
            points: 4,
            radius: size + 1,
            angle: Math.PI / 4,
            fill: new Fill({ color: definition.color }),
            stroke: new Stroke({ color: 'rgba(20, 20, 22, 0.9)', width: 1.1 }),
            declutterMode: 'none'
          });
    styles.push(new Style({ image, zIndex: 20 }));
    if (text) {
      styles.push(new Style({ text, zIndex: 100 + label.priority }));
    }
    return styles;
  }

  const color =
    typeof properties.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(properties.color)
      ? properties.color
      : definition.kind === 'road'
        ? mapRoadClassColor(className)
        : definition.color;
  const customWidth =
    typeof properties.width === 'number' && Number.isFinite(properties.width)
      ? Math.max(0.2, Math.min(24, properties.width))
      : null;
  const lineStyleDef = mapLineStyleDefinition(properties.lineStyle);
  const railTwoTone =
    definition.kind === 'rail' &&
    (!lineStyleDef || lineStyleDef.id === 'rail-two-tone');
  const railWidth = className === 'branch' ? 2.2 : 2.7;
  const baseWidth = railTwoTone
    ? railWidth
    : lineStyleDef?.width ??
      (customWidth ??
        (definition.kind === 'road'
          ? className === 'highway'
            ? 3.2
            : className === 'local'
              ? 1.2
              : 2
          : definition.kind === 'air'
            ? 1.5
            : definition.kind === 'contour'
              ? 1.25
              : definition.kind === 'coastline'
                ? 1.5
                : definition.kind === 'river'
                  ? 1.9
                  : definition.kind === 'border'
                    ? 2
                    : 1.8));
  const dash = lineStyleDef
    ? lineStyleDef.dash ?? undefined
    : definition.kind === 'air'
      ? [12, 9]
      : definition.kind === 'border'
        ? [8, 5]
        : undefined;
  if (geometryType === 'Polygon' || geometryType === 'MultiPolygon') {
    const styles: Style[] = [];
    const outlineOnly =
      definition.kind === 'border' || definition.kind === 'coastline';
    if (selected || card) {
      styles.push(
        new Style({
          stroke: new Stroke({ color: ringColor, width: 3 })
        })
      );
    }
    styles.push(
      new Style({
        fill: outlineOnly
          ? new Fill({ color: 'rgba(0, 0, 0, 0)' })
          : new Fill({ color: `${color}2e` }),
        stroke: new Stroke({
          color,
          width: definition.kind === 'border' ? 2 : 1.6
        }),
        zIndex: 12
      })
    );
    if (text) {
      styles.push(new Style({ text, zIndex: 100 + label.priority }));
    }
    return styles;
  }

  const lineLod = mapFeatureLineLodMode(synthetic, zoom);
  const lodColor =
    definition.kind === 'rail'
      ? className === 'branch'
        ? '#9a9aa0'
        : '#171719'
      : color;
  if (lineLod === 'hide') {
    if (!selected && !card) {
      return [];
    }
    return [
      new Style({
        stroke: new Stroke({
          color: ringColor,
          width: 3,
          lineCap: 'round',
          lineJoin: 'round'
        }),
        zIndex: 10
      })
    ];
  }
  if (lineLod === 'collapse') {
    const styles: Style[] = [];
    if (selected || card) {
      styles.push(
        new Style({
          stroke: new Stroke({
            color: ringColor,
            width: 4,
            lineCap: 'round',
            lineJoin: 'round'
          }),
          zIndex: 10
        })
      );
    }
    styles.push(
      new Style({
        stroke: new Stroke({
          color: lodColor,
          width: 1,
          lineCap: 'round',
          lineJoin: 'round'
        }),
        zIndex: 14
      })
    );
    if (text) {
      styles.push(lineLabelStyle(text, label.priority));
    }
    return styles;
  }

  if (railTwoTone) {
    const styles: Style[] = [];
    const isBranch = className === 'branch';
    const casingColor = isBranch ? '#b9b9be' : '#5f5f64';
    const inkColor = isBranch ? '#9a9aa0' : '#171719';
    const dashLength = Math.max(4, baseWidth * 2.5);
    if (selected || card) {
      styles.push(
        new Style({
          stroke: new Stroke({
            color: ringColor,
            width: baseWidth + 5.4,
            lineCap: 'round',
            lineJoin: 'round'
          }),
          zIndex: 9
        })
      );
    }
    styles.push(
      new Style({
        stroke: new Stroke({
          color: casingColor,
          width: baseWidth + 2.4,
          lineCap: 'round',
          lineJoin: 'round'
        }),
        zIndex: 10
      }),
      new Style({
        stroke: new Stroke({
          color: '#ffffff',
          width: baseWidth,
          lineCap: 'round',
          lineJoin: 'round'
        }),
        zIndex: 11
      }),
      new Style({
        stroke: new Stroke({
          color: inkColor,
          width: baseWidth,
          lineCap: 'butt',
          lineJoin: 'round',
          lineDash: [dashLength, dashLength]
        }),
        zIndex: 12
      })
    );
    if (text) {
      styles.push(lineLabelStyle(text, label.priority));
    }
    return styles;
  }

  const styles: Style[] = [];
  if (selected || card) {
    styles.push(
      new Style({
        stroke: new Stroke({
          color: ringColor,
          width: baseWidth + 3,
          lineCap: 'round',
          lineJoin: 'round'
        }),
        zIndex: 10
      })
    );
  }
  styles.push(
    new Style({
      stroke: new Stroke({
        color,
        width: baseWidth,
        lineCap: 'round',
        lineJoin: 'round',
        ...(dash ? { lineDash: dash } : {})
      }),
      zIndex: 14
    })
  );
  if (text) {
    styles.push(lineLabelStyle(text, label.priority));
  }
  return styles;
}

function draftStyle(feature: Feature): Style | Style[] | void {
  const role = feature.get('__draft');
  const geometry = feature.getGeometry();
  if (!geometry) {
    return undefined;
  }
  if (role === 'line') {
    return new Style({
      stroke: new Stroke({
        color: 'rgba(10, 132, 255, 0.95)',
        width: 2,
        lineDash: [6, 5]
      })
    });
  }
  if (role === 'polygon') {
    return new Style({
      fill: new Fill({ color: 'rgba(10, 132, 255, 0.12)' }),
      stroke: new Stroke({
        color: 'rgba(10, 132, 255, 0.95)',
        width: 1.5,
        lineDash: [6, 5]
      })
    });
  }
  if (role === 'node') {
    return new Style({
      image: new CircleStyle({
        radius: 4,
        fill: new Fill({ color: '#ffffff' }),
        stroke: new Stroke({ color: '#0a84ff', width: 2 }),
        declutterMode: 'none'
      })
    });
  }
  if (role === 'handle') {
    return new Style({
      stroke: new Stroke({ color: 'rgba(255, 255, 255, 0.55)', width: 1 }),
      image: new CircleStyle({
        radius: 3,
        fill: new Fill({ color: '#bf5af2' }),
        declutterMode: 'none'
      })
    });
  }
  if (role === 'brush') {
    const radius = typeof feature.get('radius') === 'number' ? feature.get('radius') : 16;
    return new Style({
      image: new CircleStyle({
        radius,
        fill: new Fill({ color: 'rgba(10, 132, 255, 0.12)' }),
        stroke: new Stroke({ color: 'rgba(10, 132, 255, 0.8)', width: 1.2 }),
        declutterMode: 'none'
      })
    });
  }
  if (role === 'brush-stroke') {
    return [
      new Style({
        stroke: new Stroke({
          color: 'rgba(10, 132, 255, 0.12)',
          width: 32,
          lineCap: 'round',
          lineJoin: 'round'
        })
      }),
      new Style({
        stroke: new Stroke({
          color: 'rgba(10, 132, 255, 0.55)',
          width: 1.5,
          lineDash: [5, 5]
        })
      })
    ];
  }
  return undefined;
}

function serializeSource(source: VectorSource, height: number): MapFeature[] {
  return source
    .getFeatures()
    .map((feature) => fromOlFeature(feature as Feature, height))
    .filter((feature): feature is MapFeature => Boolean(feature));
}

function distanceSquared(a: number[], b: number[]): number {
  const dx = (a[0] ?? 0) - (b[0] ?? 0);
  const dy = (a[1] ?? 0) - (b[1] ?? 0);
  return dx * dx + dy * dy;
}

export function MapWorkspace({
  detail,
  maps,
  sections,
  saving,
  updatedAt,
  onSaveLayer,
  onOpenDoc,
  onOpenMap,
  onUpdateNotes,
  onRefresh
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<OlMap | null>(null);
  const viewRef = useRef<View | null>(null);
  const layerRefs = useRef<Map<string, LayerRef>>(new Map());
  const selectedFeaturesRef = useRef<Collection<Feature> | null>(null);
  const selectedFeatureRef = useRef<Feature | null>(null);
  const selectedCountRef = useRef(0);
  const cardFeatureRef = useRef<Feature | null>(null);
  const modifyRef = useRef<Modify | null>(null);
  const drawRef = useRef<Draw | null>(null);
  const draftSourceRef = useRef<VectorSource | null>(null);
  const lastLineKindRef = useRef('road');
  const lastPointKindRef = useRef('landmark');
  const lastAreaKindRef = useRef('border');
  const draftPointsRef = useRef<number[][]>([]);
  const bezierNodesRef = useRef<BezierDraftNode[]>([]);
  const bezierActiveRef = useRef<number | null>(null);
  const bezierDraggingRef = useRef(false);
  const customPointerActiveRef = useRef(false);
  const lastClickRef = useRef<{ time: number; pixel: number[] } | null>(null);
  const handleCustomDownRef = useRef<(event: MapBrowserEvent) => void>(() => undefined);
  const handleCustomMoveRef = useRef<(event: MapBrowserEvent) => void>(() => undefined);
  const handleCustomUpRef = useRef<(event: MapBrowserEvent) => void>(() => undefined);
  const finishDraftRef = useRef<() => void>(() => undefined);
  const cancelDraftRef = useRef<() => void>(() => undefined);
  const toolRef = useRef<MapTool>('select');
  const pointerDownRef = useRef<{ pixel: number[]; time: number } | null>(null);
  const handleClickRef = useRef<
    (event: { pixel: number[]; coordinate: number[]; shiftKey?: boolean }) => void
  >(() => undefined);
  const updateCardPositionRef = useRef<() => void>(() => undefined);
  const closeCardRef = useRef<() => void>(() => undefined);
  const pushHistoryRef = useRef<() => void>(() => undefined);
  const markDirtyRef = useRef<(layerId: string) => void>(() => undefined);
  const onSaveLayerRef = useRef(onSaveLayer);
  onSaveLayerRef.current = onSaveLayer;
  const onUpdateNotesRef = useRef(onUpdateNotes);
  onUpdateNotesRef.current = onUpdateNotes;
  const noteSaveRef = useRef<Promise<void>>(Promise.resolve());
  const updateNotes = useCallback((patch: Partial<MapNotes>) => {
    noteSaveRef.current = noteSaveRef.current
      .catch(() => undefined)
      .then(() => onUpdateNotesRef.current(patch))
      .catch((error: unknown) => {
        console.error('地图笔记保存失败', error);
      });
  }, []);
  const flushDirtyRef = useRef<() => void>(() => undefined);

  const [tool, setToolState] = useState<MapTool>('select');
  const [mapReady, setMapReady] = useState(false);
  const [mapGeneration, setMapGeneration] = useState(0);
  const [selected, setSelected] = useState<MapSelection | null>(null);
  const [selectedCount, setSelectedCount] = useState(0);
  const [selectedSummary, setSelectedSummary] = useState<
    Array<{ id: string; name: string; kind: string }>
  >([]);
  const [docPickerOpen, setDocPickerOpen] = useState(false);
  const [card, setCard] = useState<MapSelection | null>(null);
  const [cardPosition, setCardPosition] = useState({ x: 0, y: 0 });
  const [docSummary, setDocSummary] = useState('');
  const [dirtyCount, setDirtyCount] = useState(0);
  const [dirtyTick, setDirtyTick] = useState(0);
  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const [cursorInfo, setCursorInfo] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectionMode, setSelectionMode] = useState<'select' | 'create'>('select');
  const selectionModeRef = useRef<'select' | 'create'>('select');
  selectionModeRef.current = selectionMode;
  const [spaceHeld, setSpaceHeld] = useState(false);
  const spaceHeldRef = useRef(false);

  const dirtyRef = useRef<Set<string>>(new Set());
  const historyRef = useRef<MapSnapshotState[]>([]);
  const redoRef = useRef<MapSnapshotState[]>([]);
  const savingRef = useRef(false);
  const selectionHistoryRef = useRef(false);
  const extentRef = useRef(detail.extent);
  extentRef.current = detail.extent;
  const mapIdRef = useRef(detail.id);
  mapIdRef.current = detail.id;

  const setTool = useCallback((next: MapTool) => {
    toolRef.current = next;
    lastClickRef.current = null;
    pointerDownRef.current = null;
    setToolState(next);
    modifyRef.current?.setActive(next === 'select' && selectedCountRef.current > 0);
  }, []);

  const markDirty = useCallback((layerId: string) => {
    if (!layerId) {
      return;
    }
    dirtyRef.current.add(layerId);
    setDirtyCount(dirtyRef.current.size);
    setDirtyTick((value) => value + 1);
  }, []);
  markDirtyRef.current = markDirty;

  const saveDirtyLayers = useCallback(async (): Promise<boolean> => {
    if (savingRef.current || dirtyRef.current.size === 0) {
      return true;
    }
    const ids = [...dirtyRef.current];
    dirtyRef.current.clear();
    setDirtyCount(0);
    const snapshots = new Map<string, MapFeature[]>();
    for (const id of ids) {
      const ref = layerRefs.current.get(id);
      if (ref) {
        snapshots.set(id, serializeSource(ref.source, extentRef.current.height));
      }
    }
    savingRef.current = true;
    let ok = true;
    try {
      for (const [id, features] of snapshots) {
        try {
          await onSaveLayerRef.current(id, features);
        } catch {
          dirtyRef.current.add(id);
          ok = false;
        }
      }
    } finally {
      savingRef.current = false;
      setDirtyCount(dirtyRef.current.size);
      if (dirtyRef.current.size > 0) {
        setDirtyTick((value) => value + 1);
      }
    }
    return ok;
  }, []);
  flushDirtyRef.current = () => {
    void saveDirtyLayers();
  };

  useEffect(() => {
    return registerFlushHandler(`map:${detail.id}`, async () => {
      return saveDirtyLayers();
    });
  }, [detail.id, saveDirtyLayers]);

  const pushHistory = useCallback(() => {
    const snapshot = new Map<string, MapFeature[]>();
    for (const [id, ref] of layerRefs.current) {
      snapshot.set(id, serializeSource(ref.source, extentRef.current.height));
    }
    historyRef.current.push({ layers: snapshot });
    if (historyRef.current.length > 40) {
      historyRef.current.shift();
    }
    redoRef.current = [];
    setUndoCount(historyRef.current.length);
    setRedoCount(0);
  }, []);
  pushHistoryRef.current = pushHistory;

  const closeCard = useCallback(() => {
    const feature = cardFeatureRef.current;
    if (feature) {
      feature.set('__card', false, true);
      const layerId = String(feature.get('__layerId') ?? '');
      layerRefs.current.get(layerId)?.source.changed();
    }
    cardFeatureRef.current = null;
    setCard(null);
    setDocSummary('');
  }, []);
  closeCardRef.current = closeCard;

  const selectFeatures = useCallback(
    (features: Feature[], additive = false) => {
      const collection = selectedFeaturesRef.current;
      const previous = collection ? [...collection.getArray()] : [];
      if (!additive) {
        for (const feature of previous) {
          feature.set('__selected', false, true);
          const layerId = String(feature.get('__layerId') ?? '');
          layerRefs.current.get(layerId)?.source.changed();
        }
        collection?.clear();
      }
      const current = collection ? [...collection.getArray()] : [];
      for (const feature of features) {
        if (current.includes(feature)) {
          continue;
        }
        current.push(feature);
        feature.set('__selected', true, true);
        const layerId = String(feature.get('__layerId') ?? '');
        layerRefs.current.get(layerId)?.source.changed();
        collection?.push(feature);
      }
      const count = current.length;
      selectedCountRef.current = count;
      setSelectedCount(count);
      setSelectedSummary(
        current.map((feature) => ({
          id: String(feature.getId() ?? ''),
          name: String(feature.get('name') ?? ''),
          kind: String(feature.get('kind') ?? '')
        }))
      );
      const primary = current[0] ?? null;
      selectedFeatureRef.current = primary;
      if (count === 1 && primary) {
        setSelected(selectionFromFeature(primary));
      } else {
        setSelected(null);
      }
      selectionHistoryRef.current = false;
      modifyRef.current?.setActive(toolRef.current === 'select' && count > 0);
    },
    []
  );

  const selectFeature = useCallback(
    (feature: Feature | null) => {
      selectFeatures(feature ? [feature] : []);
    },
    [selectFeatures]
  );

  const inspectSelectedFeature = useCallback((featureId: string) => {
    const collection = selectedFeaturesRef.current;
    const feature =
      collection
        ?.getArray()
        .find((item) => String(item.getId() ?? '') === featureId) ?? null;
    if (!feature) {
      return;
    }
    selectedFeatureRef.current = feature;
    selectionHistoryRef.current = false;
    setSelected(selectionFromFeature(feature));
  }, []);

  const backToMultiSelect = useCallback(() => {
    setSelected(null);
    selectionHistoryRef.current = false;
    selectedFeatureRef.current = selectedFeaturesRef.current?.getArray()[0] ?? null;
  }, []);

  const updateCardPosition = useCallback(() => {
    const map = mapRef.current;
    const feature = cardFeatureRef.current;
    if (!map || !feature) {
      return;
    }
    const geometry = feature.getGeometry();
    const size = map.getSize();
    if (!geometry || !size) {
      return;
    }
    const extent = geometry.getExtent();
    const center: number[] = [
      ((extent[0] ?? 0) + (extent[2] ?? 0)) / 2,
      ((extent[1] ?? 0) + (extent[3] ?? 0)) / 2
    ];
    const pixel = map.getPixelFromCoordinate(center);
    if (!pixel) {
      return;
    }
    const pixelX = pixel[0] ?? 0;
    const pixelY = pixel[1] ?? 0;
    const mapWidth = size[0] ?? 0;
    const mapHeight = size[1] ?? 0;
    const margin = 12;
    if (
      pixelX < -margin ||
      pixelX > mapWidth + margin ||
      pixelY < -margin ||
      pixelY > mapHeight + margin
    ) {
      closeCardRef.current();
      return;
    }
    setCardPosition({
      x: Math.max(8, Math.min(pixelX + 18, Math.max(8, mapWidth - 300))),
      y: Math.max(8, Math.min(pixelY - 28, Math.max(8, mapHeight - 320)))
    });
  }, []);
  updateCardPositionRef.current = updateCardPosition;

  const openCard = useCallback(
    (feature: Feature) => {
      if (
        selectedCountRef.current > 0 &&
        (selectedCountRef.current > 1 || selectedFeatureRef.current !== feature)
      ) {
        selectFeature(null);
      }
      const previous = cardFeatureRef.current;
      if (previous && previous !== feature) {
        previous.set('__card', false, true);
        const previousLayer = String(previous.get('__layerId') ?? '');
        layerRefs.current.get(previousLayer)?.source.changed();
      }
      cardFeatureRef.current = feature;
      feature.set('__card', true, true);
      const layerId = String(feature.get('__layerId') ?? '');
      layerRefs.current.get(layerId)?.source.changed();
      setCard(selectionFromFeature(feature));
      window.requestAnimationFrame(() => updateCardPositionRef.current());
    },
    [selectFeature]
  );

  const findFeatureAtPixel = useCallback((pixel: number[]): Feature | null => {
    const map = mapRef.current;
    if (!map) {
      return null;
    }
    const hits: Feature[] = [];
    map.forEachFeatureAtPixel(
      pixel,
      (feature) => {
        hits.push(feature as Feature);
      },
      {
        hitTolerance: 6,
        layerFilter: (layer) => layer instanceof VectorLayer
      }
    );
    if (hits.length === 0) {
      return null;
    }
    const rank = (feature: Feature): number => {
      const type = feature.getGeometry()?.getType();
      if (type === 'Point' || type === 'MultiPoint') {
        return 0;
      }
      if (type === 'LineString' || type === 'MultiLineString') {
        return 1;
      }
      if (type === 'Polygon' || type === 'MultiPolygon') {
        return 2;
      }
      return 3;
    };
    return hits.reduce((best, feature) =>
      rank(feature) < rank(best) ? feature : best
    );
  }, []);

  const addPointFeature = useCallback(
    (coordinate: number[]) => {
      const definition = mapKindDefinition(lastPointKindRef.current);
      const ref = layerRefs.current.get(definition.layer);
      if (!ref) {
        return;
      }
      pushHistoryRef.current();
      const feature = new Feature({
        geometry: new Point(coordinate)
      });
      feature.setId(newMapFeatureId());
      feature.set('kind', definition.kind);
      feature.set('class', definition.defaultClass);
      feature.set('name', `新${definition.label}`);
      feature.set('__layerId', definition.layer);
      ref.source.addFeature(feature);
      markDirtyRef.current(definition.layer);
      selectFeature(feature);
    },
    [selectFeature]
  );

  const commitLineFeature = useCallback(
    (feature: Feature) => {
      const definition = mapKindDefinition(lastLineKindRef.current);
      const layerId = layerRefs.current.has(definition.layer)
        ? definition.layer
        : layerRefs.current.has('roads')
          ? 'roads'
          : '';
      const ref = layerRefs.current.get(layerId);
      if (!ref) {
        return;
      }
      feature.setId(newMapFeatureId());
      feature.set('kind', definition.kind);
      feature.set('class', definition.defaultClass);
      feature.set('name', `新${definition.label}`);
      feature.set('label', { offset: [9, -9], minZoom: 0, priority: 0, lod: 'hide' });
      feature.set('__layerId', layerId);
      ref.source.addFeature(feature);
      ref.source.changed();
      ref.layer.changed();
      markDirtyRef.current(layerId);
      selectFeature(feature);
      mapRef.current?.render();
    },
    [selectFeature]
  );

  const commitAreaFeature = useCallback(
    (points: number[][]) => {
      const ring = selectionPolygon(points as Array<[number, number]>);
      if (ring.length < 3) {
        return;
      }
      const definition = mapKindDefinition(lastAreaKindRef.current);
      const ref = layerRefs.current.get(definition.layer);
      if (!ref) {
        return;
      }
      pushHistoryRef.current();
      const closed = [...ring, ring[0]!] as Array<[number, number]>;
      const feature = new Feature({
        geometry: new Polygon([closed])
      });
      feature.setId(newMapFeatureId());
      feature.set('kind', definition.kind);
      feature.set('class', definition.defaultClass);
      feature.set('name', `新${definition.label}`);
      feature.set('__layerId', definition.layer);
      ref.source.addFeature(feature);
      markDirtyRef.current(definition.layer);
      selectFeature(feature);
    },
    [selectFeature]
  );

  const handleMapClick = useCallback(
    (event: { pixel: number[]; coordinate: number[]; shiftKey?: boolean }) => {
      if (spaceHeldRef.current) {
        return;
      }
      setSearchOpen(false);
      const toolValue = toolRef.current;
      if (LINE_DRAW_TOOLS.has(toolValue) || CUSTOM_TOOLS.has(toolValue)) {
        return;
      }
      const down = pointerDownRef.current;
      pointerDownRef.current = null;
      if (
        down &&
        (Date.now() - down.time > 900 || distanceSquared(down.pixel, event.pixel) > 36)
      ) {
        return;
      }
      const feature = findFeatureAtPixel(event.pixel);
      if (toolValue === 'select') {
        selectFeatures(feature ? [feature] : [], event.shiftKey === true);
        closeCardRef.current();
        return;
      }
      if (toolValue === 'point') {
        addPointFeature(event.coordinate);
        return;
      }
      if (feature) {
        openCard(feature);
      } else {
        closeCardRef.current();
      }
    },
    [addPointFeature, findFeatureAtPixel, openCard, selectFeatures]
  );
  handleClickRef.current = handleMapClick;

  const updateDraftPreview = useCallback(() => {
    const source = draftSourceRef.current;
    if (!source) {
      return;
    }
    source.clear();
    const toolValue = toolRef.current;
    if (toolValue === 'bezier') {
      const nodes = bezierNodesRef.current;
      if (nodes.length > 1) {
        const points = sampleBezier(nodes, 18);
        if (points.length > 1) {
          const line = new Feature({ geometry: new LineString(points) });
          line.set('__draft', 'line');
          source.addFeature(line);
        }
      }
      for (const node of nodes) {
        const point = new Feature({ geometry: new Point(node.point) });
        point.set('__draft', 'node');
        source.addFeature(point);
        if (node.handleOut) {
          const handle = new Feature({
            geometry: new LineString([node.point, node.handleOut])
          });
          handle.set('__draft', 'handle');
          source.addFeature(handle);
          const end = new Feature({ geometry: new Point(node.handleOut) });
          end.set('__draft', 'handle');
          source.addFeature(end);
        }
        if (node.handleIn) {
          const handle = new Feature({
            geometry: new LineString([node.point, node.handleIn])
          });
          handle.set('__draft', 'handle');
          source.addFeature(handle);
          const end = new Feature({ geometry: new Point(node.handleIn) });
          end.set('__draft', 'handle');
          source.addFeature(end);
        }
      }
    } else if (toolValue === 'polyline') {
      const points = draftPointsRef.current;
      if (points.length > 1) {
        const line = new Feature({ geometry: new LineString(points) });
        line.set('__draft', 'line');
        source.addFeature(line);
      }
      for (const point of points) {
        const node = new Feature({ geometry: new Point(point) });
        node.set('__draft', 'node');
        source.addFeature(node);
      }
    } else if (toolValue === 'lasso' || toolValue === 'polygon-select') {
      const points = draftPointsRef.current;
      if (points.length > 1) {
        const closed =
          points.length > 2
            ? [...points, points[0] as [number, number]]
            : points;
        const line = new Feature({
          geometry:
            points.length > 2
              ? new Polygon([closed])
              : new LineString(closed)
        });
        line.set('__draft', points.length > 2 ? 'polygon' : 'line');
        source.addFeature(line);
      }
      if (toolValue === 'polygon-select') {
        for (const point of points) {
          const node = new Feature({ geometry: new Point(point) });
          node.set('__draft', 'node');
          source.addFeature(node);
        }
      }
    } else if (toolValue === 'select-brush') {
      const points = draftPointsRef.current;
      if (points.length > 0) {
        if (points.length > 1) {
          const line = new Feature({ geometry: new LineString(points) });
          line.set('__draft', 'brush-stroke');
          source.addFeature(line);
        }
        const cursor = new Feature({
          geometry: new Point(points[points.length - 1] as [number, number])
        });
        cursor.set('__draft', 'brush');
        cursor.set('radius', 16);
        source.addFeature(cursor);
      }
    }
    source.changed();
    mapRef.current?.render();
  }, []);

  const clearDraft = useCallback(() => {
    draftPointsRef.current = [];
    bezierNodesRef.current = [];
    bezierActiveRef.current = null;
    bezierDraggingRef.current = false;
    customPointerActiveRef.current = false;
    draftSourceRef.current?.clear();
  }, []);

  const featuresInPolygon = useCallback((points: number[][]): Feature[] => {
    const polygon = selectionPolygon(points as Array<[number, number]>);
    if (polygon.length < 3) {
      return [];
    }
    const result: Feature[] = [];
    for (const ref of layerRefs.current.values()) {
      if (!ref.layer.getVisible()) {
        continue;
      }
      for (const item of ref.source.getFeatures()) {
        const feature = item as Feature;
        const geometry = feature.getGeometry();
        if (geometry && geometryIntersectsSelection(geometry, polygon)) {
          result.push(feature);
        }
      }
    }
    return result;
  }, []);

  const finalizePolyline = useCallback(() => {
    const points = draftPointsRef.current;
    if (points.length < 2) {
      clearDraft();
      return;
    }
    pushHistoryRef.current();
    const feature = new Feature({ geometry: new LineString(points) });
    commitLineFeature(feature);
    clearDraft();
  }, [clearDraft, commitLineFeature]);

  const finalizeBezier = useCallback(() => {
    const nodes = bezierNodesRef.current;
    if (nodes.length < 2) {
      clearDraft();
      return;
    }
    const points = sampleBezier(nodes, 20);
    if (points.length < 2) {
      clearDraft();
      return;
    }
    pushHistoryRef.current();
    const feature = new Feature({ geometry: new LineString(points) });
    commitLineFeature(feature);
    clearDraft();
  }, [clearDraft, commitLineFeature]);

  const finalizeLasso = useCallback(
    (additive: boolean) => {
      const points = draftPointsRef.current;
      if (points.length < 3) {
        clearDraft();
        return;
      }
      if (selectionModeRef.current === 'create') {
        commitAreaFeature(points);
        clearDraft();
        return;
      }
      const features = featuresInPolygon(points);
      selectFeatures(features, additive);
      clearDraft();
    },
    [clearDraft, commitAreaFeature, featuresInPolygon, selectFeatures]
  );

  const finalizePolygonSelection = useCallback(
    (additive: boolean) => {
      const points = draftPointsRef.current;
      if (points.length < 3) {
        clearDraft();
        return;
      }
      if (selectionModeRef.current === 'create') {
        commitAreaFeature(points);
        clearDraft();
        return;
      }
      const features = featuresInPolygon(points);
      selectFeatures(features, additive);
      clearDraft();
    },
    [clearDraft, commitAreaFeature, featuresInPolygon, selectFeatures]
  );

  const finalizeBrush = useCallback(
    (additive: boolean) => {
      const map = mapRef.current;
      const points = draftPointsRef.current;
      if (!map || points.length === 0) {
        clearDraft();
        return;
      }
      if (selectionModeRef.current === 'create') {
        const resolution = viewRef.current?.getResolution() ?? 1;
        const ring = bufferPolyline(
          points as Array<[number, number]>,
          16 * resolution
        );
        commitAreaFeature(ring);
        clearDraft();
        return;
      }
      const found = new Set<Feature>();
      const sampled = points.length > 80 ? points.filter((_, index) => index % 3 === 0) : points;
      for (const point of sampled) {
        const pixel = map.getPixelFromCoordinate(point);
        if (!pixel) {
          continue;
        }
        map.forEachFeatureAtPixel(
          pixel,
          (feature) => {
            found.add(feature as Feature);
          },
          {
            hitTolerance: 16,
            layerFilter: (layer) => layer instanceof VectorLayer
          }
        );
      }
      selectFeatures([...found], additive);
      clearDraft();
    },
    [clearDraft, commitAreaFeature, selectFeatures]
  );

  const finishDraft = useCallback(() => {
    const toolValue = toolRef.current;
    if (toolValue === 'bezier') {
      finalizeBezier();
    } else if (toolValue === 'polyline') {
      finalizePolyline();
    } else if (toolValue === 'polygon-select') {
      finalizePolygonSelection(false);
    } else if (drawRef.current) {
      drawRef.current.finishDrawing();
    }
  }, [finalizeBezier, finalizePolygonSelection, finalizePolyline]);
  finishDraftRef.current = finishDraft;
  cancelDraftRef.current = clearDraft;

  const handleCustomDown = useCallback(
    (event: MapBrowserEvent) => {
      if (spaceHeldRef.current) {
        return;
      }
      const toolValue = toolRef.current;
      const original = event.originalEvent as PointerEvent;
      if (
        !CUSTOM_TOOLS.has(toolValue) ||
        (original.button !== 0 && original.buttons !== 1)
      ) {
        return;
      }
      const now = Date.now();
      const last = lastClickRef.current;
      const isDouble =
        last !== null && now - last.time < 320 && distanceSquared(last.pixel, event.pixel) < 36;
      lastClickRef.current = { time: now, pixel: event.pixel };
      if (isDouble && CLICK_ADD_TOOLS.has(toolValue)) {
        return;
      }
      const additive = event.originalEvent.shiftKey;
      if (
        toolValue === 'polyline' ||
        toolValue === 'bezier' ||
        (!additive &&
          (toolValue === 'lasso' ||
            toolValue === 'select-brush' ||
            toolValue === 'polygon-select'))
      ) {
        selectFeatures([]);
        closeCardRef.current();
      }
      if (toolValue === 'lasso' || toolValue === 'select-brush') {
        draftPointsRef.current = [event.coordinate];
        customPointerActiveRef.current = true;
        updateDraftPreview();
        return;
      }
      if (toolValue === 'polygon-select' || toolValue === 'polyline') {
        draftPointsRef.current = [...draftPointsRef.current, event.coordinate];
        customPointerActiveRef.current = true;
        updateDraftPreview();
        return;
      }
      if (toolValue === 'bezier') {
        const node: BezierDraftNode = {
          point: [event.coordinate[0] ?? 0, event.coordinate[1] ?? 0],
          handleIn: null,
          handleOut: null
        };
        bezierNodesRef.current = [...bezierNodesRef.current, node];
        bezierActiveRef.current = bezierNodesRef.current.length - 1;
        bezierDraggingRef.current = false;
        customPointerActiveRef.current = true;
        updateDraftPreview();
      }
    },
    [selectFeatures, updateDraftPreview]
  );
  handleCustomDownRef.current = handleCustomDown;

  const handleCustomMove = useCallback(
    (event: MapBrowserEvent) => {
      if (spaceHeldRef.current) {
        return;
      }
      const toolValue = toolRef.current;
      if (!CUSTOM_TOOLS.has(toolValue)) {
        return;
      }
      if (toolValue === 'bezier') {
        const active = bezierActiveRef.current;
        if (active === null || !customPointerActiveRef.current) {
          return;
        }
        if (((event.originalEvent as PointerEvent).buttons & 1) === 0) {
          return;
        }
        const node = bezierNodesRef.current[active];
        if (!node) {
          return;
        }
        const distance = Math.hypot(
          (event.coordinate[0] ?? 0) - node.point[0],
          (event.coordinate[1] ?? 0) - node.point[1]
        );
        if (!bezierDraggingRef.current && distance < 3) {
          return;
        }
        bezierDraggingRef.current = true;
        const next = bezierNodesRef.current.map((item, index) =>
          index === active
            ? {
                point: item.point,
                handleOut: [event.coordinate[0] ?? 0, event.coordinate[1] ?? 0] as [
                  number,
                  number
                ],
                handleIn: [
                  2 * item.point[0] - (event.coordinate[0] ?? 0),
                  2 * item.point[1] - (event.coordinate[1] ?? 0)
                ] as [number, number]
              }
            : item
        );
        bezierNodesRef.current = next;
        updateDraftPreview();
        return;
      }
      if (!customPointerActiveRef.current) {
        return;
      }
      if (toolValue === 'polygon-select' || toolValue === 'polyline') {
        return;
      }
      const points = draftPointsRef.current;
      if (points.length === 0) {
        return;
      }
      const last = points[points.length - 1]!;
      if (distanceSquared(last, event.coordinate) < 4) {
        return;
      }
      draftPointsRef.current = [...points, event.coordinate];
      updateDraftPreview();
    },
    [updateDraftPreview]
  );
  handleCustomMoveRef.current = handleCustomMove;

  const handleCustomUp = useCallback(
    (event: MapBrowserEvent) => {
      if (spaceHeldRef.current) {
        return;
      }
      const toolValue = toolRef.current;
      if (!CUSTOM_TOOLS.has(toolValue) || !customPointerActiveRef.current) {
        return;
      }
      if (toolValue === 'bezier') {
        bezierDraggingRef.current = false;
        customPointerActiveRef.current = false;
        return;
      }
      customPointerActiveRef.current = false;
      if (toolValue === 'polygon-select') {
        const down = pointerDownRef.current;
        if (
          down &&
          distanceSquared(down.pixel, event.pixel) > 9 &&
          draftPointsRef.current.length > 0
        ) {
          draftPointsRef.current = draftPointsRef.current.slice(0, -1);
          updateDraftPreview();
        }
        return;
      }
      if (toolValue === 'lasso') {
        finalizeLasso(event.originalEvent.shiftKey);
      } else if (toolValue === 'select-brush') {
        finalizeBrush(event.originalEvent.shiftKey);
      }
    },
    [finalizeBrush, finalizeLasso, updateDraftPreview]
  );
  handleCustomUpRef.current = handleCustomUp;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const width = detail.extent.width;
    const height = detail.extent.height;
    if (!(width > 0) || !(height > 0)) {
      return;
    }
    setMapReady(false);
    layerRefs.current.clear();
    const projection = new Projection({
      code: `worlder-map-${detail.id}`,
      units: 'pixels',
      extent: [0, 0, width, height]
    });
    const view = new View({
      projection,
      center: [width / 2, height / 2],
      resolution: Math.max(width, height) / 768,
      minZoom: detail.zoom.min,
      maxZoom: detail.zoom.max,
      constrainResolution: false,
      enableRotation: false
    });
    viewRef.current = view;
    const layers: Array<ImageLayer<ImageStatic> | VectorLayer<VectorSource>> = [];

    if (detail.imagePath && detail.image) {
      const transform = detail.image.transform;
      const imageMinX = transform.offsetX;
      const imageMaxX = transform.offsetX + detail.image.width * transform.scaleX;
      const imageMinModelY = transform.offsetY;
      const imageMaxModelY = transform.offsetY + detail.image.height * transform.scaleY;
      const imageExtent = [
        imageMinX,
        height - imageMaxModelY,
        imageMaxX,
        height - imageMinModelY
      ];
      const imageSource = new ImageStatic({
        url: assetUrl(detail.imagePath),
        projection,
        imageExtent
      });
      const imageLayer = new ImageLayer({ source: imageSource, zIndex: 0 });
      layers.push(imageLayer);
    }

    for (const [index, layer] of detail.layers.entries()) {
      const source = new VectorSource();
      for (const feature of layer.features) {
        source.addFeature(toOlFeature(feature, layer.id, height));
      }
      const isPointLayer = layer.id === 'cities' || layer.id === 'landmarks';
      const vectorLayer = new VectorLayer({
        source,
        visible: layer.visible,
        declutter: true,
        style: (feature) => styleForFeature(feature as Feature, view),
        zIndex: isPointLayer ? 100 + index : 10 + index
      });
      layerRefs.current.set(layer.id, {
        layer: vectorLayer,
        source,
        config: layer
      });
      layers.push(vectorLayer);
    }

    const map = new OlMap({
      target: container,
      layers,
      controls: [],
      interactions: defaultInteractions({
        altShiftDragRotate: false,
        pinchRotate: false,
        doubleClickZoom: true,
        keyboard: false
      }),
      view
    });
    mapRef.current = map;

    const draftSource = new VectorSource();
    const draftLayer = new VectorLayer({
      source: draftSource,
      declutter: false,
      style: (feature) => draftStyle(feature as Feature),
      zIndex: 500
    });
    map.addLayer(draftLayer);
    draftSourceRef.current = draftSource;

    const selectedFeatures = new Collection<Feature>();
    selectedFeaturesRef.current = selectedFeatures;
    const modify = new Modify({
      features: selectedFeatures,
      pixelTolerance: 8
    });
    modify.setActive(false);
    modify.on('modifystart', () => {
      pushHistoryRef.current();
    });
    modify.on('modifyend', () => {
      const collection = selectedFeaturesRef.current;
      const features = collection ? [...collection.getArray()] : [];
      const dirtyLayers = new Set<string>();
      for (const feature of features) {
        const layerId = String(feature.get('__layerId') ?? '');
        dirtyLayers.add(layerId);
      }
      for (const layerId of dirtyLayers) {
        markDirtyRef.current(layerId);
      }
      if (features.length === 1 && features[0]) {
        setSelected(selectionFromFeature(features[0]));
      }
    });
    map.addInteraction(modify);
    modifyRef.current = modify;

    const fit = () => {
      const size = map.getSize();
      if (!size || size[0] === 0 || size[1] === 0) {
        return;
      }
      view.fit([0, 0, width, height], {
        padding: [24, 24, 24, 24],
        duration: 0
      });
    };
    const raf = window.requestAnimationFrame(fit);
    const observer = new ResizeObserver(() => {
      map.updateSize();
      map.render();
    });
    observer.observe(container.parentElement ?? container);

    (map.on as unknown as (
      type: 'pointerdown',
      listener: (event: MapBrowserEvent) => void
    ) => void)('pointerdown', (event) => {
      pointerDownRef.current = { pixel: event.pixel, time: Date.now() };
      handleCustomDownRef.current(event);
    });
    (map.on as unknown as (
      type: 'pointerup',
      listener: (event: MapBrowserEvent) => void
    ) => void)('pointerup', (event) => {
      handleCustomUpRef.current(event);
    });
    (map.on as unknown as (
      type: 'click',
      listener: (event: MapBrowserEvent) => void
    ) => void)('click', (event) => {
      handleClickRef.current({
        pixel: event.pixel,
        coordinate: event.coordinate,
        shiftKey: event.originalEvent.shiftKey
      });
    });
    map.on('pointermove', (event) => {
      handleCustomMoveRef.current(event);
      const viewport = map.getViewport();
      const currentTool = toolRef.current;
      const hovering = Boolean(findFeatureAtPixel(event.pixel));
      if (viewport) {
        if (spaceHeldRef.current) {
          viewport.style.cursor = 'grab';
        } else if (currentTool === 'select') {
          viewport.style.cursor = hovering ? 'pointer' : 'default';
        } else if (currentTool === 'pan') {
          viewport.style.cursor = hovering ? 'pointer' : '';
        } else {
          viewport.style.cursor = 'crosshair';
        }
      }
      const coordinate = map.getCoordinateFromPixel(event.pixel);
      if (coordinate) {
        setCursorInfo(
          `${Math.round(coordinate[0] ?? 0)}, ${Math.round(height - (coordinate[1] ?? 0))}`
        );
      }
    });
    map.on('moveend', () => {
      updateCardPositionRef.current();
    });
    map.on('change:size', () => {
      updateCardPositionRef.current();
    });
    const onWindowResize = () => {
      map.updateSize();
      map.render();
    };
    window.addEventListener('resize', onWindowResize);
    view.on('change:resolution', () => {
      updateCardPositionRef.current();
    });
    view.on('change:center', () => {
      updateCardPositionRef.current();
    });

    setMapReady(true);
    setMapGeneration((value) => value + 1);

    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('resize', onWindowResize);
      flushDirtyRef.current();
      map.setTarget(undefined);
      map.dispose();
      mapRef.current = null;
      viewRef.current = null;
      modifyRef.current = null;
      selectedFeaturesRef.current = null;
      selectedFeatureRef.current = null;
      selectedCountRef.current = 0;
      cardFeatureRef.current = null;
      layerRefs.current.clear();
      draftSourceRef.current = null;
      setMapReady(false);
      setSelected(null);
      setSelectedCount(0);
      setSelectedSummary([]);
      setCard(null);
    };
  }, [
    detail.id,
    detail.imagePath,
    detail.extent.width,
    detail.extent.height,
    detail.image?.path,
    detail.image?.width,
    detail.image?.height,
    detail.image?.transform.scaleX,
    detail.image?.transform.scaleY,
    detail.image?.transform.offsetX,
    detail.image?.transform.offsetY,
    detail.zoom.min,
    detail.zoom.max
  ]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) {
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      map.updateSize();
      map.render();
      updateCardPositionRef.current();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mapGeneration, mapReady, selected !== null]);

  useEffect(() => {
    for (const layer of detail.layers) {
      layerRefs.current.get(layer.id)?.layer.setVisible(layer.visible);
    }
  }, [detail.layers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) {
      return;
    }
    if (!LINE_DRAW_TOOLS.has(tool)) {
      drawRef.current = null;
      return;
    }
    const draw = new Draw({
      type: 'LineString',
      freehand: tool === 'freehand',
      maxPoints: tool === 'straight' ? 2 : undefined,
      style: new Style({
        stroke: new Stroke({
          color: 'rgba(10, 132, 255, 0.95)',
          width: 2,
          lineDash: [7, 5]
        })
      })
    });
    draw.on('drawstart', () => {
      pushHistoryRef.current();
      selectFeatures([]);
      closeCardRef.current();
    });
    draw.on('drawend', (event) => {
      commitLineFeature(event.feature as Feature);
    });
    map.addInteraction(draw);
    drawRef.current = draw;
    return () => {
      map.removeInteraction(draw);
      if (drawRef.current === draw) {
        drawRef.current = null;
      }
    };
  }, [commitLineFeature, mapGeneration, mapReady, selectFeatures, tool]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) {
      return;
    }
    const disableDoubleClick = LINE_DRAW_TOOLS.has(tool) || CUSTOM_TOOLS.has(tool);
    for (const interaction of map.getInteractions().getArray()) {
      if (interaction instanceof DragPan) {
        interaction.setActive(tool === 'pan' || spaceHeld);
      }
      if (interaction instanceof DoubleClickZoom) {
        interaction.setActive(!disableDoubleClick && !spaceHeld);
      }
    }
  }, [mapGeneration, mapReady, spaceHeld, tool]);

  useEffect(() => {
    drawRef.current?.setActive(!spaceHeld);
    modifyRef.current?.setActive(
      !spaceHeld && tool === 'select' && selectedCountRef.current > 0
    );
  }, [mapGeneration, spaceHeld, tool]);

  useEffect(() => {
    modifyRef.current?.setActive(tool === 'select' && selectedCountRef.current > 0);
    if (tool === 'pan' && selectedCountRef.current > 0) {
      selectFeature(null);
    }
    if (tool !== 'pan') {
      closeCardRef.current();
    }
    cancelDraftRef.current();
  }, [selectFeature, tool]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        if (!spaceHeldRef.current) {
          spaceHeldRef.current = true;
          setSpaceHeld(true);
        }
        return;
      }
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          redoRef.current.length > 0 && applySnapshotRef.current(redoRef.current.pop() as MapSnapshotState, true);
        } else {
          undoRef.current();
        }
        return;
      }
      if (event.key === 'Enter') {
        if (
          LINE_DRAW_TOOLS.has(toolRef.current) ||
          CUSTOM_TOOLS.has(toolRef.current)
        ) {
          event.preventDefault();
          finishDraftRef.current();
        }
        return;
      }
      if (event.key === 'Escape') {
        if (searchOpen) {
          setSearchOpen(false);
          setSearchQuery('');
          return;
        }
        const hasDraft =
          draftPointsRef.current.length > 0 || bezierNodesRef.current.length > 0;
        if (hasDraft) {
          cancelDraftRef.current();
          return;
        }
        if (drawRef.current) {
          drawRef.current.abortDrawing();
          setTool('select');
        } else if (selectedCountRef.current > 0) {
          selectFeature(null);
        } else {
          closeCardRef.current();
        }
        return;
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selectedCountRef.current > 0
      ) {
        event.preventDefault();
        deleteSelectedRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        spaceHeldRef.current = false;
        setSpaceHeld(false);
      }
    };
    const onBlur = () => {
      spaceHeldRef.current = false;
      setSpaceHeld(false);
    };
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [searchOpen, selectFeature, setTool]);

  const undo = useCallback(() => {
    const previous = historyRef.current.pop();
    if (!previous) {
      return;
    }
    const current = new Map<string, MapFeature[]>();
    for (const [id, ref] of layerRefs.current) {
      current.set(id, serializeSource(ref.source, extentRef.current.height));
    }
    redoRef.current.push({ layers: current });
    applySnapshot(previous, false);
    setUndoCount(historyRef.current.length);
    setRedoCount(redoRef.current.length);
  }, []);

  const redo = useCallback(() => {
    const next = redoRef.current.pop();
    if (!next) {
      return;
    }
    const current = new Map<string, MapFeature[]>();
    for (const [id, ref] of layerRefs.current) {
      current.set(id, serializeSource(ref.source, extentRef.current.height));
    }
    historyRef.current.push({ layers: current });
    applySnapshot(next, false);
    setUndoCount(historyRef.current.length);
    setRedoCount(redoRef.current.length);
  }, []);

  const applySnapshot = useCallback((snapshot: MapSnapshotState, fromRedo: boolean) => {
    closeCardRef.current();
    selectFeature(null);
    const height = extentRef.current.height;
    for (const [id, ref] of layerRefs.current) {
      ref.source.clear();
      for (const feature of snapshot.layers.get(id) ?? []) {
        ref.source.addFeature(toOlFeature(feature, id, height));
      }
      markDirtyRef.current(id);
    }
    if (fromRedo) {
      historyRef.current = historyRef.current.slice(-40);
    }
  }, [selectFeature]);

  const undoRef = useRef(undo);
  undoRef.current = undo;
  const applySnapshotRef = useRef(applySnapshot);
  applySnapshotRef.current = applySnapshot;

  const deleteSelected = useCallback(() => {
    const collection = selectedFeaturesRef.current;
    const features = collection ? [...collection.getArray()] : [];
    if (features.length === 0) {
      return;
    }
    pushHistoryRef.current();
    const dirtyLayers = new Set<string>();
    for (const feature of features) {
      const layerId = String(feature.get('__layerId') ?? '');
      layerRefs.current.get(layerId)?.source.removeFeature(feature);
      dirtyLayers.add(layerId);
      if (cardFeatureRef.current === feature) {
        closeCardRef.current();
      }
    }
    collection?.clear();
    selectedFeatureRef.current = null;
    selectedCountRef.current = 0;
    setSelected(null);
    setSelectedCount(0);
    setSelectedSummary([]);
    modifyRef.current?.setActive(false);
    for (const layerId of dirtyLayers) {
      markDirtyRef.current(layerId);
    }
  }, []);
  const deleteSelectedRef = useRef(deleteSelected);
  deleteSelectedRef.current = deleteSelected;

  const deleteInspectedFeature = useCallback(() => {
    const feature = selectedFeatureRef.current;
    const collection = selectedFeaturesRef.current;
    const count = collection?.getLength() ?? 0;
    if (!feature || count <= 1) {
      deleteSelectedRef.current();
      return;
    }
    pushHistoryRef.current();
    if (cardFeatureRef.current === feature) {
      closeCardRef.current();
    }
    const layerId = String(feature.get('__layerId') ?? '');
    feature.set('__selected', false, true);
    layerRefs.current.get(layerId)?.source.removeFeature(feature);
    markDirtyRef.current(layerId);
    collection?.remove(feature);
    const remaining = collection ? [...collection.getArray()] : [];
    selectedCountRef.current = remaining.length;
    setSelectedCount(remaining.length);
    setSelectedSummary(
      remaining.map((item) => ({
        id: String(item.getId() ?? ''),
        name: String(item.get('name') ?? ''),
        kind: String(item.get('kind') ?? '')
      }))
    );
    selectedFeatureRef.current = remaining[0] ?? null;
    selectionHistoryRef.current = false;
    setSelected(
      remaining.length === 1 && remaining[0]
        ? selectionFromFeature(remaining[0])
        : null
    );
    modifyRef.current?.setActive(toolRef.current === 'select' && remaining.length > 0);
  }, []);

  const updateSelected = useCallback(
    (patch: MapSelectionPatch) => {
      const feature = selectedFeatureRef.current;
      if (!feature) {
        return;
      }
      if (!selectionHistoryRef.current) {
        pushHistoryRef.current();
        selectionHistoryRef.current = true;
      }
      const currentLayerId = String(feature.get('__layerId') ?? '');
      if (patch.kind) {
        const definition = mapKindDefinition(patch.kind);
        if (definition.kind !== 'basic-line' && patch.color === undefined) {
          feature.unset('color');
        }
        const currentLineStyle = mapLineStyleDefinition(feature.get('lineStyle'));
        if (
          currentLineStyle?.kinds &&
          !currentLineStyle.kinds.includes(definition.kind)
        ) {
          feature.set('lineStyle', '');
        }
        const geometryType = feature.getGeometry()?.getType();
        const category =
          geometryType === 'Point' || geometryType === 'MultiPoint'
            ? 'point'
            : geometryType === 'Polygon' || geometryType === 'MultiPolygon'
              ? 'polygon'
              : 'line';
        if (category === 'line') {
          lastLineKindRef.current = definition.kind;
        } else if (category === 'point') {
          lastPointKindRef.current = definition.kind;
        } else {
          lastAreaKindRef.current = definition.kind;
        }
        const currentName = String(feature.get('name') ?? '');
        const autoName =
          !currentName ||
          /^新(道路|铁路|航线|基础线条|等高线|海岸线|河流|国界|城市|地标|区域|线条)$/.test(
            currentName
          );
        if (definition.layer !== currentLayerId) {
          const from = layerRefs.current.get(currentLayerId);
          const target = layerRefs.current.get(definition.layer);
          if (from && target) {
            from.source.removeFeature(feature);
            target.source.addFeature(feature);
            feature.set('__layerId', definition.layer);
            from.source.changed();
            target.source.changed();
            markDirtyRef.current(currentLayerId);
            markDirtyRef.current(definition.layer);
          }
        }
        feature.set('kind', definition.kind);
        if (!definition.classes.includes(String(feature.get('class') ?? ''))) {
          feature.set('class', definition.defaultClass);
        }
        if (autoName && patch.name === undefined) {
          feature.set('name', `新${definition.label}`);
        }
      }
      if (patch.className !== undefined) {
        feature.set('class', patch.className);
      }
      if (patch.name !== undefined) {
        feature.set('name', patch.name);
      }
      if (patch.doc !== undefined) {
        feature.set('doc', patch.doc);
      }
      if (patch.icon !== undefined) {
        feature.set('icon', patch.icon);
      }
      if (patch.iconColor !== undefined) {
        feature.set('iconColor', normalizeLandmarkIconColor(patch.iconColor));
      }
      if (patch.lineStyle !== undefined) {
        feature.set('lineStyle', mapLineStyleDefinition(patch.lineStyle)?.id ?? '');
      }
      if (patch.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(patch.color)) {
        feature.set('color', patch.color);
      }
      if (
        patch.labelOffset !== undefined ||
        patch.labelMinZoom !== undefined ||
        patch.labelPriority !== undefined ||
        patch.labelLod !== undefined
      ) {
        const current =
          feature.get('label') &&
          typeof feature.get('label') === 'object' &&
          !Array.isArray(feature.get('label'))
            ? { ...(feature.get('label') as Record<string, unknown>) }
            : {};
        if (patch.labelOffset) {
          current.offset = patch.labelOffset;
        }
        if (patch.labelMinZoom !== undefined) {
          current.minZoom = patch.labelMinZoom;
        }
        if (patch.labelPriority !== undefined) {
          current.priority = patch.labelPriority;
        }
        if (patch.labelLod !== undefined) {
          current.lod = patch.labelLod;
        }
        feature.set('label', current);
      }
      if (patch.subMaps !== undefined) {
        feature.set('subMaps', patch.subMaps);
      }
      const layerId = String(feature.get('__layerId') ?? '');
      layerRefs.current.get(layerId)?.source.changed();
      markDirtyRef.current(layerId);
      setSelected(selectionFromFeature(feature));
      const featureId = String(feature.getId() ?? '');
      setSelectedSummary((previous) =>
        previous.map((item) =>
          item.id === featureId
            ? {
                ...item,
                name: String(feature.get('name') ?? ''),
                kind: String(feature.get('kind') ?? '')
              }
            : item
        )
      );
      if (cardFeatureRef.current === feature) {
        setCard(selectionFromFeature(feature));
      }
    },
    []
  );

  const focusSelected = useCallback(() => {
    const collection = selectedFeaturesRef.current;
    const features = collection ? [...collection.getArray()] : [];
    const map = mapRef.current;
    const view = viewRef.current;
    if (features.length === 0 || !map || !view) {
      return;
    }
    if (features.length === 1) {
      const geometry = features[0]!.getGeometry();
      if (!geometry) {
        return;
      }
      const extent = geometry.getExtent();
      const center: number[] = [
        ((extent[0] ?? 0) + (extent[2] ?? 0)) / 2,
        ((extent[1] ?? 0) + (extent[3] ?? 0)) / 2
      ];
      view.animate({
        center,
        resolution: Math.min(view.getResolution() ?? 1, 0.55),
        duration: 260
      });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const feature of features) {
      const extent = feature.getGeometry()?.getExtent();
      if (!extent) {
        continue;
      }
      minX = Math.min(minX, extent[0] ?? minX);
      minY = Math.min(minY, extent[1] ?? minY);
      maxX = Math.max(maxX, extent[2] ?? maxX);
      maxY = Math.max(maxY, extent[3] ?? maxY);
    }
    if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
      return;
    }
    view.fit([minX, minY, maxX, maxY], {
      padding: [80, 80, 80, 80],
      duration: 260,
      maxZoom: view.getZoom() ?? 8
    });
  }, []);

  const focusInspectedFeature = useCallback(() => {
    const feature = selectedFeatureRef.current;
    const view = viewRef.current;
    if (!feature || !view) {
      return;
    }
    const extent = feature.getGeometry()?.getExtent();
    if (!extent) {
      return;
    }
    const center: number[] = [
      ((extent[0] ?? 0) + (extent[2] ?? 0)) / 2,
      ((extent[1] ?? 0) + (extent[3] ?? 0)) / 2
    ];
    view.animate({
      center,
      resolution: Math.min(view.getResolution() ?? 1, 0.55),
      duration: 260
    });
  }, []);

  const pickDoc = useCallback(() => {
    setDocPickerOpen(true);
  }, []);

  useEffect(() => {
    const doc = card?.doc;
    if (!doc) {
      setDocSummary('');
      return;
    }
    let alive = true;
    void window.worlder
      .readFile(doc)
      .then((result) => {
        if (!alive) {
          return;
        }
        if (result.kind !== 'text' || !result.content) {
          setDocSummary('');
          return;
        }
        const frontmatter = parseFrontmatter(result.content);
        const summary = asString(frontmatter.data?.summary);
        const fallback = frontmatter.body
          .split(/\r?\n/)
          .map((line) => line.trim())
          .find((line) => line.length > 0 && !line.startsWith('#'));
        setDocSummary(summary || fallback || '');
      })
      .catch(() => {
        if (alive) {
          setDocSummary('');
        }
      });
    return () => {
      alive = false;
    };
  }, [card?.doc]);

  useEffect(() => {
    if (dirtyTick === 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      void saveDirtyLayers();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [dirtyTick, saveDirtyLayers]);

  const resetView = useCallback(() => {
    const map = mapRef.current;
    const view = viewRef.current;
    if (!map || !view) {
      return;
    }
    view.fit([0, 0, detail.extent.width, detail.extent.height], {
      padding: [24, 24, 24, 24],
      duration: 220
    });
  }, [detail.extent.height, detail.extent.width]);

  const zoomBy = useCallback((factor: number) => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    const resolution = view.getResolution();
    if (!resolution) {
      return;
    }
    view.animate({ resolution: resolution * factor, duration: 150 });
  }, []);

  const subMapCards = useMemo(() => {
    if (!card) {
      return [];
    }
    const ids = new Set(card.subMaps.map((item) => item.mapId));
    return maps.filter((map) => ids.has(map.id));
  }, [card, maps]);

  const searchResults = useMemo(() => {
    const query = searchQuery.trim();
    if (!query || !mapReady) {
      return [];
    }
    const results: Array<{
      feature: Feature;
      layerId: string;
      label: string;
      kind: string;
    }> = [];
    for (const [layerId, ref] of layerRefs.current) {
      for (const item of ref.source.getFeatures()) {
        const feature = item as Feature;
        const model = fromOlFeature(feature, extentRef.current.height);
        if (!model || !mapFeatureMatchesQuery(model, query)) {
          continue;
        }
        results.push({
          feature,
          layerId,
          label: mapFeatureLabel(model),
          kind: mapKindLabel(
            typeof model.properties.kind === 'string'
              ? model.properties.kind
              : 'landmark'
          )
        });
        if (results.length >= 30) {
          return results;
        }
      }
    }
    return results;
  }, [dirtyTick, mapGeneration, mapReady, searchQuery]);

  const focusSearchResult = useCallback(
    (feature: Feature) => {
      const geometry = feature.getGeometry();
      const view = viewRef.current;
      if (!geometry || !view) {
        return;
      }
      const extent = geometry.getExtent();
      const center: number[] = [
        ((extent[0] ?? 0) + (extent[2] ?? 0)) / 2,
        ((extent[1] ?? 0) + (extent[3] ?? 0)) / 2
      ];
      selectFeature(feature);
      setTool('select');
      setSearchOpen(false);
      setSearchQuery('');
      view.animate({
        center,
        resolution: Math.min(view.getResolution() ?? 1, 0.5),
        duration: 260
      });
    },
    [selectFeature, setTool]
  );

  const dirtyLabel = dirtyCount > 0 ? '未保存' : saving ? '保存中' : updatedAt ? '已保存' : '自动保存';

  return (
    <div className={`map-workspace${selected || selectedCount > 1 ? ' has-inspector' : ''}`}>
      <div className="map-stage">
        <div className="map-toolbar">
          {TOOL_GROUPS.map((group, index) => (
            <div className="map-tool-group" key={index}>
              {index > 0 && <span className="map-toolbar-separator" />}
              {group.map((definition) => {
                const Icon = definition.icon;
                return (
                  <button
                    type="button"
                    className={`map-tool${tool === definition.tool ? ' active' : ''}`}
                    title={definition.label}
                    key={definition.tool}
                    onClick={() => setTool(definition.tool)}
                  >
                    <Icon size={15} />
                  </button>
                );
              })}
            </div>
          ))}
          <span className="map-toolbar-separator" />
          <div className="map-selection-mode" title="选区工具的行为">
            <button
              type="button"
              className={selectionMode === 'select' ? 'active' : ''}
              onClick={() => setSelectionMode('select')}
            >
              选择
            </button>
            <button
              type="button"
              className={selectionMode === 'create' ? 'active' : ''}
              onClick={() => setSelectionMode('create')}
            >
              新增
            </button>
          </div>
          <span className="map-toolbar-separator" />
          <div className="map-tool-group">
            <button
              type="button"
              className="map-tool"
              title="撤销 (Ctrl+Z)"
              disabled={undoCount === 0}
              onClick={undo}
            >
              <Undo2 size={15} />
            </button>
            <button
              type="button"
              className="map-tool"
              title="重做 (Ctrl+Shift+Z)"
              disabled={redoCount === 0}
              onClick={redo}
            >
              <Redo2 size={15} />
            </button>
            <button
              type="button"
              className="map-tool danger"
              title="删除选中的要素"
              disabled={selectedCount === 0}
              onClick={deleteSelected}
            >
              <Trash2 size={15} />
            </button>
          </div>
          <div className="map-tool-group">
            <button
              type="button"
              className={`map-tool${searchOpen ? ' active' : ''}`}
              title="搜索要素"
              onClick={() => setSearchOpen((value) => !value)}
            >
              <Search size={15} />
            </button>
          </div>
          <span className="map-toolbar-spacer" />
          {!detail.imagePath && <span className="map-stage-warning">底图缺失</span>}
          <span className={`map-save-state${dirtyCount > 0 ? ' dirty' : ''}`}>
            {dirtyLabel}
          </span>
          <button type="button" className="map-tool" title="刷新地图" onClick={onRefresh}>
            <RefreshCw size={14} />
          </button>
          <span className="map-toolbar-hint">
            {DRAFT_HINT[tool] ??
              (tool === 'select'
                ? '点击选择, Shift 多选, 拖动顶点'
                : tool === 'pan'
                  ? '拖动平移, 点击地标'
                  : '单击放置')}
          </span>
        </div>

        <div className="map-canvas-wrap">
          <div ref={containerRef} className="map-canvas" />
          <div className="map-zoom">
            <button type="button" className="map-zoom-button" title="放大" onClick={() => zoomBy(0.7)}>
              <ZoomIn size={15} />
            </button>
            <button type="button" className="map-zoom-button" title="缩小" onClick={() => zoomBy(1.4)}>
              <ZoomOut size={15} />
            </button>
            <button type="button" className="map-zoom-button" title="显示整张地图" onClick={resetView}>
              <Maximize size={15} />
            </button>
          </div>
          {cursorInfo && <span className="map-cursor-info">{cursorInfo}</span>}

          {searchOpen && (
            <div className="map-search-panel">
              <div className="map-search-head">
                <Search size={13} />
                <input
                  className="map-search-input"
                  value={searchQuery}
                  autoFocus
                  placeholder="搜索名称, 类型或关联文档"
                  onChange={(event) => setSearchQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      setSearchOpen(false);
                      setSearchQuery('');
                    }
                  }}
                />
                <button
                  type="button"
                  className="map-search-close"
                  title="关闭搜索"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                >
                  <X size={12} />
                </button>
              </div>
              {searchQuery.trim() && (
                <div className="map-search-results">
                  {searchResults.length === 0 ? (
                    <div className="map-search-empty">没有匹配的要素</div>
                  ) : (
                    searchResults.map((item) => (
                      <button
                        type="button"
                        className="map-search-result"
                        key={`${item.layerId}-${String(item.feature.getId() ?? item.label)}`}
                        onClick={() => focusSearchResult(item.feature)}
                      >
                        <span className="map-search-result-name">{item.label}</span>
                        <span className="map-search-result-kind">{item.kind}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {card && (
            <div
              className="map-feature-card"
              style={{ left: cardPosition.x, top: cardPosition.y }}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <div className="map-feature-card-head">
                <span className="map-feature-card-kind">
                  {mapKindLabel(card.kind)} · {mapClassLabel(card.kind, card.className)}
                </span>
                <button
                  type="button"
                  className="icon-button"
                  title="关闭卡片"
                  onClick={() => closeCardRef.current()}
                >
                  <span className="map-feature-close">
                    <X size={13} />
                  </span>
                </button>
              </div>
              <h3>{card.name || `未命名${mapKindLabel(card.kind)}`}</h3>
              {docSummary && <p>{docSummary}</p>}
              {card.doc && (
                <button
                  type="button"
                  className="map-feature-doc"
                  title={card.doc}
                  onClick={() => onOpenDoc(card.doc)}
                >
                  <ExternalLink size={12} />
                  打开关联文档
                </button>
              )}
              {subMapCards.length > 0 && (
                <div className="map-feature-submaps">
                  {subMapCards.map((map) => (
                    <button
                      type="button"
                      className="map-feature-submap"
                      key={map.id}
                      onClick={() => onOpenMap(map.slug)}
                    >
                      <span className="map-feature-submap-image">
                        {map.imagePath ? (
                          <img src={assetUrl(map.imagePath)} alt="" draggable={false} />
                        ) : (
                          <MapIcon size={14} />
                        )}
                      </span>
                      <span>{map.title}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="map-feature-card-actions">
                <button
                  type="button"
                  className="button small"
                  onClick={() => {
                    const feature = cardFeatureRef.current;
                    if (!feature) {
                      return;
                    }
                    const geometry = feature.getGeometry();
                    const view = viewRef.current;
                    if (!geometry || !view) {
                      return;
                    }
                    const extent = geometry.getExtent();
                    view.animate({
                      center: [
                        ((extent[0] ?? 0) + (extent[2] ?? 0)) / 2,
                        ((extent[1] ?? 0) + (extent[3] ?? 0)) / 2
                      ],
                      resolution: Math.min(view.getResolution() ?? 1, 0.55),
                      duration: 260
                    });
                  }}
                >
                  <Crosshair size={12} />
                  聚焦
                </button>
                <button
                  type="button"
                  className="button small"
                  onClick={() => {
                    const feature = cardFeatureRef.current;
                    if (feature) {
                      selectFeature(feature);
                      closeCardRef.current();
                    }
                  }}
                >
                  编辑属性
                </button>
              </div>
            </div>
          )}

          {!mapReady && (
            <div className="map-canvas-loading">
              <span className="spinner" />
              <span>正在载入地图</span>
            </div>
          )}
        </div>
      </div>

      {selected && (
        <MapInspector
          selection={selected}
          maps={maps}
          currentMapId={detail.id}
          notes={detail.notes ?? { point: '', line: '', polygon: '' }}
          onUpdate={updateSelected}
          onUpdateNotes={updateNotes}
          onPickDoc={pickDoc}
          onOpenDoc={onOpenDoc}
          onOpenMap={onOpenMap}
          onFocus={selectedCount > 1 ? focusInspectedFeature : focusSelected}
          onDelete={selectedCount > 1 ? deleteInspectedFeature : deleteSelected}
          onBack={selectedCount > 1 ? backToMultiSelect : undefined}
          onClose={() => selectFeature(null)}
        />
      )}

      {!selected && selectedCount > 1 && (
        <aside className="map-inspector map-multi-inspector">
          <div className="map-inspector-head">
            <span className="map-inspector-title">多选</span>
            <button
              type="button"
              className="icon-button"
              title="取消选择"
              onClick={() => selectFeature(null)}
            >
              <X size={14} />
            </button>
          </div>
          <div className="map-multi-body">
            <div className="map-multi-count">{selectedCount}</div>
            <p>已选择 {selectedCount} 个要素。双击列表查看属性, 按住 Shift 可以继续加选。</p>
            {selectedSummary.length > 0 && (
              <ul className="map-multi-list">
                {selectedSummary.map((item, index) => (
                  <li key={`${item.id}:${index}`}>
                    <button
                      type="button"
                      className="map-multi-item"
                      title="双击查看属性"
                      onDoubleClick={() => inspectSelectedFeature(item.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          inspectSelectedFeature(item.id);
                        }
                      }}
                    >
                      <span>{item.name || '未命名'}</span>
                      <small>{mapKindLabel(item.kind)}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="map-inspector-actions">
            <button type="button" className="button" onClick={focusSelected}>
              <Crosshair size={13} />
              查看全部
            </button>
            <button type="button" className="button danger" onClick={deleteSelected}>
              <Trash2 size={13} />
              删除
            </button>
          </div>
        </aside>
      )}

      <DocumentPickerDialog
        open={docPickerOpen}
        sections={sections}
        currentPath={selected?.doc ?? ''}
        onSelect={(path) => updateSelected({ doc: path })}
        onClear={() => updateSelected({ doc: '' })}
        onClose={() => setDocPickerOpen(false)}
      />
    </div>
  );
}