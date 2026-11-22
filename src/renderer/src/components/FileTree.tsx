import { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  File,
  FileCode2,
  FileImage,
  FileJson,
  FileText,
  Folder,
  FolderOpen
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { FileNode } from '@shared/types';
import { dirnameWorldPath } from '@shared/paths';

function iconFor(node: FileNode, expanded: boolean): LucideIcon {
  if (node.kind === 'directory') {
    return expanded ? FolderOpen : Folder;
  }
  const extension = node.name.split('.').pop()?.toLowerCase() ?? '';
  if (['md', 'markdown', 'mdx'].includes(extension)) {
    return FileText;
  }
  if (['json', 'yml', 'yaml'].includes(extension)) {
    return FileJson;
  }
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'svg', 'ico'].includes(extension)) {
    return FileImage;
  }
  if (['ts', 'tsx', 'js', 'jsx', 'css', 'html', 'py', 'rs', 'go', 'sh', 'ps1'].includes(extension)) {
    return FileCode2;
  }
  return File;
}

interface Props {
  nodes: FileNode[];
  expanded: Set<string>;
  selectedPath: string | null;
  activePath: string | null;
  onToggleDirectory: (path: string) => void;
  onSelectPath: (path: string) => void;
  onOpenFile: (path: string) => void;
  onContextMenu: (event: React.MouseEvent, node: FileNode) => void;
  onBlankContextMenu: (event: React.MouseEvent) => void;
  onMoveEntry?: (path: string, targetParentPath: string) => void;
  rootPath?: string;
}

interface TreeDragHandlers {
  draggingPath: string | null;
  dropTarget: string | null;
  onDragStart: (event: React.DragEvent<HTMLButtonElement>, node: FileNode) => void;
  onDragEnd: () => void;
  onDragOver: (event: React.DragEvent<HTMLButtonElement>, node: FileNode) => void;
  onDragLeave: (event: React.DragEvent<HTMLButtonElement>, node: FileNode) => void;
  onDrop: (event: React.DragEvent<HTMLButtonElement>, node: FileNode) => void;
}

interface RowProps
  extends Omit<Props, 'nodes' | 'onBlankContextMenu' | 'onMoveEntry' | 'rootPath'> {
  node: FileNode;
  depth: number;
  drag: TreeDragHandlers | null;
}

