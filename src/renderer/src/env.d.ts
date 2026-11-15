import type { WorlderApi } from '@shared/api';

declare global {
  interface Window {
    worlder: WorlderApi;
  }
}

export {};