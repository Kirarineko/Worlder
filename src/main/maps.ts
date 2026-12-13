import { existsSync } from 'node:fs';
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  writeFile
} from 'node:fs/promises';
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  MAP_GEOMETRY_TYPES,
  MAP_NOTE_MAX_LENGTH,
  defaultMapLayers,
  defaultMapStyleDocument,
  emptyFeatureCollection,
  mapFeatureCounts,
  newMapFeatureId,
  sortMapFeatures
} from '../shared/maps';
import { toPosixPath, validateEntryName } from '../shared/paths';
import type {
  CreateMapInput,
  CreateMapResult,
  MapDetail,
  MapExtent,
  MapFeature,
  MapImageInfo,
  MapImageTransform,
  MapLayer,
  MapLayerConfig,
  MapLayerType,
  MapNotes,
  MapSnapshot,
  MapSummary,
  MapZoom,
  RenameMapInput,
  RenameMapResult,
  SaveMapLayerInput,
  UpdateMapMetaInput,
  WorldSectionConfig
} from '../shared/types';
import { AppError } from './errors';
import { readImageFileDimensions } from './image-size';

const MAP_FILE = 'map.json';
const MAX_MAP_JSON_BYTES = 4 * 1024 * 1024;
const MAX_MAP_LAYER_BYTES = 16 * 1024 * 1024;
const MAX_MAP_FEATURES = 20000;
const MAX_MAP_IMAGE_EDGE = 32768;
const MAX_MAP_IMAGE_PIXELS = 64 * 1024 * 1024;
const LARGE_MAP_IMAGE = '底图尺寸超限. 请缩小图片后重试, 单边最多 32768 像素, 总计最多 67108864 像素';
const mapMetaQueues = new Map<string, Promise<void>>();
const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });

export interface MapSectionContext {
  root: string;
  realRoot: string;
  section: WorldSectionConfig;
  abs: string;
}

interface ParsedLayer {
  config: MapLayerConfig;
  raw: Record<string, unknown>;
}

interface ParsedMapDocument {
  raw: Record<string, unknown>;
  id: string;
  title: string;
  image: MapImageInfo | null;
  imageAbs: string | null;
  imagePath: string | null;
  extent: MapExtent;
  zoom: MapZoom;
  layers: ParsedLayer[];
  notes: MapNotes;
  warnings: string[];
}

function isMapImageTooLarge(width: number, height: number): boolean {
  return (
    width > MAX_MAP_IMAGE_EDGE ||
    height > MAX_MAP_IMAGE_EDGE ||
    width * height > MAX_MAP_IMAGE_PIXELS
  );
}

function isWithin(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

function requireObject(value: unknown, message: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AppError('MAP_INVALID', message);
  }
  return value as Record<string, unknown>;
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function positiveNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function parseMapNotes(value: unknown): MapNotes {
  const raw =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    point: asText(raw.point),
    line: asText(raw.line),
    polygon: asText(raw.polygon)
  };
}

function checkMapNote(value: string, scope: keyof MapNotes): string {
  if (value.length > MAP_NOTE_MAX_LENGTH) {
    throw new AppError(
      'MAP_NOTE_TOO_LONG',
      `${scope} 笔记不能超过 ${MAP_NOTE_MAX_LENGTH} 个字符`
    );
  }
  return value;
}

function mapFileRelative(value: unknown, label: string): string {
  const text = asText(value).trim().replace(/\\/g, '/');
  if (
    !text ||
    text.startsWith('/') ||
    /^[a-zA-Z]:/.test(text) ||
    text.split('/').some((part) => !part || part === '.' || part === '..')
  ) {
    throw new AppError('MAP_INVALID', `${label} 路径无效`);
  }
  return text;
}

function checkSlug(slug: string): string {
  const value = slug.trim();
  if (!value || value === '.' || value === '..' || /[\\/\0]/.test(value)) {
    throw new AppError('MAP_INVALID', '地图目录无效');
  }
  return value;
}

