import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, FileText, Loader2, Search } from 'lucide-react';
import type { FileNode, SectionInfo } from '@shared/types';

interface Props {
  open: boolean;
  sections: SectionInfo[];
  currentPath: string;
  onSelect: (path: string) => void;
  onClear: () => void;
  onClose: () => void;
}

interface DocumentItem {
  path: string;
  name: string;
  sectionId: string;
  sectionTitle: string;
  sectionOrder: number;
}

function collectDocuments(
  nodes: FileNode[],
  section: SectionInfo,
  sectionOrder: number,
  output: DocumentItem[]
): void {
  for (const node of nodes) {
    if (node.kind === 'directory') {
      if (node.children) {
        collectDocuments(node.children, section, sectionOrder, output);
      }
      continue;
    }
    if (!/\.(md|markdown)$/i.test(node.name)) {
      continue;
    }
    output.push({
      path: node.path,
      name: node.name,
      sectionId: section.id,
      sectionTitle: section.title,
      sectionOrder
    });
  }
}

export function DocumentPickerDialog({
  open,
  sections,
  currentPath,
  onSelect,
  onClear,
  onClose
}: Props) {
  const [query, setQuery] = useState('');
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setQuery('');
    setLoading(true);
    setError(null);
    let alive = true;
    const targets = sections
      .map((section, index) => ({ section, index }))
      .filter(({ section }) => section.exists);
    void Promise.all(
      targets.map(async ({ section, index }) => {
        try {
          const tree = await window.worlder.listTree(section.id);
          const items: DocumentItem[] = [];
          collectDocuments(tree, section, index, items);
          return items;
        } catch {
          return [];
        }
      })
    )
      .then((groups) => {
        if (!alive) {
          return;
        }
        setDocuments(
          groups
            .flat()
            .sort(
              (a, b) =>
                a.sectionOrder - b.sectionOrder ||
                a.path.localeCompare(b.path, 'zh-CN')
            )
        );
      })
      .catch((loadError) => {
        if (alive) {
          setError(loadError instanceof Error ? loadError.message : String(loadError));
        }
      })
      .finally(() => {
        if (alive) {
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [open, sections]);

  const filtered = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) {
      return documents;
    }
    return documents.filter(
      (item) =>
        item.path.toLowerCase().includes(value) ||
        item.name.toLowerCase().includes(value) ||
        item.sectionTitle.toLowerCase().includes(value)
    );
  }, [documents, query]);

  const groups = useMemo(() => {
    const result: Array<{ id: string; title: string; documents: DocumentItem[] }> = [];
    for (const item of filtered) {
      let group = result.find((entry) => entry.id === item.sectionId);
      if (!group) {
        group = { id: item.sectionId, title: item.sectionTitle, documents: [] };
        result.push(group);
      }
      group.documents.push(item);
    }
    return result;
  }, [filtered]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="modal-overlay"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="modal document-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="document-picker-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            onClose();
          }
        }}
      >
        <h2 id="document-picker-title" className="modal-title">
          选择关联文档
        </h2>
        <p className="modal-description">
          只显示世界目录内的 Markdown 文件, 选择后保存为相对路径.
        </p>

        <div className="document-picker-search">
          <Search size={13} />
          <input
            value={query}
            autoFocus
            placeholder="搜索文件名或相对路径"
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <div className="document-picker-list">
          {loading && (
            <div className="document-picker-state">
              <Loader2 size={15} className="spin" />
              <span>正在扫描世界文档</span>
            </div>
          )}
          {error && !loading && (
            <div className="document-picker-state error">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}
          {!loading && !error && filtered.length === 0 && (
            <div className="document-picker-state">
              <span>没有匹配的 Markdown 文档</span>
            </div>
          )}
          {!loading &&
            !error &&
            groups.map((group) => (
              <div className="document-picker-group" key={group.id}>
                <div className="document-picker-group-title">{group.title}</div>
                {group.documents.map((item) => (
                  <button
                    type="button"
                    className={`document-picker-item${
                      item.path === currentPath ? ' active' : ''
                    }`}
                    key={item.path}
                    onClick={() => {
                      onSelect(item.path);
                      onClose();
                    }}
                  >
                    <FileText size={14} />
                    <span className="document-picker-item-text">
                      <span className="document-picker-item-name">
                        {item.name.replace(/\.(md|markdown)$/i, '')}
                      </span>
                      <span className="document-picker-item-path">{item.path}</span>
                    </span>
                  </button>
                ))}
              </div>
            ))}
        </div>

        <div className="modal-actions document-picker-actions">
          {currentPath && (
            <button
              type="button"
              className="button danger"
              onClick={() => {
                onClear();
                onClose();
              }}
            >
              清除关联
            </button>
          )}
          <button type="button" className="button" onClick={onClose}>
            取消
          </button>
        </div>
      </div>
    </div>
  );
}