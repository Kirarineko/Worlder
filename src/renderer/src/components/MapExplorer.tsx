import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  Map as MapIcon,
  Plus,
  RefreshCw,
  Search,
  X
} from 'lucide-react';
import type { MapDetail, MapSnapshot, MapSummary, SectionInfo } from '@shared/types';
import { assetUrl } from '@shared/api';
import { mapLayerLabel } from '@shared/maps';

interface Props {
  section: SectionInfo;
  snapshot: MapSnapshot | null;
  loading: boolean;
  error: string | null;
  activeMap: MapDetail | null;
  activeSlug: string | null;
  onSelectMap: (slug: string) => void;
  onCreateMap: () => void;
  onRefresh: () => void;
  onMapMenu: (event: React.MouseEvent, map: MapSummary) => void;
  onToggleLayer: (layerId: string, visible: boolean) => void;
}

function MapThumb({ map }: { map: MapSummary }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [map.imagePath]);

  return (
    <span className="map-thumb">
      {map.imagePath && !failed ? (
        <img
          src={assetUrl(map.imagePath)}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <MapIcon size={16} />
      )}
    </span>
  );
}

export function MapExplorer({
  section,
  snapshot,
  loading,
  error,
  activeMap,
  activeSlug,
  onSelectMap,
  onCreateMap,
  onRefresh,
  onMapMenu,
  onToggleLayer
}: Props) {
  const [query, setQuery] = useState('');
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(true);

  const maps = useMemo(() => {
    const value = query.trim().toLowerCase();
    const list = snapshot?.maps ?? [];
    if (!value) {
      return list;
    }
    return list.filter(
      (map) =>
        map.title.toLowerCase().includes(value) ||
        map.slug.toLowerCase().includes(value)
    );
  }, [query, snapshot]);

  const warnings = useMemo(() => {
    if (!snapshot) {
      return [];
    }
    return [
      ...snapshot.warnings,
      ...snapshot.maps.flatMap((map) => [
        ...map.warnings.map((warning) => `${map.title}: ${warning}`),
        ...(map.error ? [`${map.title}: ${map.error}`] : [])
      ])
    ];
  }, [snapshot]);

  const mapCount = snapshot?.maps.length ?? section.entryCount;
  const primaryMap = snapshot?.primaryMapId
    ? maps.find((map) => map.id === snapshot.primaryMapId)
    : undefined;
  const pinnedMaps = (snapshot?.pinnedMapIds ?? [])
    .map((id) => maps.find((map) => map.id === id))
    .filter((map): map is MapSummary => Boolean(map))
    .filter((map) => map.id !== primaryMap?.id);
  const pinnedIds = new Set(pinnedMaps.map((map) => map.id));
  const restMaps = maps.filter(
    (map) => map.id !== primaryMap?.id && !pinnedIds.has(map.id)
  );
  const layerRows =
    activeMap?.layers.filter(
      (layer) => layer.id !== 'contours' || layer.features.length > 0
    ) ?? [];

  const renderMapRow = (map: MapSummary, primary = false) => (
    <div
      className={`map-row${activeSlug === map.slug ? ' active' : ''}${
        map.error ? ' has-error' : ''
      }${primary ? ' primary' : ''}`}
      key={map.slug}
    >
      <button
        type="button"
        className="map-row-main"
        title={map.error ?? map.title}
        onClick={() => onSelectMap(map.slug)}
        onContextMenu={(event) => onMapMenu(event, map)}
      >
        <MapThumb map={map} />
        <span className="map-row-text">
          <span className="map-row-title">{map.title}</span>
          <span className="map-row-meta">
            {map.error
              ? '配置损坏'
              : map.imagePath
                ? `${map.featureCount} 个要素 · ${map.layerCount} 层`
                : '底图缺失'}
          </span>
        </span>
        {primary && <span className="map-primary-badge">主地图</span>}
        {map.error && (
          <span className="map-row-warning">
            <AlertTriangle size={12} />
          </span>
        )}
      </button>
    </div>
  );

  const renderPinnedCard = (map: MapSummary) => (
    <button
      type="button"
      className={`map-pinned-card${activeSlug === map.slug ? ' active' : ''}${
        map.error ? ' has-error' : ''
      }`}
      key={map.slug}
      title={map.error ?? map.title}
      onClick={() => onSelectMap(map.slug)}
      onContextMenu={(event) => onMapMenu(event, map)}
    >
      <MapThumb map={map} />
      <span className="map-pinned-title">{map.title}</span>
    </button>
  );

  return (
    <div className="explorer map-explorer">
      <div className="pane-header">
        <span className="pane-title" title={section.path}>
          {section.title}
        </span>
        <span className="pane-count" title={`${mapCount} 张地图`}>
          {mapCount}
        </span>
        <span className="pane-actions">
          <button type="button" className="icon-button" title="新建地图" onClick={onCreateMap}>
            <Plus size={16} />
          </button>
          <button type="button" className="icon-button" title="刷新" onClick={onRefresh}>
            <RefreshCw size={14} />
          </button>
        </span>
      </div>

      <div className="card-search">
        <Search size={13} />
        <input
          className="card-search-input"
          value={query}
          placeholder="搜索地图"
          onChange={(event) => setQuery(event.target.value)}
        />
        {query.length > 0 && (
          <button
            type="button"
            className="card-search-clear"
            title="清除搜索"
            onClick={() => setQuery('')}
          >
            <X size={13} />
          </button>
        )}
      </div>

      {warnings.length > 0 && (
        <div className="creature-notice map-notice">
          <button
            type="button"
            className="creature-notice-head"
            onClick={() => setNoticeOpen((value) => !value)}
          >
            <AlertTriangle size={12} />
            <span>{warnings.length} 条地图提示</span>
            {noticeOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
          {noticeOpen && (
            <ul className="creature-notice-list">
              {warnings.slice(0, 8).map((warning, index) => (
                <li key={`${warning}-${index}`}>{warning}</li>
              ))}
              {warnings.length > 8 && <li>还有 {warnings.length - 8} 条</li>}
            </ul>
          )}
        </div>
      )}

      <div className="map-list">
        {loading && !snapshot && (
          <div className="explorer-empty">
            <span className="spinner" />
            <span>正在载入地图</span>
          </div>
        )}

        {error && !snapshot && (
          <div className="explorer-error">
            <span>{error}</span>
            <button type="button" className="button small" onClick={onRefresh}>
              重试
            </button>
          </div>
        )}

        {!loading && !error && maps.length === 0 && (
          <div className="explorer-empty">
            <MapIcon size={18} />
            <span>{query ? '没有匹配的地图' : '还没有地图'}</span>
            {!query && (
              <button type="button" className="button small" onClick={onCreateMap}>
                新建地图
              </button>
            )}
          </div>
        )}

        {primaryMap && (
          <div className="map-primary-section">
            <div className="map-section-label">主地图</div>
            {renderMapRow(primaryMap, true)}
          </div>
        )}

        {primaryMap && <div className="map-section-divider" />}

        {pinnedMaps.length > 0 && (
          <div className="map-pinned-section">
            <div className="map-section-label">置顶</div>
            <div className="map-pinned-row">{pinnedMaps.map(renderPinnedCard)}</div>
          </div>
        )}

        {pinnedMaps.length > 0 && <div className="map-section-divider" />}

        {(primaryMap || pinnedMaps.length > 0) && restMaps.length > 0 && (
          <div className="map-section-label">全部地图</div>
        )}

        {restMaps.map((map) => renderMapRow(map))}
      </div>

      {activeMap && (
        <div className="map-layer-panel">
          <button
            type="button"
            className="map-layer-head"
            onClick={() => setLayersOpen((value) => !value)}
          >
            <Layers size={12} />
            <span>图层</span>
            <span className="map-layer-count">{layerRows.length}</span>
            {layersOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </button>
          {layersOpen && (
            <div className="map-layer-list">
              {layerRows.map((layer) => (
                <div className={`map-layer-row${layer.error ? ' has-error' : ''}`} key={layer.id}>
                  <button
                    type="button"
                    className="map-layer-eye"
                    title={layer.visible ? '隐藏图层' : '显示图层'}
                    onClick={() => onToggleLayer(layer.id, !layer.visible)}
                  >
                    {layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                  <span className="map-layer-name">{mapLayerLabel(layer.id)}</span>
                  <span className="map-layer-total">{layer.features.length}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}