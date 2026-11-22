import {
  ArrowRight,
  BookOpen,
  Bug,
  CalendarDays,
  Clock3,
  FileText,
  FolderOpen,
  GitBranch,
  Map,
  Plus,
  Settings,
  Sparkles,
  SquareArrowOutUpRight
} from 'lucide-react';
import type { GitStatusData, SectionInfo, WorldInfo } from '@shared/types';
import nekoCraftMark from '../assets/nekocraft.png';

interface Props {
  world: WorldInfo;
  section: SectionInfo | null;
  recentFiles: string[];
  gitStatus: GitStatusData | null;
  onOpenSection: () => void;
  onOpenFile: (path: string) => void;
  onCreateEntry: () => void;
  onOpenGit: () => void;
  onOpenSettings: () => void;
  onOpenWorld: () => void;
  onRevealWorld: () => void;
}

function fileName(path: string): string {
  return path.split('/').pop() ?? path;
}

function sectionSummary(section: SectionInfo | null): string {
  if (!section) {
    return '板块目录缺失';
  }
  if (section.preset === 'character') {
    return `${section.entryCount} 个角色`;
  }
  if (section.preset === 'city') {
    return `${section.entryCount} 座城市`;
  }
  if (section.preset === 'history') {
    return `${section.entryCount} 个事件`;
  }
  if (section.preset === 'creature') {
    return `${section.entryCount} 个物种`;
  }
  if (section.preset === 'map') {
    return `${section.entryCount} 张地图`;
  }
  return `${section.entryCount} 个文件`;
}

function sectionDescription(section: SectionInfo | null): string {
  if (section?.preset === 'character') {
    return '角色卡片、筛选和资料树。选中角色后展开基础档案与子文档。';
  }
  if (section?.preset === 'city') {
    return '城市卡片、筛选和资料树。人口、地位和立场都可以作为线索。';
  }
  if (section?.preset === 'history') {
    return '历史时间线、未来与未知事件, 以及独立的世界历法。';
  }
  if (section?.preset === 'creature') {
    return '七级分类树, 物种档案和栖息地标签. 按当前层级整理生物.';
  }
  if (section?.preset === 'map') {
    return '图片底图, 城市地标和矢量图层. 点击地标查看卡片并跳转文档.';
  }
  return 'Markdown 文档、YAML 属性和文件树。基础板块是整个世界的起点。';
}

function createLabel(section: SectionInfo | null): string {
  if (section?.preset === 'character') {
    return '新建角色';
  }
  if (section?.preset === 'city') {
    return '新建城市';
  }
  if (section?.preset === 'history') {
    return '打开日历';
  }
  if (section?.preset === 'creature') {
    return '新建物种';
  }
  if (section?.preset === 'map') {
    return '新建地图';
  }
  return '新建文档';
}

export function HomeView({
  world,
  section,
  recentFiles,
  gitStatus,
  onOpenSection,
  onOpenFile,
  onCreateEntry,
  onOpenGit,
  onOpenSettings,
  onOpenWorld,
  onRevealWorld
}: Props) {
  const changes = gitStatus
    ? new Set(gitStatus.changes.map((change) => change.path)).size
    : 0;
  const branch = gitStatus?.isRepo
    ? gitStatus.detached
      ? '分离 HEAD'
      : gitStatus.branch ?? '未命名分支'
    : 'Git 未初始化';

  return (
    <div className="home-view">
      <div className="home-inner">
        <header className="home-header">
          <div>
            <div className="home-eyebrow">世界观工作区</div>
            <h1 className="home-title">{world.title}</h1>
            <p className="home-subtitle">
              从一个板块开始。所有改动都会留在本地, 版本历史由 Git 记录。
            </p>
          </div>
          <div className="home-header-actions">
            <button type="button" className="button" onClick={onRevealWorld}>
              <FolderOpen size={14} />
              在系统中显示
            </button>
            <button type="button" className="button" onClick={onOpenWorld}>
              <SquareArrowOutUpRight size={14} />
              打开世界
            </button>
            <button type="button" className="button" onClick={onOpenSettings}>
              <Settings size={14} />
              设置
            </button>
          </div>
        </header>

        <div className="home-grid">
          <section className="home-card">
            <div className="home-card-head">
              <span className="home-card-icon">
                {section?.preset === 'history' ? (
                  <Clock3 size={18} />
                ) : section?.preset === 'creature' ? (
                  <Bug size={18} />
                ) : section?.preset === 'map' ? (
                  <Map size={18} />
                ) : (
                  <BookOpen size={18} />
                )}
              </span>
              <div>
                <h2>{section?.title ?? '基础'}</h2>
                <p>{sectionSummary(section)}</p>
              </div>
            </div>
            <p className="home-card-body">{sectionDescription(section)}</p>
            <div className="home-card-actions">
              <button type="button" className="button primary small" onClick={onOpenSection}>
                打开板块
                <ArrowRight size={12} />
              </button>
              <button
                type="button"
                className="button small"
                onClick={onCreateEntry}
                disabled={!section}
              >
                {section?.preset === 'history' ? (
                  <CalendarDays size={12} />
                ) : section?.preset === 'creature' ? (
                  <Bug size={12} />
                ) : section?.preset === 'map' ? (
                  <Map size={12} />
                ) : (
                  <Plus size={12} />
                )}
                {createLabel(section)}
              </button>
            </div>
          </section>

          <section className="home-card">
            <div className="home-card-head">
              <span className="home-card-icon git">
                <GitBranch size={18} />
              </span>
              <div>
                <h2>版本历史</h2>
                <p>{branch}</p>
              </div>
            </div>
            <p className="home-card-body">
              {changes > 0
                ? `${changes} 个文件有未提交的更改。`
                : gitStatus?.isRepo
                  ? '工作区干净, 可以继续写作。'
                  : '初始化 Git 后, 每次提交都是一个可回滚的检查点。'}
            </p>
            <div className="home-card-actions">
              <button type="button" className="button small" onClick={onOpenGit}>
                打开 Git
                <ArrowRight size={12} />
              </button>
            </div>
          </section>
        </div>

        <section className="home-recent">
          <div className="home-section-head">
            <h2>最近编辑</h2>
            {recentFiles.length === 0 && <span className="muted">打开一个文档后会显示在这里</span>}
          </div>
          {recentFiles.length > 0 ? (
            <div className="home-recent-list">
              {recentFiles.slice(0, 8).map((path) => (
                <button
                  key={path}
                  type="button"
                  className="home-recent-row"
                  onClick={() => onOpenFile(path)}
                  title={path}
                >
                  <FileText size={14} />
                  <span className="home-recent-name">{fileName(path)}</span>
                  <span className="home-recent-path">{path.split('/').slice(0, -1).join('/')}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="home-hint">
              <Sparkles size={15} />
              <span>提示: 用 Ctrl+B 收起或展开侧栏, 用 Ctrl+Shift+F 搜索全文。</span>
            </div>
          )}
        </section>

        <footer className="home-credit">
          <img
            className="home-credit-mark"
            src={nekoCraftMark}
            alt=""
            draggable={false}
          />
          <span>NekoCraft</span>
        </footer>
      </div>
    </div>
  );
}