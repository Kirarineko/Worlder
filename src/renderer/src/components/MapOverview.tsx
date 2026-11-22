import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Compass,
  Loader2,
  Map as MapIcon,
  Plus,
  RefreshCw
} from 'lucide-react';
import type { MapSnapshot, MapSummary, SectionInfo } from '@shared/types';
import { assetUrl } from '@shared/api';

interface Props {
  section: SectionInfo;
  snapshot: MapSnapshot | null;
  loading: boolean;
  error: string | null;
  onCreateMap: () => void;
  onOpenMap: (slug: string) => void;
  onRefresh: () => void;
  onMapMenu: (event: React.MouseEvent, map: MapSummary) => void;
}

function MapCover({ map }: { map: MapSummary }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [map.imagePath]);

  return (
    <span className="map-cover">
      {map.imagePath && !failed ? (
        <img
          src={assetUrl(map.imagePath)}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="map-cover-fallback">
          <MapIcon size={24} />
        </span>
      )}
    </span>
  );
}

export function MapOverview({
  section,
  snapshot,
  loading,
  error,
  onCreateMap,
  onOpenMap,
  onRefresh,
  onMapMenu
}: Props) {
  const [noticeOpen, setNoticeOpen] = useState(false);
  const maps = snapshot?.maps ?? [];
  const brokenCount = maps.filter((map) => map.error).length;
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
  const featureCount = maps.reduce((total, map) => total + map.featureCount, 0);

  return (
    <div className="map-overview">
      <div className="map-overview-inner">
        <header className="map-overview-head">
          <div className="map-overview-title-block">
            <div className="home-eyebrow">地图工作台</div>
            <h1 className="map-overview-title">
              <span className="map-overview-icon">
                <Compass size={22} />
              </span>
              {section.title}
            </h1>
            <p className="map-overview-subtitle">
              {snapshot
                ? `${maps.length} 张地图, ${featureCount} 个要素${
                    brokenCount > 0 ? `, ${brokenCount} 张待修复` : ''
                  }`
                : '导入底图, 在城市与地标之间组织整个世界.'}
            </p>
          </div>
          <div className="map-overview-actions">
            <button type="button" className="button" onClick={onRefresh} disabled={loading}>
              {loading ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
              刷新
            </button>
            <button type="button" className="button primary" onClick={onCreateMap}>
              <Plus size={14} />
              新建地图
            </button>
          </div>
        </header>

        {error && !snapshot && (
          <div className="map-overview-error">
            <AlertTriangle size={15} />
            <span>{error}</span>
            <button type="button" className="button small" onClick={onRefresh}>
              重试
            </button>
          </div>
        )}

        {warnings.length > 0 && (
          <div className="map-overview-notice">
            <button
              type="button"
              className="map-overview-notice-head"
              onClick={() => setNoticeOpen((value) => !value)}
            >
              <AlertTriangle size={13} />
              <span>{warnings.length} 条地图提示</span>
              {noticeOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </button>
            {noticeOpen && (
              <ul>
                {warnings.slice(0, 12).map((warning, index) => (
                  <li key={`${warning}-${index}`}>{warning}</li>
                ))}
                {warnings.length > 12 && <li>还有 {warnings.length - 12} 条</li>}
              </ul>
            )}
          </div>
        )}

        {loading && !snapshot && (
          <div className="map-overview-loading">
            <span className="spinner" />
            <span>正在载入地图</span>
          </div>
        )}

        {!loading && !error && maps.length === 0 && (
          <div className="map-overview-empty">
            <span className="map-overview-empty-icon">
              <MapIcon size={30} />
            </span>
            <h2>还没有地图</h2>
            <p>导入一张 PNG, JPG, WebP 或 GIF 作为底图, 再添加城市, 地标和道路.</p>
            <button type="button" className="button primary" onClick={onCreateMap}>
              <Plus size={14} />
              新建地图
            </button>
          </div>
        )}

        {maps.length > 0 && (
          <div className="map-grid">
            {maps.map((map) => (
              <article
                className={`map-card${map.error ? ' has-error' : ''}`}
                key={map.slug}
                onContextMenu={(event) => onMapMenu(event, map)}
              >
                <button
                  type="button"
                  className="map-card-main"
                  onClick={() => onOpenMap(map.slug)}
                  title={map.error ?? map.title}
                >
                  <MapCover map={map} />
                  <span className="map-card-body">
                    <span className="map-card-title-row">
                      <span className="map-card-title">{map.title}</span>
                      {map.error && <AlertTriangle size={12} />}
                    </span>
                    <span className="map-card-meta">
                      {map.error
                        ? '配置损坏'
                        : `${map.featureCount} 个要素`}
                      {!map.error && map.imageWidth && map.imageHeight
                        ? ` · ${map.imageWidth} x ${map.imageHeight}`
                        : ''}
                    </span>
                    <span className="map-card-tags">
                      <span>{map.layerCount} 个图层</span>
                      {map.pointCount > 0 && <span>{map.pointCount} 个地点</span>}
                    </span>
                  </span>
                </button>
              </article>
            ))}
          </div>
        )}

        {maps.length > 0 && (
          <div className="map-overview-tips">
            <div>
              <strong>从底图开始</strong>
              <span>地图使用图片像素坐标, 换底图时保持地图坐标不变.</span>
            </div>
            <div>
              <strong>地标连接文档</strong>
              <span>城市和地标可以关联任意板块的 Markdown 文档.</span>
            </div>
            <div>
              <strong>子地图导航</strong>
              <span>地标可以挂接多张子地图, 在卡片里直接进入.</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}