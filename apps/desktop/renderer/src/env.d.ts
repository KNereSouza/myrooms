import type { MyroomsBridge } from '../../main/bridge-types';

declare global {
  interface Window {
    readonly myrooms: MyroomsBridge;
  }

  interface ImportMetaEnv {
    readonly VITE_API_URL?: string;
  }

  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}
