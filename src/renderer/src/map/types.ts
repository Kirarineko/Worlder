import type { MapGeometryType, MapLineLodMode } from '@shared/types';
import type { MapSubMapLink } from '@shared/maps';

export type MapTool =
  | 'select'
  | 'pan'
  | 'point'
  | 'straight'
  | 'freehand'
  | 'bezier'
  | 'polyline'
  | 'lasso'
  | 'select-brush'
  | 'polygon-select';

export interface MapSelection {
  layerId: string;
  id: string;
  kind: string;
  className: string;
  name: string;
  doc: string;
  icon: string;
  iconColor: string;
  lineStyle: string;
  labelOffset: [number, number];
  labelMinZoom: number;
  labelPriority: number;
  labelLod: MapLineLodMode;
  color: string;
  subMaps: MapSubMapLink[];
  geometryType: MapGeometryType;
}

export interface MapSelectionPatch {
  name?: string;
  kind?: string;
  className?: string;
  doc?: string;
  icon?: string;
  iconColor?: string;
  lineStyle?: string;
  labelOffset?: [number, number];
  labelMinZoom?: number;
  labelPriority?: number;
  labelLod?: MapLineLodMode;
  color?: string;
  subMaps?: MapSubMapLink[];
}