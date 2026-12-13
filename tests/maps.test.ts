import Point from 'ol/geom/Point';
import LineString from 'ol/geom/LineString';
import Polygon from 'ol/geom/Polygon';
import { geometryIntersectsSelection, bufferPolyline } from '../src/renderer/src/map/selection';
import {
  landmarkIconDataUrl,
  landmarkIconMarkup,
  landmarkIconName,
  LANDMARK_ICON_CACHE_LIMIT,
  normalizeLandmarkIconColor
} from '../src/renderer/src/map/icons';
import { describe, expect, it, vi } from 'vitest';
import {
  MAP_KINDS,
  MAP_LINE_STYLES,
  emptyFeatureCollection,
  mapClassLabel,
  mapFeatureClassMinZoom,
  mapFeatureCounts,
  mapFeatureDocPath,
  mapFeatureLabel,
  mapFeatureLabelConfig,
  mapFeatureLineLodMode,
  mapFeatureMatchesQuery,
  mapFeaturePoint,
  mapFeaturePointLodMode,
  mapFeatureSubMaps,
  mapKindsForGeometry,
  mapLineStyleDefinition,
  mapLineStylesForKind,
  mapRoadClassColor,
  newMapFeature,
  sortMapFeatures
} from '../src/shared/maps';
import { readImageDimensions } from '../src/main/image-size';
import type { MapFeature } from '../src/shared/types';

function pointFeature(
  name: string,
  kind = 'city',
  properties: Record<string, unknown> = {}
): MapFeature {
  return {
    type: 'Feature',
    id: `feature_${name}`,
    geometry: { type: 'Point', coordinates: [120, 80] },
    properties: { kind, name, ...properties }
  };
}

