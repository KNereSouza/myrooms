import { CALL_ICON_SIZE, type CallIconName, callIcons } from '@myrooms/design-tokens';
import Svg, { Path } from 'react-native-svg';

/** Ícone de traço da chamada (ADR 014): decorativo; `color` vem do tema. */
export function CallIcon({
  name,
  color,
  size = 22,
}: {
  name: CallIconName;
  color: string;
  size?: number;
}) {
  return (
    <Svg
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      width={size}
      height={size}
      viewBox={`0 0 ${CALL_ICON_SIZE} ${CALL_ICON_SIZE}`}
      fill="none"
      stroke={color}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {callIcons[name].map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}
