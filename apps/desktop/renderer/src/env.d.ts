import type { AuthBridges, MyroomsBridge } from '../../main/bridge-types';

declare global {
  interface Window extends AuthBridges {
    readonly myrooms: MyroomsBridge;
  }
}