describe('map helpers', () => {
  it('evicts older icons while keeping recently used colors cached', () => {
    const encode = vi.spyOn(globalThis, 'encodeURIComponent');
    try {
      for (let index = 0; index < LANDMARK_ICON_CACHE_LIMIT; index += 1) {
        landmarkIconDataUrl('castle', `#${index.toString(16).padStart(6, '0')}`);
      }
      landmarkIconDataUrl('castle', '#000000');
      landmarkIconDataUrl('castle', '#fffff5');
      encode.mockClear();

      landmarkIconDataUrl('castle', '#000000');
      expect(encode).not.toHaveBeenCalled();
      landmarkIconDataUrl('castle', '#000001');
      expect(encode).toHaveBeenCalledTimes(1);
    } finally {
      encode.mockRestore();
    }
  });
  it('creates point features with stable ids and editable defaults', () => {
    const feature = newMapFeature('city', { type: 'Point', coordinates: [40, 50] });
    expect(feature.id).toMatch(/^map_/);
    expect(feature.properties).toMatchObject({ kind: 'city', class: 'city', name: '新城市' });
    expect(feature.geometry).toEqual({ type: 'Point', coordinates: [40, 50] });

    const other = newMapFeature('contour', { type: 'LineString', coordinates: [[0, 0], [10, 10]] });
    expect(other.properties.kind).toBe('contour');
    expect(MAP_KINDS.map((kind) => kind.kind)).toContain('landmark');
  });

  it('defines map line styles', () => {
    expect(MAP_LINE_STYLES.map((style) => style.label)).toEqual([
      '粗实线',
      '细实线',
      '虚线',
      '点划线',
      '双点划线',
      '点线',
      '双色交错'
    ]);
    expect(mapLineStyleDefinition('dashed')).toMatchObject({ width: 2 });
    expect(mapLineStyleDefinition('rail-two-tone')).toMatchObject({
      width: 2.4,
      kinds: ['rail']
    });
    expect(mapLineStyleDefinition('missing')).toBeNull();

    expect(mapLineStylesForKind('rail')[0]?.id).toBe('rail-two-tone');
    expect(mapLineStylesForKind('road').some((style) => style.id === 'rail-two-tone')).toBe(
      false
    );
    expect(mapRoadClassColor('highway')).toBe('#b8860b');
    expect(mapRoadClassColor('main')).toBe('#e3b341');
    expect(mapRoadClassColor('local')).toBe('#ffffff');
  });

  it('derives labels, points and class zoom limits', () => {
    const capital = pointFeature('银城', 'city', { class: 'capital' });
    expect(mapFeatureLabel(capital)).toBe('银城');
    expect(mapFeaturePoint(capital)).toEqual([120, 80]);
    expect(mapFeatureClassMinZoom(capital)).toBe(0);

    const village = pointFeature('小村', 'city', { class: 'village' });
    expect(mapFeatureClassMinZoom(village)).toBe(5);
    expect(mapClassLabel('city', 'village')).toBe('村庄');
    expect(mapClassLabel('road', 'main')).toBe('主干');

    const line = pointFeature('商路', 'road', { class: 'main' });
    line.geometry = {
      type: 'LineString',
      coordinates: [
        [0, 0],
        [100, 40],
        [200, 60]
      ]
    };
    expect(mapFeaturePoint(line)).toEqual([100, 30]);
  });

  it('keeps city dots and hides normal landmarks below their label zoom', () => {
    const village = pointFeature('小村', 'city', { class: 'village' });
    const ruin = pointFeature('遗迹', 'landmark', { class: 'ruin' });
    expect(mapFeaturePointLodMode(village, 0)).toBe('dot');
    expect(mapFeaturePointLodMode(ruin, 0)).toBe('hidden');
    expect(mapFeaturePointLodMode(ruin, 3)).toBe('full');

    const custom = pointFeature('自定义', 'city', { label: { minZoom: 6 } });
    expect(mapFeaturePointLodMode(custom, 5.9)).toBe('dot');
    expect(mapFeaturePointLodMode(custom, 6)).toBe('full');
  });

  it('applies hide and collapse modes to line LOD', () => {
    const road = pointFeature('主路', 'road', { class: 'main' });
    road.geometry = {
      type: 'LineString',
      coordinates: [
        [0, 0],
        [100, 40]
      ]
    };
    expect(mapFeatureLabelConfig(road).lod).toBe('hide');
    expect(mapFeatureLineLodMode(road, 0)).toBe('hide');
    expect(mapFeatureLineLodMode(road, 2)).toBe('full');

    const collapsed = pointFeature('细线', 'basic-line', {
      label: { minZoom: 3, lod: 'collapse' }
    });
    collapsed.geometry = {
      type: 'LineString',
      coordinates: [
        [0, 0],
        [100, 40]
      ]
    };
    expect(mapFeatureLineLodMode(collapsed, 2.9)).toBe('collapse');
    expect(mapFeatureLineLodMode(collapsed, 3)).toBe('full');
    expect(mapKindsForGeometry('line').map((kind) => kind.kind)).toContain('basic-line');
  });

  it('matches queries and rejects unsafe document paths', () => {
    const feature = pointFeature('银城', 'city', {
      doc: 'City/银城/基础档案.md',
      aliases: ['月牙城']
    });
    expect(mapFeatureMatchesQuery(feature, '银城')).toBe(true);
    expect(mapFeatureMatchesQuery(feature, '月牙城')).toBe(true);
    expect(mapFeatureMatchesQuery(feature, 'City/')).toBe(true);
    expect(mapFeatureMatchesQuery(feature, '不存在')).toBe(false);
    expect(mapFeatureDocPath(feature)).toBe('City/银城/基础档案.md');

    const unsafe = pointFeature('坏路径', 'landmark', { doc: '../secret.md' });
    expect(mapFeatureDocPath(unsafe)).toBeNull();
    const absolute = pointFeature('绝对路径', 'landmark', { doc: 'C:/secret.md' });
    expect(mapFeatureDocPath(absolute)).toBeNull();
  });

  it('keeps valid submaps and counts feature geometry', () => {
    const feature = pointFeature('银城', 'city', {
      subMaps: [
        { mapId: 'map_1', label: '城区' },
        { mapId: '', label: '无效' },
        { mapId: 'map_2' }
      ]
    });
    expect(mapFeatureSubMaps(feature)).toEqual([
      { mapId: 'map_1', label: '城区' },
      { mapId: 'map_2', label: '' }
    ]);

    const collection = emptyFeatureCollection([
      feature,
      pointFeature('王宫', 'landmark'),
      {
        type: 'Feature',
        id: 'line_1',
        geometry: { type: 'LineString', coordinates: [[0, 0], [10, 10]] },
        properties: { kind: 'road' }
      }
    ]);
    expect(mapFeatureCounts(collection.features)).toEqual({ total: 3, points: 2, lines: 1 });
    expect(sortMapFeatures(collection.features).map((item) => item.id)).toEqual([
      'feature_王宫',
      'feature_银城',
      'line_1'
    ]);
  });
});

