import { CALL_ICON_SIZE, type CallIconName, callIcons } from '@myrooms/design-tokens';

/** Ícone de traço da chamada (ADR 014): decorativo, herda a cor do texto (`currentColor`). */
export function CallIcon({ name, size = 20 }: { name: CallIconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${CALL_ICON_SIZE} ${CALL_ICON_SIZE}`}
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {callIcons[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
