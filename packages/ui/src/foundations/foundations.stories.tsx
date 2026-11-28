import {
  type ColorToken,
  colors,
  colorUsage,
  contrastRatio,
  fontSize,
  spacing,
  THEMES,
} from '@myrooms/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Heading } from '../heading/heading';

const meta = {
  title: 'Fundamentos',
  tags: ['!autodocs'],
  parameters: { layout: 'padded' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const COLOR_TOKENS = Object.keys(colorUsage) as ColorToken[];

/** As 7 cores: 5 da marca (monocromáticas) + 2 extensões semânticas do myrooms. */
export const Cores: Story = {
  render: () => (
    <div className="max-w-3xl space-y-4">
      <Heading level={1}>cores</Heading>
      <div className="divide-y divide-border border border-border">
        {COLOR_TOKENS.map((token) => (
          <div
            key={token}
            className="grid grid-cols-[8rem_1fr] gap-4 p-4 sm:grid-cols-[8rem_10rem_1fr]"
          >
            <div className="space-y-1">
              <p className="font-bold text-fg">{token}</p>
              <p className="text-2xs text-muted">
                bg-{token} · text-{token}
              </p>
            </div>
            <div className="flex gap-2">
              {THEMES.map((theme) => (
                <div key={theme} className="space-y-1">
                  <div
                    className="size-10 border border-border"
                    style={{ backgroundColor: colors[theme][token] }}
                  />
                  <p className="text-2xs text-muted">{colors[theme][token]}</p>
                  <p className="text-2xs text-muted">
                    {contrastRatio(colors[theme][token], colors[theme].bg).toFixed(1)}:1
                  </p>
                </div>
              ))}
            </div>
            <p className="col-span-2 text-xs text-muted sm:col-span-1">{colorUsage[token]}</p>
          </div>
        ))}
      </div>
    </div>
  ),
};

export const Tipografia: Story = {
  render: () => (
    <div className="max-w-3xl space-y-4">
      <Heading level={1}>tipografia</Heading>
      <p className="text-xs text-muted">Space Mono 400/700 para tudo. Negrito é a única ênfase.</p>
      <div className="divide-y divide-border border border-border">
        {Object.entries(fontSize).map(([name, px]) => (
          <div key={name} className="flex items-baseline gap-4 p-4">
            <p className="w-20 shrink-0 text-2xs text-muted">
              text-{name} · {px}px
            </p>
            <p className="truncate text-fg" style={{ fontSize: px }}>
              &gt; sala criptografada ponta a ponta
            </p>
          </div>
        ))}
      </div>
    </div>
  ),
};

export const Espacamento: Story = {
  name: 'Espaçamento',
  render: () => (
    <div className="max-w-3xl space-y-4">
      <Heading level={1}>espaçamento</Heading>
      <div className="space-y-2">
        {Object.entries(spacing).map(([step, px]) => (
          <div key={step} className="flex items-center gap-4">
            <p className="w-24 text-2xs text-muted">
              {step} · {px}px
            </p>
            <div className="h-3 bg-fg" style={{ width: px }} />
          </div>
        ))}
      </div>
    </div>
  ),
};
