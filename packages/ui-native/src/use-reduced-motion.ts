import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Preferência do app ("reduzir animações" sempre), além do que o sistema pede. */
let forced = false;
const listeners = new Set<() => void>();

/** Liga ou desliga o "reduzir animações" do app. Vale para todos os componentes já montados. */
export function setForcedReducedMotion(value: boolean): void {
  if (forced !== value) {
    forced = value;
    for (const listener of listeners) {
      listener();
    }
  }
}

/** `true` quando o sistema ou o app pedem menos movimento (começa `true` até saber, para não animar à toa). */
export function useReducedMotion(): boolean {
  const [system, setSystem] = useState(true);
  const [override, setOverride] = useState(forced);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setSystem);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystem);
    const onForced = () => setOverride(forced);
    listeners.add(onForced);
    onForced();
    return () => {
      subscription.remove();
      listeners.delete(onForced);
    };
  }, []);
  return system || override;
}
