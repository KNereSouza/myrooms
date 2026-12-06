import { create } from 'zustand';

interface CryptoSessionState {
  /** Chave privada ECDH desbloqueada pela frase-senha — apenas em memória, nunca persistida. */
  privateKey: CryptoKey | null;
  setPrivateKey(key: CryptoKey | null): void;
}

/** Chave privada E2EE em memória (nunca persistida). Some ao fechar o app. */
export const useCryptoSession = create<CryptoSessionState>((set) => ({
  privateKey: null,
  setPrivateKey: (privateKey) => set({ privateKey }),
}));
