import { EventEmitter } from 'node:events';
import { watch, type FSWatcher } from 'node:fs';
import { toPosixPath } from '../shared/paths';
import type { WorldChangeEvent, WorldInfo } from '../shared/types';
import { errorMessage } from './errors';
import { GitService } from './git';
import { WorldService } from './world';

export class Workspace extends EventEmitter<{ changed: [WorldChangeEvent] }> {
  readonly world = new WorldService();
  readonly git = new GitService();
  private watcher: FSWatcher | null = null;
  private timer: NodeJS.Timeout | null = null;
  private pendingPaths = new Set<string>();
  private pendingGit = false;

  async open(root: string): Promise<WorldInfo> {
    this.stopWatcher();
    try {
      const info = await this.world.open(root);
      this.git.setRoot(this.world.root);
      this.startWatcher();
      return info;
    } catch (error) {
      if (this.world.isOpen) {
        this.startWatcher();
      }
      throw error;
    }
  }

  async create(root: string): Promise<WorldInfo> {
    this.stopWatcher();
    try {
      const info = await this.world.create(root);
      this.git.setRoot(this.world.root);
      try {
        await this.git.init();
        await this.git.initializeWorldCommit();
      } catch (error) {
        console.warn('Git initialization failed:', errorMessage(error));
      }
      this.startWatcher();
      return info;
    } catch (error) {
      if (this.world.isOpen) {
        this.startWatcher();
      }
      throw error;
    }
  }

  close(): void {
    this.stopWatcher();
    this.world.close();
    this.git.clear();
  }

  private startWatcher(): void {
    if (!this.world.isOpen) {
      return;
    }
    try {
      this.watcher = watch(this.world.root, { recursive: true }, (_event, filename) => {
        if (!filename) {
          this.pendingGit = true;
          return;
        }
        const relative = toPosixPath(String(filename));
        if (relative === '.git' || relative.startsWith('.git/')) {
          this.pendingGit = true;
          return;
        }
        if (relative === '.worlder' || relative.startsWith('.worlder/')) {
          return;
        }
        if (this.pendingPaths.size < 500) {
          this.pendingPaths.add(relative);
        }
        this.pendingGit = true;
        this.schedule();
      });
      this.watcher.on('error', (error) => {
        console.warn('World watcher error:', errorMessage(error));
      });
    } catch (error) {
      console.warn('Failed to watch world directory:', errorMessage(error));
    }
  }

  private schedule(): void {
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      const paths = [...this.pendingPaths];
      const gitChanged = this.pendingGit;
      this.pendingPaths.clear();
      this.pendingGit = false;
      this.emit('changed', { paths, gitChanged });
    }, 320);
  }

  private stopWatcher(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.watcher?.close();
    this.watcher = null;
    this.pendingPaths.clear();
    this.pendingGit = false;
  }
}