function checkTitle(title: string): string {
  const value = title.trim();
  if (!value) {
    throw new AppError('MAP_TITLE_EMPTY', '地图名称不能为空');
  }
  if (value.length > 120) {
    throw new AppError('MAP_TITLE_TOO_LONG', '地图名称不能超过 120 个字符');
  }
  if (/[\r\n\t]/.test(value)) {
    throw new AppError('MAP_TITLE_INVALID', '地图名称不能包含换行或制表符');
  }
  return value;
}

async function readJsonFile(abs: string, maxBytes: number, label: string): Promise<unknown> {
  let info;
  try {
    info = await stat(abs);
  } catch {
    throw new AppError('MAP_FILE_MISSING', `${label} 不存在`);
  }
  if (!info.isFile()) {
    throw new AppError('MAP_FILE_INVALID', `${label} 不是文件`);
  }
  if (info.size > maxBytes) {
    throw new AppError('MAP_FILE_TOO_LARGE', `${label} 过大`);
  }
  const text = await readFile(abs, 'utf8');
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new AppError(
      'MAP_INVALID',
      `${label} 不是有效的 JSON`,
      error instanceof Error ? error.message : undefined
    );
  }
}

async function writeJsonFile(abs: string, value: unknown): Promise<void> {
  const temp = `${abs}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temp, JSON.stringify(value, null, 2) + '\n', 'utf8');
  try {
    await rename(temp, abs);
  } catch (error) {
    await rm(temp, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function assertRealInside(
  ctx: MapSectionContext,
  abs: string,
  mustExist: boolean
): Promise<string> {
  if (mustExist) {
    let real: string;
    try {
      real = await realpath(abs);
    } catch {
      throw new AppError('PATH_NOT_FOUND', '路径不存在');
    }
    if (!isWithin(ctx.realRoot, real)) {
      throw new AppError('PATH_ESCAPE', '路径越界');
    }
    return real;
  }
  let realParent: string;
  try {
    realParent = await realpath(resolve(abs, '..'));
  } catch {
    throw new AppError('PATH_NOT_FOUND', '上级目录不存在');
  }
  if (!isWithin(ctx.realRoot, realParent)) {
    throw new AppError('PATH_ESCAPE', '路径越界');
  }
  return join(realParent, basename(abs));
}

function layerType(value: unknown): MapLayerType {
  return value === 'strokes' ? 'strokes' : 'features';
}

function parseImageTransform(value: unknown): MapImageTransform {
  const raw =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    scaleX: finiteNumber(raw.scaleX, 1),
    scaleY: finiteNumber(raw.scaleY, 1),
    offsetX: finiteNumber(raw.offsetX, 0),
    offsetY: finiteNumber(raw.offsetY, 0)
  };
}

async function parseMapDocument(
  ctx: MapSectionContext,
  slug: string,
  mapAbs: string,
  mapRel: string
): Promise<ParsedMapDocument> {
  const rawValue = await readJsonFile(join(mapAbs, MAP_FILE), MAX_MAP_JSON_BYTES, 'map.json');
  const raw = requireObject(rawValue, 'map.json 必须是一个对象');
  const warnings: string[] = [];
  if (raw.schemaVersion !== 1) {
    warnings.push('map.json 的 schemaVersion 不是 1');
  }
  if (raw.type !== undefined && raw.type !== 'image') {
    throw new AppError('MAP_INVALID', '第一版只支持图片地图');
  }
  const id = asText(raw.id).trim() || `legacy_${slug}`;
  const title = asText(raw.title).trim() || slug;

  const imageRaw = requireObject(raw.image, '地图缺少 image 配置');
  const imagePath = mapFileRelative(imageRaw.path, 'image.path');
  const imageAbs = join(mapAbs, ...imagePath.split('/'));
  let width = positiveNumber(imageRaw.width);
  let height = positiveNumber(imageRaw.height);
  let imageExists = false;
  let imageTooLarge = false;
  let imageUnreadable = false;
  try {
    const realImageAbs = await assertRealInside(ctx, imageAbs, true);
    const info = await stat(realImageAbs);
    imageExists = info.isFile();
    if (imageExists) {
      const dimensions = await readImageFileDimensions(realImageAbs);
      imageTooLarge = isMapImageTooLarge(dimensions.width, dimensions.height);
      width = width ?? dimensions.width;
      height = height ?? dimensions.height;
    }
  } catch {
    imageUnreadable = imageExists;
  }
  if (!width || !height) {
    throw new AppError('MAP_INVALID', '无法确定底图尺寸');
  }
  if (!imageExists) {
    warnings.push(`底图缺失: ${imagePath}`);
  } else if (imageUnreadable) {
    warnings.push(`无法读取底图尺寸: ${imagePath}`);
  } else if (imageTooLarge) {
    warnings.push(LARGE_MAP_IMAGE);
  }
  const image: MapImageInfo = {
    path: imagePath,
    width,
    height,
    transform: parseImageTransform(imageRaw.transform)
  };
  const imageAvailable = imageExists && !imageUnreadable && !imageTooLarge;
  const extentRaw =
    raw.extent && typeof raw.extent === 'object' && !Array.isArray(raw.extent)
      ? (raw.extent as Record<string, unknown>)
      : {};
  const extent: MapExtent = {
    width: positiveNumber(extentRaw.width) ?? width,
    height: positiveNumber(extentRaw.height) ?? height
  };
  const zoomRaw =
    raw.zoom && typeof raw.zoom === 'object' && !Array.isArray(raw.zoom)
      ? (raw.zoom as Record<string, unknown>)
      : {};
  const zoomMin = Math.max(0, finiteNumber(zoomRaw.min, 0));
  const zoomMax = Math.max(zoomMin + 0.1, finiteNumber(zoomRaw.max, 8));
  const zoom: MapZoom = { min: zoomMin, max: zoomMax };

  const rawLayers = Array.isArray(raw.layers) ? raw.layers : null;
  const layers: ParsedLayer[] = [];
  const seenLayers = new Set<string>();
  if (rawLayers) {
    for (const item of rawLayers) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        warnings.push('存在格式无效的图层配置');
        continue;
      }
      const layerRaw = item as Record<string, unknown>;
      const layerId = asText(layerRaw.id).trim();
      if (!layerId || seenLayers.has(layerId)) {
        warnings.push(`图层 id 无效或重复: ${layerId || '空'}`);
        continue;
      }
      let file: string;
      try {
        file = mapFileRelative(layerRaw.file, `图层 ${layerId}`);
      } catch {
        warnings.push(`图层 ${layerId} 的文件路径无效`);
        continue;
      }
      seenLayers.add(layerId);
      layers.push({
        config: {
          id: layerId,
          type: layerType(layerRaw.type),
          file,
          visible: layerRaw.visible !== false,
          ...(typeof layerRaw.label === 'string' ? { label: layerRaw.label } : {})
        },
        raw: layerRaw
      });
    }
  }
  if (layers.length === 0) {
    for (const layer of defaultMapLayers()) {
      layers.push({ config: layer, raw: layer as unknown as Record<string, unknown> });
    }
  }

  return {
    raw,
    id,
    title,
    image,
    imageAbs: imageAvailable ? imageAbs : null,
    imagePath: imageAvailable ? toPosixPath(`${mapRel}/${imagePath}`) : null,
    extent,
    zoom,
    layers,
    notes: parseMapNotes(raw.notes),
    warnings
  };
}

function validCoordinateValue(value: unknown, depth = 0): boolean {
  if (depth > 6) {
    return false;
  }
  if (Array.isArray(value)) {
    if (
      value.length >= 2 &&
      typeof value[0] === 'number' &&
      typeof value[1] === 'number'
    ) {
      return Number.isFinite(value[0]) && Number.isFinite(value[1]);
    }
    return value.every((item) => validCoordinateValue(item, depth + 1));
  }
  return false;
}

function normalizeFeature(value: unknown, index: number): MapFeature | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const raw = value as Record<string, unknown>;
  if (raw.type !== 'Feature') {
    return null;
  }
  const geometryRaw = raw.geometry;
  if (!geometryRaw || typeof geometryRaw !== 'object' || Array.isArray(geometryRaw)) {
    return null;
  }
  const geometry = geometryRaw as Record<string, unknown>;
  const geometryType = asText(geometry.type) as MapFeature['geometry']['type'];
  if (!MAP_GEOMETRY_TYPES.has(geometryType)) {
    return null;
  }
  if (!validCoordinateValue(geometry.coordinates)) {
    return null;
  }
  const propertiesRaw = raw.properties;
  const properties =
    propertiesRaw && typeof propertiesRaw === 'object' && !Array.isArray(propertiesRaw)
      ? { ...(propertiesRaw as Record<string, unknown>) }
      : {};
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : typeof raw.id === 'number' && Number.isFinite(raw.id)
        ? String(raw.id)
        : newMapFeatureId();
  return {
    ...raw,
    type: 'Feature',
    id,
    geometry: {
      type: geometryType,
      coordinates: geometry.coordinates
    },
    properties
  };
}

async function readMapLayer(
  mapAbs: string,
  mapRel: string,
  layer: ParsedLayer
): Promise<MapLayer> {
  const layerAbs = join(mapAbs, ...layer.config.file.split('/'));
  if (!isWithin(mapAbs, layerAbs)) {
    return { ...layer.config, features: [], error: '图层文件路径越界' };
  }
  let rawValue: unknown;
  try {
    rawValue = await readJsonFile(layerAbs, MAX_MAP_LAYER_BYTES, `图层 ${layer.config.id}`);
  } catch (error) {
    return {
      ...layer.config,
      features: [],
      error: error instanceof Error ? error.message : String(error)
    };
  }
  if (!rawValue || typeof rawValue !== 'object' || Array.isArray(rawValue)) {
    return { ...layer.config, features: [], error: 'GeoJSON 必须是对象' };
  }
  const collection = rawValue as Record<string, unknown>;
  if (collection.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
    return { ...layer.config, features: [], error: 'GeoJSON 必须是 FeatureCollection' };
  }
  if (collection.features.length > MAX_MAP_FEATURES) {
    return { ...layer.config, features: [], error: '图层要素数量超过上限' };
  }
  const features: MapFeature[] = [];
  let invalid = 0;
  for (const [index, item] of collection.features.entries()) {
    const feature = normalizeFeature(item, index);
    if (feature) {
      features.push(feature);
    } else {
      invalid += 1;
    }
  }
  const warnings = invalid > 0 ? `${invalid} 个要素格式无效` : null;
  return {
    ...layer.config,
    features,
    error: warnings
  };
}

export async function listMaps(ctx: MapSectionContext): Promise<MapSnapshot> {
  const warnings: string[] = [];
  let entries;
  try {
    entries = await readdir(ctx.abs, { withFileTypes: true });
  } catch {
    return {
      sectionId: ctx.section.id,
      maps: [],
      primaryMapId: ctx.section.primaryMapId ?? null,
      pinnedMapIds: ctx.section.pinnedMapIds ?? [],
      warnings: ['地图板块目录不存在']
    };
  }
  await assertRealInside(ctx, ctx.abs, true);
  const maps: MapSummary[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.isSymbolicLink() || entry.name.startsWith('.')) {
      continue;
    }
    const slug = entry.name;
    try {
      const detail = await readMap(ctx, slug);
      maps.push(detail);
    } catch (error) {
      const mapRel = toPosixPath(`${ctx.section.path}/${slug}`);
      maps.push({
        id: '',
        slug,
        title: slug,
        path: mapRel,
        mapPath: `${mapRel}/${MAP_FILE}`,
        imagePath: null,
        imageWidth: null,
        imageHeight: null,
        extent: { width: 0, height: 0 },
        featureCount: 0,
        pointCount: 0,
        lineCount: 0,
        layerCount: 0,
        error: error instanceof Error ? error.message : String(error),
        warnings: []
      });
    }
  }
  maps.sort((a, b) => collator.compare(a.title || a.slug, b.title || b.slug));
  return {
    sectionId: ctx.section.id,
    maps,
    primaryMapId: ctx.section.primaryMapId ?? null,
    pinnedMapIds: ctx.section.pinnedMapIds ?? [],
    warnings
  };
}

export async function readMap(ctx: MapSectionContext, slugInput: string): Promise<MapDetail> {
  const slug = checkSlug(slugInput);
  const mapAbs = join(ctx.abs, slug);
  const mapRel = toPosixPath(`${ctx.section.path}/${slug}`);
  let info;
  try {
    info = await stat(mapAbs);
  } catch {
    throw new AppError('PATH_NOT_FOUND', '地图目录不存在');
  }
  if (!info.isDirectory()) {
    throw new AppError('MAP_INVALID', '地图路径不是目录');
  }
  await assertRealInside(ctx, mapAbs, true);
  const document = await parseMapDocument(ctx, slug, mapAbs, mapRel);
  const layers: MapLayer[] = [];
  const ids = new Map<string, string>();
  let duplicateIds = 0;
  const warnings = [...document.warnings];
  for (const layer of document.layers) {
    const parsed = await readMapLayer(mapAbs, mapRel, layer);
    layers.push(parsed);
    if (parsed.error) {
      warnings.push(`${layer.config.id}: ${parsed.error}`);
    }
    for (const feature of parsed.features) {
      if (!feature.id) {
        continue;
      }
      const existing = ids.get(feature.id);
      if (existing) {
        duplicateIds += 1;
      } else {
        ids.set(feature.id, layer.config.id);
      }
    }
  }
  if (duplicateIds > 0) {
    warnings.push(`${duplicateIds} 个要素 ID 重复`);
  }
  const allFeatures = layers.flatMap((layer) => layer.features);
  const counts = mapFeatureCounts(allFeatures);
  const effectiveLayers = layers.filter(
    (layer) => layer.id !== 'contours' || layer.features.length > 0
  );
  return {
    id: document.id,
    slug,
    title: document.title,
    path: mapRel,
    mapPath: `${mapRel}/${MAP_FILE}`,
    imagePath: document.imagePath,
    imageWidth: document.image?.width ?? null,
    imageHeight: document.image?.height ?? null,
    extent: document.extent,
    featureCount: counts.total,
    pointCount: counts.points,
    lineCount: counts.lines,
    layerCount: effectiveLayers.length,
    error: null,
    warnings,
    type: 'image',
    image: document.image,
    zoom: document.zoom,
    layers,
    notes: document.notes
  };
}

function mapImageExtension(path: string): string {
  const extension = extname(path).toLowerCase();
  if (!IMAGE_EXTENSIONS.has(extension)) {
    throw new AppError('MAP_IMAGE_INVALID', '底图只支持 PNG, JPG, WebP 和 GIF');
  }
  return extension === '.jpeg' ? '.jpg' : extension;
}

export async function createMap(
  ctx: MapSectionContext,
  input: CreateMapInput
): Promise<CreateMapResult> {
  const name = input.name.trim();
  const nameError = validateEntryName(name);
  if (nameError) {
    throw new AppError('NAME_INVALID', nameError);
  }
  const imagePath = resolve(input.imagePath);
  let imageInfo;
  try {
    imageInfo = await stat(imagePath);
  } catch {
    throw new AppError('MAP_IMAGE_MISSING', '找不到选择的底图');
  }
  if (!imageInfo.isFile()) {
    throw new AppError('MAP_IMAGE_INVALID', '底图不是文件');
  }
  const extension = mapImageExtension(imagePath);
  const dimensions = await readImageFileDimensions(imagePath).catch((error) => {
    throw new AppError(
      'MAP_IMAGE_INVALID',
      '无法读取底图尺寸',
      error instanceof Error ? error.message : undefined
    );
  });
  if (isMapImageTooLarge(dimensions.width, dimensions.height)) {
    throw new AppError('MAP_IMAGE_INVALID', LARGE_MAP_IMAGE);
  }
  await mkdir(ctx.abs, { recursive: true });
  await assertRealInside(ctx, ctx.abs, true);
  const mapAbs = join(ctx.abs, name);
  if (existsSync(mapAbs)) {
    throw new AppError('MAP_EXISTS', '同名地图或目录已存在');
  }
  const mapRel = toPosixPath(`${ctx.section.path}/${name}`);
  const baseFile = `base${extension}`;
  try {
    await mkdir(mapAbs);
    await mkdir(join(mapAbs, 'layers'));
    await mkdir(join(mapAbs, 'strokes'));
    await mkdir(join(mapAbs, 'styles'));
    await copyFile(imagePath, join(mapAbs, baseFile));
    const layers = defaultMapLayers();
    const mapDocument = {
      schemaVersion: 1,
      id: `map_${createMapId()}`,
      title: name,
      type: 'image',
      image: {
        path: baseFile,
        width: dimensions.width,
        height: dimensions.height,
        transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 }
      },
      extent: { width: dimensions.width, height: dimensions.height },
      zoom: { min: 0, max: 8 },
      notes: { point: '', line: '', polygon: '' },
      style: 'styles/map.json',
      layers
    };
    await writeFile(
      join(mapAbs, MAP_FILE),
      JSON.stringify(mapDocument, null, 2) + '\n',
      { encoding: 'utf8', flag: 'wx' }
    );
    for (const layer of layers) {
      const layerAbs = join(mapAbs, ...layer.file.split('/'));
      await writeFile(
        layerAbs,
        JSON.stringify(emptyFeatureCollection(), null, 2) + '\n',
        { encoding: 'utf8', flag: 'wx' }
      );
    }
    await writeFile(
      join(mapAbs, 'styles', 'map.json'),
      JSON.stringify(defaultMapStyleDocument(), null, 2) + '\n',
      { encoding: 'utf8', flag: 'wx' }
    );
  } catch (error) {
    await rm(mapAbs, { recursive: true, force: true }).catch(() => undefined);
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      'MAP_CREATE_FAILED',
      '无法创建地图',
      error instanceof Error ? error.message : undefined
    );
  }
  return {
    path: mapRel,
    mapPath: `${mapRel}/${MAP_FILE}`,
    slug: name
  };
}

function createMapId(): string {
  const cryptoObject = globalThis.crypto;
  if (cryptoObject && typeof cryptoObject.randomUUID === 'function') {
    return cryptoObject.randomUUID();
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

async function readMapRaw(ctx: MapSectionContext, slug: string): Promise<{
  mapAbs: string;
  mapRel: string;
  raw: Record<string, unknown>;
}> {
  const value = checkSlug(slug);
  const mapAbs = join(ctx.abs, value);
  try {
    const info = await stat(mapAbs);
    if (!info.isDirectory()) {
      throw new Error('not a directory');
    }
  } catch {
    throw new AppError('PATH_NOT_FOUND', '地图目录不存在');
  }
  await assertRealInside(ctx, mapAbs, true);
  const rawValue = await readJsonFile(join(mapAbs, MAP_FILE), MAX_MAP_JSON_BYTES, 'map.json');
  return {
    mapAbs,
    mapRel: toPosixPath(`${ctx.section.path}/${value}`),
    raw: requireObject(rawValue, 'map.json 必须是一个对象')
  };
}

function normalizeFeaturesForWrite(features: unknown): MapFeature[] {
  if (!Array.isArray(features)) {
    throw new AppError('MAP_INVALID', '要素列表必须是数组');
  }
  if (features.length > MAX_MAP_FEATURES) {
    throw new AppError('MAP_TOO_LARGE', '图层要素数量超过上限');
  }
  const result: MapFeature[] = [];
  for (const [index, item] of features.entries()) {
    const feature = normalizeFeature(item, index);
    if (!feature) {
      throw new AppError('MAP_INVALID', `第 ${index + 1} 个要素格式无效`);
    }
    const properties: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(feature.properties)) {
      if (key.startsWith('__')) {
        continue;
      }
      properties[key] = value;
    }
    result.push({ ...feature, properties });
  }
  return sortMapFeatures(result);
}

export async function saveMapLayer(
  ctx: MapSectionContext,
  input: SaveMapLayerInput
): Promise<void> {
  const { mapAbs, raw } = await readMapRaw(ctx, input.slug);
  const layers = Array.isArray(raw.layers) ? raw.layers : [];
  const layerRaw = layers.find(
    (item): item is Record<string, unknown> =>
      Boolean(item) &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      (item as Record<string, unknown>).id === input.layerId
  );
  if (!layerRaw) {
    throw new AppError('MAP_LAYER_MISSING', '找不到这个图层');
  }
  const file = mapFileRelative(layerRaw.file, `图层 ${input.layerId}`);
  const layerAbs = join(mapAbs, ...file.split('/'));
  if (!isWithin(mapAbs, layerAbs)) {
    throw new AppError('PATH_ESCAPE', '图层文件路径越界');
  }
  const features = normalizeFeaturesForWrite(input.features);
  let collection: Record<string, unknown> = {
    type: 'FeatureCollection',
    features
  };
  try {
    const existing = await readJsonFile(layerAbs, MAX_MAP_LAYER_BYTES, `图层 ${input.layerId}`);
    if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
      collection = { ...(existing as Record<string, unknown>), type: 'FeatureCollection', features };
    }
  } catch {
    collection = { type: 'FeatureCollection', features };
  }
  await writeJsonFile(layerAbs, collection);
}

async function updateMapMetaNow(
  ctx: MapSectionContext,
  input: UpdateMapMetaInput
): Promise<void> {
  const { mapAbs, raw } = await readMapRaw(ctx, input.slug);
  if (input.title !== undefined) {
    raw.title = checkTitle(input.title);
  }
  if (input.zoom) {
    const current =
      raw.zoom && typeof raw.zoom === 'object' && !Array.isArray(raw.zoom)
        ? (raw.zoom as Record<string, unknown>)
        : {};
    const min = Math.max(0, finiteNumber(input.zoom.min, finiteNumber(current.min, 0)));
    const max = Math.max(
      min + 0.1,
      finiteNumber(input.zoom.max, finiteNumber(current.max, 8))
    );
    raw.zoom = { ...current, min, max };
  }
  if (input.layers) {
    const layers = Array.isArray(raw.layers) ? raw.layers : [];
    for (const change of input.layers) {
      const layer = layers.find(
        (item) =>
          item &&
          typeof item === 'object' &&
          !Array.isArray(item) &&
          (item as Record<string, unknown>).id === change.id
      ) as Record<string, unknown> | undefined;
      if (layer) {
        layer.visible = change.visible;
      }
    }
    raw.layers = layers;
  }
  if (input.notes) {
    const current = parseMapNotes(raw.notes);
    raw.notes = {
      point:
        input.notes.point !== undefined
          ? checkMapNote(input.notes.point, 'point')
          : current.point,
      line:
        input.notes.line !== undefined
          ? checkMapNote(input.notes.line, 'line')
          : current.line,
      polygon:
        input.notes.polygon !== undefined
          ? checkMapNote(input.notes.polygon, 'polygon')
          : current.polygon
    };
  }
  await writeJsonFile(join(mapAbs, MAP_FILE), raw);
}

export function updateMapMeta(
  ctx: MapSectionContext,
  input: UpdateMapMetaInput
): Promise<void> {
  const key = join(ctx.abs, input.slug);
  const previous = mapMetaQueues.get(key) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(() => updateMapMetaNow(ctx, input));
  let tracked: Promise<void>;
  tracked = next.finally(() => {
    if (mapMetaQueues.get(key) === tracked) {
      mapMetaQueues.delete(key);
    }
  });
  mapMetaQueues.set(key, tracked);
  return tracked;
}

export async function renameMap(
  ctx: MapSectionContext,
  input: RenameMapInput
): Promise<RenameMapResult> {
  const slug = checkSlug(input.slug);
  const name = input.name.trim();
  const nameError = validateEntryName(name);
  if (nameError) {
    throw new AppError('NAME_INVALID', nameError);
  }
  const sourceAbs = join(ctx.abs, slug);
  await assertRealInside(ctx, sourceAbs, true);
  const targetAbs = join(ctx.abs, name);
  if (slug !== name && existsSync(targetAbs)) {
    throw new AppError('MAP_EXISTS', '同名地图或目录已存在');
  }
  if (slug !== name) {
    await rename(sourceAbs, targetAbs);
  }
  const rawValue = await readJsonFile(join(targetAbs, MAP_FILE), MAX_MAP_JSON_BYTES, 'map.json');
  const raw = requireObject(rawValue, 'map.json 必须是一个对象');
  raw.title = name;
  await writeJsonFile(join(targetAbs, MAP_FILE), raw);
  return {
    path: toPosixPath(`${ctx.section.path}/${name}`),
    slug: name
  };
}