describe('selection helpers', () => {
  const rectangle: Array<[number, number]> = [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100]
  ];

  it('selects points and lines inside a polygon', () => {
    expect(geometryIntersectsSelection(new Point([50, 50]), rectangle)).toBe(true);
    expect(geometryIntersectsSelection(new Point([150, 50]), rectangle)).toBe(false);
    expect(
      geometryIntersectsSelection(
        new LineString([
          [-20, 50],
          [120, 50]
        ]),
        rectangle
      )
    ).toBe(true);
    expect(
      geometryIntersectsSelection(
        new LineString([
          [120, 120],
          [140, 140]
        ]),
        rectangle
      )
    ).toBe(false);
  });

  it('selects polygons that overlap the selection', () => {
    const polygon = new Polygon([
      [
        [40, 40],
        [60, 40],
        [60, 60],
        [40, 60],
        [40, 40]
      ] as Array<[number, number]>
    ]);
    expect(geometryIntersectsSelection(polygon, rectangle)).toBe(true);
  });

  it('builds a buffer outline around a brush stroke', () => {
    const ring = bufferPolyline(
      [
        [0, 0],
        [100, 0]
      ],
      10
    );
    expect(ring.length).toBeGreaterThan(4);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
  });

  it('offers area kinds for polygon selection', () => {
    expect(mapKindsForGeometry('polygon').map((kind) => kind.kind)).toEqual([
      'region',
      'coastline',
      'border'
    ]);
  });
});

describe('landmark icons', () => {
  it('renders a colored svg and falls back to the default color', () => {
    const markup = landmarkIconMarkup('castle', '#ff453a');
    expect(markup).toContain('stroke="#ff453a"');
    expect(markup).toContain('<path');
    expect(landmarkIconName('castle')).toBe('Castle');
    expect(normalizeLandmarkIconColor('bad')).toBe('#64d2ff');
    expect(decodeURIComponent(landmarkIconDataUrl('castle', '#ff453a'))).toContain(
      'stroke="#ff453a"'
    );
  });
});

describe('image dimensions', () => {
  it('reads PNG dimensions', () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2ZQAAAABJRU5ErkJggg==',
      'base64'
    );
    expect(readImageDimensions(png)).toEqual({ width: 1, height: 1, format: 'png' });
  });

  it('reads GIF dimensions', () => {
    const gif = Buffer.alloc(16);
    gif.write('GIF89a', 0, 'ascii');
    gif.writeUInt16LE(320, 6);
    gif.writeUInt16LE(200, 8);
    expect(readImageDimensions(gif)).toEqual({ width: 320, height: 200, format: 'gif' });
  });

  it('reads JPEG dimensions', () => {
    const jpeg = Buffer.from([
      0xff, 0xd8,
      0xff, 0xe0, 0x00, 0x04, 0x00, 0x00,
      0xff, 0xc0, 0x00, 0x11, 0x08,
      0x00, 0xc8,
      0x01, 0x2c,
      0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0xff, 0xd9
    ]);
    expect(readImageDimensions(jpeg)).toEqual({ width: 300, height: 200, format: 'jpeg' });
  });

  it('returns null for unknown data', () => {
    expect(readImageDimensions(Buffer.from('not an image'))).toBeNull();
  });
});
