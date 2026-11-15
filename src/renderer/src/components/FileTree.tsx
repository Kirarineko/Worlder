import { useRef } from 'react';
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
}

interface RowProps extends Omit<Props, 'nodes' | 'onBlankContextMenu'> {
  node: FileNode;
  depth: number;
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
  onContextMenu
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
        className={`tree-row ${selected ? 'selected' : ''} ${active ? 'active' : ''}`}
        style={{ paddingLeft: 6 + depth * 14 }}
        role="treeitem"
        aria-expanded={node.kind === 'directory' ? isOpen : undefined}
        aria-selected={active}
        data-tree-row="true"
        title={node.path}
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
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function FileTree({
  nodes,
  expanded,
  selectedPath,
  activePath,
  onToggleDirectory,
  onSelectPath,
  onOpenFile,
  onContextMenu,
  onBlankContextMenu
}: Props) {
  return (
    <div
      className="tree"
      role="tree"
      aria-label="文件"
      onContextMenu={(event) => {
        if (event.target === event.currentTarget) {
          onBlankContextMenu(event);
        }
      }}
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
        />
      ))}
      <div className="tree-blank" onContextMenu={onBlankContextMenu} />
    </div>
  );
}