function TreeRow({
  node,
  depth,
  expanded,
  selectedPath,
  activePath,
  onToggleDirectory,
  onSelectPath,
  onOpenFile,
  onContextMenu,
  drag
}: RowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const isOpen = expanded.has(node.path);
  const Icon = iconFor(node, isOpen);
  const selected = selectedPath === node.path;
  const active = activePath === node.path;

  const focusSibling = (direction: 1 | -1) => {
    const rows = Array.from(
      containerRef.current
        ?.closest('.tree')
        ?.querySelectorAll<HTMLButtonElement>('[data-tree-row="true"]') ?? []
    );
    const index = rows.indexOf(document.activeElement as HTMLButtonElement);
    rows[index + direction]?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusSibling(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusSibling(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (node.kind === 'directory' && !isOpen) {
        onToggleDirectory(node.path);
      } else {
        focusSibling(1);
      }
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (node.kind === 'directory' && isOpen) {
        onToggleDirectory(node.path);
      }
    } else if (event.key === 'Home') {
      event.preventDefault();
      const rows = Array.from(
        containerRef.current
          ?.closest('.tree')
          ?.querySelectorAll<HTMLButtonElement>('[data-tree-row="true"]') ?? []
      );
      rows[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      const rows = Array.from(
        containerRef.current
          ?.closest('.tree')
          ?.querySelectorAll<HTMLButtonElement>('[data-tree-row="true"]') ?? []
      );
      rows[rows.length - 1]?.focus();
    }
  };

  return (
    <div ref={containerRef} role="none">
      <button
        type="button"
        className={`tree-row ${selected ? 'selected' : ''} ${active ? 'active' : ''} ${
          drag?.draggingPath === node.path ? 'dragging' : ''
        } ${drag?.dropTarget === node.path ? 'drop-target' : ''}`}
        style={{ paddingLeft: 6 + depth * 14 }}
        role="treeitem"
        aria-expanded={node.kind === 'directory' ? isOpen : undefined}
        aria-selected={active}
        data-tree-row="true"
        title={node.path}
        draggable={drag ? true : undefined}
        onClick={() => {
          onSelectPath(node.path);
          if (node.kind === 'directory') {
            onToggleDirectory(node.path);
          } else {
            onOpenFile(node.path);
          }
        }}
        onKeyDown={handleKeyDown}
        onContextMenu={(event) => onContextMenu(event, node)}
        onDragStart={drag ? (event) => drag.onDragStart(event, node) : undefined}
        onDragEnd={drag?.onDragEnd}
        onDragOver={drag ? (event) => drag.onDragOver(event, node) : undefined}
        onDragLeave={drag ? (event) => drag.onDragLeave(event, node) : undefined}
        onDrop={drag ? (event) => drag.onDrop(event, node) : undefined}
      >
        {node.kind === 'directory' ? (
          isOpen ? (
            <ChevronDown size={13} className="tree-chevron" />
          ) : (
            <ChevronRight size={13} className="tree-chevron" />
          )
        ) : (
          <span className="tree-chevron" />
        )}
        <Icon size={15} className={`tree-icon ${node.kind}`} />
        <span className="tree-name">{node.name}</span>
      </button>
      {node.kind === 'directory' && isOpen && node.children && node.children.length > 0 && (
        <div role="group">
          {node.children.map((child) => (
            <TreeRow
              key={child.path}
              node={child}
              depth={depth + 1}
              expanded={expanded}
              selectedPath={selectedPath}
              activePath={activePath}
              onToggleDirectory={onToggleDirectory}
              onSelectPath={onSelectPath}
              onOpenFile={onOpenFile}
              onContextMenu={onContextMenu}
              drag={drag}
            />
          ))}
        </div>
      )}
    </div>
  );
}

const DRAG_TYPE = 'application/x-worlder-path';

export function FileTree({
  nodes,
  expanded,
  selectedPath,
  activePath,
  onToggleDirectory,
  onSelectPath,
  onOpenFile,
  onContextMenu,
  onBlankContextMenu,
  onMoveEntry,
  rootPath
}: Props) {
  const dragPathRef = useRef<string | null>(null);
  const [draggingPath, setDraggingPath] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  const clearDrag = () => {
    dragPathRef.current = null;
    setDraggingPath(null);
    setDropTarget(null);
  };

  const canDropInto = (target: string): boolean => {
    const source = dragPathRef.current;
    if (!source || source === target) {
      return false;
    }
    if (target.startsWith(`${source}/`)) {
      return false;
    }
    return dirnameWorldPath(source) !== target;
  };

  const handleDragStart = (
    event: React.DragEvent<HTMLButtonElement>,
    node: FileNode
  ) => {
    dragPathRef.current = node.path;
    setDraggingPath(node.path);
    setDropTarget(null);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData(DRAG_TYPE, node.path);
    event.dataTransfer.setData('text/plain', node.path);
  };

  const handleRowDragOver = (
    event: React.DragEvent<HTMLButtonElement>,
    node: FileNode
  ) => {
    if (!dragPathRef.current) {
      return;
    }
    event.stopPropagation();
    if (node.kind !== 'directory' || !canDropInto(node.path)) {
      event.dataTransfer.dropEffect = 'none';
      setDropTarget(null);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget(node.path);
  };

  const handleRowDragLeave = (
    event: React.DragEvent<HTMLButtonElement>,
    node: FileNode
  ) => {
    const related = event.relatedTarget as Node | null;
    if (!related || !event.currentTarget.contains(related)) {
      setDropTarget((prev) => (prev === node.path ? null : prev));
    }
  };

  const handleRowDrop = (
    event: React.DragEvent<HTMLButtonElement>,
    node: FileNode
  ) => {
    const source = dragPathRef.current;
    if (!source) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (node.kind === 'directory' && canDropInto(node.path)) {
      onMoveEntry?.(source, node.path);
    }
    clearDrag();
  };

  const handleRootDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (!dragPathRef.current || !rootPath) {
      return;
    }
    const target = event.target as HTMLElement;
    if (target.closest('.tree-row')) {
      return;
    }
    if (!canDropInto(rootPath)) {
      event.dataTransfer.dropEffect = 'none';
      setDropTarget(null);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget(rootPath);
  };

  const handleRootDrop = (event: React.DragEvent<HTMLDivElement>) => {
    const source = dragPathRef.current;
    if (!source || !rootPath) {
      return;
    }
    const target = event.target as HTMLElement;
    if (target.closest('.tree-row')) {
      return;
    }
    event.preventDefault();
    if (canDropInto(rootPath)) {
      onMoveEntry?.(source, rootPath);
    }
    clearDrag();
  };

  const handleTreeDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    const related = event.relatedTarget as Node | null;
    if (!related || !event.currentTarget.contains(related)) {
      setDropTarget(null);
    }
  };

  const drag: TreeDragHandlers | null = onMoveEntry
    ? {
        draggingPath,
        dropTarget,
        onDragStart: handleDragStart,
        onDragEnd: clearDrag,
        onDragOver: handleRowDragOver,
        onDragLeave: handleRowDragLeave,
        onDrop: handleRowDrop
      }
    : null;

  return (
    <div
      className={`tree${rootPath && dropTarget === rootPath ? ' drop-target-root' : ''}`}
      role="tree"
      aria-label="文件"
      onContextMenu={(event) => {
        if (event.target === event.currentTarget) {
          onBlankContextMenu(event);
        }
      }}
      onDragOver={handleRootDragOver}
      onDragLeave={handleTreeDragLeave}
      onDrop={handleRootDrop}
    >
      {nodes.map((node) => (
        <TreeRow
          key={node.path}
          node={node}
          depth={0}
          expanded={expanded}
          selectedPath={selectedPath}
          activePath={activePath}
          onToggleDirectory={onToggleDirectory}
          onSelectPath={onSelectPath}
          onOpenFile={onOpenFile}
          onContextMenu={onContextMenu}
          drag={drag}
        />
      ))}
      <div className="tree-blank" onContextMenu={onBlankContextMenu} />
    </div>
  );
}