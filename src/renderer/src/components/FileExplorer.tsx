import { ChevronsDownUp, FilePlus2, FolderPlus, RefreshCw } from 'lucide-react';
import type { FileNode, SectionInfo } from '@shared/types';
import { dirnameWorldPath } from '@shared/paths';
import { FileTree } from './FileTree';

interface Props {
  section: SectionInfo | null;
  tree: FileNode[];
  loading: boolean;
  error: string | null;
  expanded: Set<string>;
  selectedPath: string | null;
  activePath: string | null;
  onToggleDirectory: (path: string) => void;
  onSelectPath: (path: string) => void;
  onOpenFile: (path: string) => void;
  onContextMenu: (
    event: React.MouseEvent,
    node: FileNode,
    selectedPaths?: string[]
  ) => void;
  onBlankContextMenu: (event: React.MouseEvent, parentPath: string) => void;
  onMoveEntry: (path: string, targetParentPath: string) => void;
  onNewFile: (parentPath: string) => void;
  onNewFolder: (parentPath: string) => void;
  onRefresh: () => void;
  onCollapseAll: () => void;
  renamingPath?: string | null;
  onRenameSubmit?: (path: string, name: string) => Promise<boolean> | boolean;
  onRenameCancel?: () => void;
}

function findNode(nodes: FileNode[], path: string): FileNode | null {
  for (const node of nodes) {
    if (node.path === path) {
      return node;
    }
    if (node.children) {
      const found = findNode(node.children, path);
      if (found) {
        return found;
      }
    }
  }
  return null;
}

export function FileExplorer({
  section,
  tree,
  loading,
  error,
  expanded,
  selectedPath,
  activePath,
  onToggleDirectory,
  onSelectPath,
  onOpenFile,
  onContextMenu,
  onBlankContextMenu,
  onMoveEntry,
  onNewFile,
  onNewFolder,
  onRefresh,
  onCollapseAll,
  renamingPath,
  onRenameSubmit,
  onRenameCancel
}: Props) {
  if (!section) {
    return (
      <div className="explorer">
        <div className="pane-header">
          <span className="pane-title">资源管理器</span>
        </div>
        <div className="explorer-empty">没有可用的板块</div>
      </div>
    );
  }

  const selectedNode = selectedPath ? findNode(tree, selectedPath) : null;
  const targetParent = selectedNode
    ? selectedNode.kind === 'directory'
      ? selectedNode.path
      : dirnameWorldPath(selectedNode.path) || section.path
    : section.path;

  return (
    <div className="explorer">
      <div className="pane-header">
        <span className="pane-title" title={section.path}>
          {section.title}
        </span>
        <span className="pane-count">{section.entryCount}</span>
        <span className="pane-actions">
          <button
            type="button"
            className="icon-button"
            title="新建文档"
            onClick={() => onNewFile(targetParent)}
          >
            <FilePlus2 size={15} />
          </button>
          <button
            type="button"
            className="icon-button"
            title="新建文件夹"
            onClick={() => onNewFolder(targetParent)}
          >
            <FolderPlus size={15} />
          </button>
          <button type="button" className="icon-button" title="刷新" onClick={onRefresh}>
            <RefreshCw size={14} />
          </button>
          <button
            type="button"
            className="icon-button"
            title="全部折叠"
            onClick={onCollapseAll}
          >
            <ChevronsDownUp size={15} />
          </button>
        </span>
      </div>
      {error && (
        <div className="explorer-error">
          <span>{error}</span>
          <button type="button" className="button small" onClick={onRefresh}>
            重试
          </button>
        </div>
      )}
      {loading && tree.length === 0 && (
        <div className="explorer-empty">
          <span className="spinner" />
          <span>正在载入文件</span>
        </div>
      )}
      {!loading && !error && tree.length === 0 && (
        <div className="explorer-empty">
          <span>这个板块还是空的</span>
          <button type="button" className="button primary small" onClick={() => onNewFile(section.path)}>
            新建文档
          </button>
        </div>
      )}
      {tree.length > 0 && (
        <FileTree
          nodes={tree}
          expanded={expanded}
          selectedPath={selectedPath}
          activePath={activePath}
          onToggleDirectory={onToggleDirectory}
          onSelectPath={onSelectPath}
          onOpenFile={onOpenFile}
          onContextMenu={onContextMenu}
          onBlankContextMenu={(event) => onBlankContextMenu(event, section.path)}
          onMoveEntry={onMoveEntry}
          rootPath={section.path}
          multiSelect
          renamingPath={renamingPath}
          onRenameSubmit={onRenameSubmit}
          onRenameCancel={onRenameCancel}
        />
      )}
    </div>
  );
}