import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  ChevronRight,
  FolderTree,
  Loader2,
  Plus,
  RefreshCw
} from 'lucide-react';
import type {
  CreatureSnapshot,
  CreatureSpeciesNode,
  SectionInfo
} from '@shared/types';
import { assetUrl } from '@shared/api';
import { creatureTreeLevelCounts, normalizeCreatureLevels } from '@shared/creatures';

interface Props {
  section: SectionInfo;
  snapshot: CreatureSnapshot | null;
  loading: boolean;
  error: string | null;
  onOpenFile: (path: string) => void;
  onCreateCreature: () => void;
  onRefresh: () => void;
}

function OverviewMark({ node }: { node: CreatureSpeciesNode }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [node.imagePath]);

  return (
    <span className="creature-overview-mark">
      {node.imagePath && !failed ? (
        <img
          src={assetUrl(node.imagePath)}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <span>{node.name.trim().slice(0, 1) || '?'}</span>
      )}
    </span>
  );
}

export function CreatureOverview({
  section,
  snapshot,
  loading,
  error,
  onOpenFile,
  onCreateCreature,
  onRefresh
}: Props) {
  const levels = snapshot?.levels ?? normalizeCreatureLevels(section.levels);
  const species = useMemo(
    () => [...(snapshot?.species ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
    [snapshot]
  );
  const levelCounts = useMemo(
    () =>
      snapshot
        ? creatureTreeLevelCounts(snapshot.tree, snapshot.levels, snapshot.species.length)
        : [],
    [snapshot]
  );
  const warnings = useMemo(() => {
    if (!snapshot) {
      return [];
    }
    return [
      ...snapshot.warnings,
      ...snapshot.species.flatMap((item) => [
        ...item.warnings.map((warning) => `${item.name}: ${warning}`),
        ...(item.error ? [`${item.name}: ${item.error}`] : [])
      ])
    ];
  }, [snapshot]);
  const featured = species.slice(0, 18);
  const invalidCount = species.filter((item) => !item.baseExists).length;
  const validCount = species.length - invalidCount;

  return (
    <div className="creature-overview">
      <div className="creature-overview-inner">
        <header className="creature-overview-head">
          <div className="creature-overview-title-block">
            <div className="home-eyebrow">生物分类</div>
            <h1 className="creature-overview-title">
              <span className="creature-overview-icon">
                <Bug size={22} />
              </span>
              {section.title}
            </h1>
            <p className="creature-overview-subtitle">
              {snapshot
                ? `${validCount} 个物种${invalidCount > 0 ? `, ${invalidCount} 个待修复` : ''}, ${snapshot.tree.taxonCount} 个分类, 固定 ${levels.length} 级`
                : '用七级分类整理物种, 每个物种拥有独立的基础档案.'}
            </p>
          </div>
          <div className="creature-overview-actions">
            <button type="button" className="button" onClick={onRefresh} disabled={loading}>
              {loading ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
              刷新
            </button>
            <button type="button" className="button primary" onClick={onCreateCreature}>
              <Plus size={14} />
              新建物种
            </button>
          </div>
        </header>

        {error && !snapshot && (
          <div className="creature-overview-empty">
            <AlertTriangle size={20} />
            <span>{error}</span>
            <button type="button" className="button small" onClick={onRefresh}>
              重试
            </button>
          </div>
        )}

        {loading && !snapshot && (
          <div className="creature-overview-empty">
            <span className="spinner" />
            <span>正在载入分类树</span>
          </div>
        )}

        {snapshot && (
          <>
            <section className="creature-level-strip">
              {levelCounts.map((item, index) => (
                <div className="creature-level-card" key={`${item.level}-${index}`}>
                  <span className="creature-level-index">{index + 1}</span>
                  <span className="creature-level-name">{item.level}</span>
                  <span className="creature-level-count">{item.count}</span>
                </div>
              ))}
            </section>

            {warnings.length > 0 && (
              <section className="creature-overview-warning">
                <div className="creature-overview-warning-head">
                  <AlertTriangle size={13} />
                  <span>{warnings.length} 条结构提示</span>
                </div>
                <ul>
                  {warnings.slice(0, 5).map((warning, index) => (
                    <li key={`${warning}-${index}`}>{warning}</li>
                  ))}
                  {warnings.length > 5 && <li>还有 {warnings.length - 5} 条, 在左侧提示中查看</li>}
                </ul>
              </section>
            )}

            {featured.length > 0 && (
              <section className="creature-species-section">
                <div className="home-section-head">
                  <h2>物种索引</h2>
                  <span className="muted">
                    {validCount} 个物种
                    {invalidCount > 0 ? `, ${invalidCount} 个待修复` : ''}
                  </span>
                </div>
                <div className="creature-species-grid">
                  {featured.map((node) => (
                    <button
                      type="button"
                      className={`creature-species-card${node.baseExists ? '' : ' invalid'}`}
                      key={node.path}
                      title={node.path}
                      onClick={() => onOpenFile(node.basePath)}
                      disabled={!node.baseExists}
                    >
                      <OverviewMark node={node} />
                      <span className="creature-species-card-body">
                        <span className="creature-species-card-name">{node.name}</span>
                        <span className="creature-species-card-path">
                          {node.taxonPath.map((part, index) => (
                            <span key={`${part}-${index}`}>
                              {index > 0 && <ChevronRight size={10} />}
                              {part}
                            </span>
                          ))}
                        </span>
                        <span className="creature-species-card-summary">
                          {!node.baseExists
                            ? '基础档案缺失, 可以在系统中显示后补上.'
                            : node.error
                              ? '基础档案解析失败, 打开文件修复.'
                              : node.summary || node.habitat || '还没有简介'}
                        </span>
                        {(node.diet || node.danger) && (
                          <span className="creature-species-card-meta">
                            {[node.diet, node.danger].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
                {species.length > featured.length && (
                  <div className="creature-overview-more">
                    还有 {species.length - featured.length} 个物种, 在左侧分类树中查看.
                  </div>
                )}
              </section>
            )}

            {species.length === 0 && (
              <section className="creature-overview-empty">
                <span className="creature-overview-empty-icon">
                  <FolderTree size={24} />
                </span>
                <h2>七级分类树已经准备好</h2>
                <p>从一个物种开始, 缺失的分类目录会自动创建.</p>
                <button type="button" className="button primary" onClick={onCreateCreature}>
                  <Plus size={14} />
                  新建第一个物种
                </button>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}