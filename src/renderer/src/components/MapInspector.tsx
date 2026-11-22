import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Crosshair,
  ExternalLink,
  FileText,
  Link2,
  Plus,
  Search,
  Trash2,
  X
} from 'lucide-react';
import type { MapSummary } from '@shared/types';
import {
  MAP_LINE_STYLES,
  mapClassLabel,
  mapKindDefinition,
  mapKindLabel,
  mapKindsForGeometry,
  type MapSubMapLink
} from '@shared/maps';
import {
  LANDMARK_ICON_GROUPS,
  LANDMARK_ICONS,
  LANDMARK_ICON_LIST,
  type LandmarkIconDefinition
} from '../map/landmark-icons';
import {
  landmarkIconMarkup,
  landmarkIconName,
  normalizeLandmarkIconColor
} from '../map/icons';
import type { MapSelection, MapSelectionPatch } from '../map/types';

interface Props {
  selection: MapSelection;
  maps: MapSummary[];
  currentMapId: string;
  onUpdate: (patch: MapSelectionPatch) => void;
  onPickDoc: () => void;
  onOpenDoc: (path: string) => void;
  onOpenMap: (slug: string) => void;
  onFocus: () => void;
  onDelete: () => void;
  onClose: () => void;
}

function numberValue(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function MapInspector({
  selection,
  maps,
  currentMapId,
  onUpdate,
  onPickDoc,
  onOpenDoc,
  onOpenMap,
  onFocus,
  onDelete,
  onClose
}: Props) {
  const definition = mapKindDefinition(selection.kind);
  const geometryCategory =
    selection.geometryType === 'Point' || selection.geometryType === 'MultiPoint'
      ? 'point'
      : selection.geometryType === 'Polygon' || selection.geometryType === 'MultiPolygon'
        ? 'polygon'
        : 'line';
  const kindOptions = mapKindsForGeometry(geometryCategory);
  const classOptions = useMemo(() => {
    const values = [...definition.classes];
    if (selection.className && !values.includes(selection.className)) {
      values.push(selection.className);
    }
    return values;
  }, [definition, selection.className]);
  const [subMapDraft, setSubMapDraft] = useState('');
  const [iconOpen, setIconOpen] = useState(false);
  const [iconQuery, setIconQuery] = useState('');
  const iconFieldRef = useRef<HTMLDivElement>(null);
  const iconColor = normalizeLandmarkIconColor(selection.iconColor);
  const canPickIcon =
    selection.kind === 'landmark' &&
    (selection.geometryType === 'Point' || selection.geometryType === 'MultiPoint');
  const canPickLineStyle =
    selection.geometryType === 'LineString' ||
    selection.geometryType === 'MultiLineString';

  const filteredIcons = useMemo(() => {
    const query = iconQuery.trim().toLowerCase();
    if (!query) {
      return LANDMARK_ICON_LIST;
    }
    return LANDMARK_ICON_LIST.filter(
      (icon) =>
        icon.id.toLowerCase().includes(query) ||
        icon.name.toLowerCase().includes(query)
    );
  }, [iconQuery]);

  useEffect(() => {
    setIconOpen(false);
    setIconQuery('');
  }, [selection.id]);

  useEffect(() => {
    if (!iconOpen) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!iconFieldRef.current?.contains(event.target as Node)) {
        setIconOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [iconOpen]);

  useEffect(() => {
    setSubMapDraft('');
  }, [selection.id]);

  const availableSubMaps = maps.filter(
    (map) =>
      !map.error &&
      map.id !== currentMapId &&
      !selection.subMaps.some((item) => item.mapId === map.id)
  );

  const addSubMap = () => {
    if (!subMapDraft) {
      return;
    }
    const map = maps.find((item) => item.id === subMapDraft);
    if (!map) {
      return;
    }
    const next: MapSubMapLink[] = [
      ...selection.subMaps,
      { mapId: map.id, label: map.title }
    ];
    onUpdate({ subMaps: next });
    setSubMapDraft('');
  };

  const renderIconChoice = (icon: { id: string; name: string }) => (
    <button
      type="button"
      className={`map-icon-choice${selection.icon === icon.id ? ' active' : ''}`}
      title={`${icon.name} (${icon.id})`}
      key={icon.id}
      onClick={() => {
        onUpdate({ icon: icon.id });
        setIconOpen(false);
      }}
    >
      <span
        dangerouslySetInnerHTML={{
          __html: landmarkIconMarkup(icon.id, iconColor, 20)
        }}
      />
    </button>
  );

  return (
    <aside className="map-inspector">
      <div className="map-inspector-head">
        <span className="map-inspector-title">要素属性</span>
        <button type="button" className="icon-button" title="关闭属性面板" onClick={onClose}>
          <X size={14} />
        </button>
      </div>

      <div className="map-inspector-scroll">
        <label className="map-field">
          <span className="map-field-label">名称</span>
          <input
            className="input"
            value={selection.name}
            placeholder={`未命名${definition.label}`}
            onChange={(event) => onUpdate({ name: event.target.value })}
          />
        </label>

        <div className="map-field-row">
          <label className="map-field">
            <span className="map-field-label">类型</span>
            <select
              className="input"
              value={selection.kind}
              onChange={(event) => onUpdate({ kind: event.target.value })}
            >
              {kindOptions.map((kind) => (
                <option value={kind.kind} key={kind.kind}>
                  {kind.label}
                </option>
              ))}
            </select>
          </label>
          <label className="map-field">
            <span className="map-field-label">等级</span>
            <select
              className="input"
              value={selection.className}
              onChange={(event) => onUpdate({ className: event.target.value })}
            >
              {classOptions.map((value) => (
                <option value={value} key={value}>
                  {mapClassLabel(selection.kind, value)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {canPickLineStyle && (
          <label className="map-field">
            <span className="map-field-label">线型</span>
            <select
              className="input"
              value={selection.lineStyle}
              onChange={(event) => onUpdate({ lineStyle: event.target.value })}
            >
              <option value="">默认</option>
              {MAP_LINE_STYLES.map((style) => (
                <option value={style.id} key={style.id}>
                  {style.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {canPickIcon && (
          <div className="map-icon-field" ref={iconFieldRef}>
            <span className="map-field-label">图标</span>
            <button
              type="button"
              className={`map-icon-trigger${iconOpen ? ' active' : ''}`}
              onClick={() => setIconOpen((value) => !value)}
            >
              <span className="map-icon-preview">
                {selection.icon ? (
                  <span
                    dangerouslySetInnerHTML={{
                      __html: landmarkIconMarkup(selection.icon, iconColor, 18)
                    }}
                  />
                ) : (
                  <span className="map-icon-placeholder">?</span>
                )}
              </span>
              <span className="map-icon-trigger-label">
                {selection.icon ? landmarkIconName(selection.icon) : '选择图标'}
              </span>
              <ChevronDown size={13} />
            </button>

            {iconOpen && (
              <div className="map-icon-picker">
                <div className="map-icon-search">
                  <Search size={12} />
                  <input
                    value={iconQuery}
                    placeholder="搜索图标"
                    autoFocus
                    onChange={(event) => setIconQuery(event.target.value)}
                  />
                </div>
                {iconQuery.trim() ? (
                  <div className="map-icon-grid">
                    {filteredIcons.map(renderIconChoice)}
                    {filteredIcons.length === 0 && (
                      <span className="map-icon-empty">没有匹配的图标</span>
                    )}
                  </div>
                ) : (
                  <div className="map-icon-groups">
                    {LANDMARK_ICON_GROUPS.map((group) => {
                      const icons = group.iconIds
                        .map((id) => LANDMARK_ICONS[id])
                        .filter((icon): icon is LandmarkIconDefinition => Boolean(icon));
                      if (icons.length === 0) {
                        return null;
                      }
                      return (
                        <div className="map-icon-group" key={group.id}>
                          <div className="map-icon-group-title">{group.label}</div>
                          <div className="map-icon-grid">
                            {icons.map(renderIconChoice)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="map-icon-color-row">
                  <span>图标颜色</span>
                  <input
                    type="color"
                    value={iconColor}
                    onChange={(event) =>
                      onUpdate({ iconColor: event.target.value })
                    }
                  />
                  <code>{iconColor}</code>
                  {selection.icon && (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => onUpdate({ icon: '' })}
                    >
                      清除
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="map-inspector-section">
          <div className="map-section-head">
            <Link2 size={12} />
            <span>关联文档</span>
          </div>
          <div className="map-doc-row">
            <input
              className="input"
              value={selection.doc}
              placeholder="例如: City/银城/基础档案.md"
              onChange={(event) => onUpdate({ doc: event.target.value })}
            />
            <button
              type="button"
              className="icon-button"
              title="选择世界内的文档"
              onClick={onPickDoc}
            >
              <FileText size={14} />
            </button>
          </div>
          {selection.doc && (
            <button
              type="button"
              className="map-link-button"
              onClick={() => onOpenDoc(selection.doc)}
            >
              <ExternalLink size={12} />
              打开文档
            </button>
          )}
        </div>

        <div className="map-inspector-section">
          <div className="map-section-head">
            <span>子地图</span>
          </div>
          {selection.subMaps.length > 0 && (
            <div className="map-submap-list">
              {selection.subMaps.map((item) => (
                <span className="map-submap-chip" key={item.mapId}>
                  <button
                    type="button"
                    className="map-submap-link"
                    onClick={() => {
                      const map = maps.find((entry) => entry.id === item.mapId);
                      if (map) {
                        onOpenMap(map.slug);
                      }
                    }}
                  >
                    {maps.find((entry) => entry.id === item.mapId)?.title ||
                      item.label ||
                      item.mapId}
                  </button>
                  <button
                    type="button"
                    className="map-submap-remove"
                    title="移除子地图"
                    onClick={() =>
                      onUpdate({
                        subMaps: selection.subMaps.filter(
                          (entry) => entry.mapId !== item.mapId
                        )
                      })
                    }
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="map-submap-add">
            <select
              className="input"
              value={subMapDraft}
              onChange={(event) => setSubMapDraft(event.target.value)}
            >
              <option value="">选择一张地图</option>
              {availableSubMaps.map((map) => (
                <option value={map.id} key={map.id}>
                  {map.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="icon-button"
              title="添加子地图"
              disabled={!subMapDraft}
              onClick={addSubMap}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>

        <div className="map-inspector-section">
          <div className="map-section-head">
            <span>标签</span>
          </div>
          <div className="map-field-grid">
            <label className="map-field">
              <span className="map-field-label">偏移 X</span>
              <input
                className="input"
                type="number"
                value={selection.labelOffset[0]}
                onChange={(event) =>
                  onUpdate({
                    labelOffset: [
                      numberValue(event.target.value, selection.labelOffset[0]),
                      selection.labelOffset[1]
                    ]
                  })
                }
              />
            </label>
            <label className="map-field">
              <span className="map-field-label">偏移 Y</span>
              <input
                className="input"
                type="number"
                value={selection.labelOffset[1]}
                onChange={(event) =>
                  onUpdate({
                    labelOffset: [
                      selection.labelOffset[0],
                      numberValue(event.target.value, selection.labelOffset[1])
                    ]
                  })
                }
              />
            </label>
            <label className="map-field">
              <span className="map-field-label">最小缩放</span>
              <input
                className="input"
                type="number"
                step="0.5"
                value={selection.labelMinZoom}
                onChange={(event) =>
                  onUpdate({
                    labelMinZoom: numberValue(event.target.value, selection.labelMinZoom)
                  })
                }
              />
            </label>
            <label className="map-field">
              <span className="map-field-label">优先级</span>
              <input
                className="input"
                type="number"
                value={selection.labelPriority}
                onChange={(event) =>
                  onUpdate({
                    labelPriority: numberValue(event.target.value, selection.labelPriority)
                  })
                }
              />
            </label>
          </div>
        </div>

        <div className="map-inspector-meta">
          <span>{mapKindLabel(selection.kind)}</span>
          <span>{selection.geometryType}</span>
          <span title={selection.id}>{selection.id.slice(0, 14)}</span>
        </div>
      </div>

      <div className="map-inspector-actions">
        <button type="button" className="button" onClick={onFocus}>
          <Crosshair size={13} />
          聚焦
        </button>
        <button type="button" className="button danger" onClick={onDelete}>
          <Trash2 size={13} />
          删除
        </button>
      </div>
    </aside>
  );
}