import { BookOpenText, FolderOpen, Loader2, Plus } from 'lucide-react';
import type { AppVersions, RecentWorld } from '@shared/types';
import { formatAppVersion } from '@shared/version';
import worlderLogo from '../assets/worlder-logo.png';

interface Props {
  loading: boolean;
  error: string | null;
  recent: RecentWorld[];
  busy: boolean;
  gitVersion: string | null;
  versions: AppVersions | null;
  onCreate: () => void;
  onOpen: () => void;
  onOpenRecent: (path: string) => void;
}

export function WelcomeScreen({
  loading,
  error,
  recent,
  busy,
  gitVersion,
  versions,
  onCreate,
  onOpen,
  onOpenRecent
}: Props) {
  if (loading) {
    return (
      <div className="welcome loading-welcome">
        <div className="welcome-splash">
          <img
            src={worlderLogo}
            alt=""
            className="welcome-splash-logo"
            draggable={false}
          />
          <span>正在打开 Worlder</span>
          <Loader2 size={16} className="spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="welcome">
      <div className="welcome-inner">
        <div className="welcome-mark">
          <img
            src={worlderLogo}
            alt=""
            className="welcome-logo"
            draggable={false}
          />
        </div>
        <h1 className="welcome-title">Worlder</h1>
        <div className="welcome-actions">
          <button type="button" className="button primary large" onClick={onCreate} disabled={busy}>
            {busy ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
            新建世界
          </button>
          <button type="button" className="button large" onClick={onOpen} disabled={busy}>
            <FolderOpen size={14} />
            打开世界
          </button>
        </div>

        {error && <div className="welcome-error">{error}</div>}
        {!gitVersion && (
          <div className="welcome-warning">
            没有检测到 Git。文档仍可编辑, 但版本历史不可用。
          </div>
        )}

        {recent.length > 0 && (
          <section className="welcome-recent">
            <div className="welcome-section-title">最近打开</div>
            {recent.slice(0, 5).map((item) => (
              <button
                key={item.path}
                type="button"
                className="recent-world"
                onClick={() => onOpenRecent(item.path)}
                disabled={busy}
                title={item.path}
              >
                <span className="recent-world-icon">
                  <BookOpenText size={16} />
                </span>
                <span className="recent-world-main">
                  <span className="recent-world-title">{item.title}</span>
                  <span className="recent-world-path">{item.path}</span>
                </span>
              </button>
            ))}
          </section>
        )}

        <div className="welcome-footer">
          <span>{versions ? `Worlder ${formatAppVersion(versions.app)}` : 'Worlder'}</span>
          <span>{gitVersion ?? 'Git 不可用'}</span>
        </div>
      </div>
    </div>
  );
}