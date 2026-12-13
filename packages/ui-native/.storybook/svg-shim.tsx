import type { ReactNode, SVGProps } from 'react';

/**
 * `react-native-svg` no Storybook (navegador): `Svg` e `Path` viram `<svg>` e `<path>` do DOM. As props
 * de acessibilidade do React Native não existem no DOM e são descartadas.
 */
interface SvgProps extends SVGProps<SVGSVGElement> {
  accessibilityElementsHidden?: boolean;
  importantForAccessibility?: string;
  children?: ReactNode;
}

export default function Svg({
  accessibilityElementsHidden: _a,
  importantForAccessibility: _b,
  children,
  ...rest
}: SvgProps) {
  return (
    <svg aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export function Path(props: SVGProps<SVGPathElement>) {
  return <path {...props} />;
}
