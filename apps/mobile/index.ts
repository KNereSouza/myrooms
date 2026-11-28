// Polyfills nativos ANTES de qualquer import que use Web Crypto / WebRTC.
import { install as installQuickCrypto } from 'react-native-quick-crypto';

installQuickCrypto();

import { registerGlobals } from '@livekit/react-native';
import { registerRootComponent } from 'expo';
import { App } from './src/app';

registerGlobals();
registerRootComponent(App);
