import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** `true` quando o sistema pede menos movimento (começa `true` até saber, para não animar à toa). */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => subscription.remove();
  }, []);
  return reduced;
}
