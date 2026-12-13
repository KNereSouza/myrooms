import { Pressable, View } from 'react-native';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';

export interface TabBarItem {
  id: string;
  /** Rótulo em minúsculas (`amigos`). */
  label: string;
  /** Contador já formatado (`3`, `99+`). */
  badge?: string | null | undefined;
  /** Leitura do contador (`2 pedidos`), anexada ao rótulo para leitores de tela. */
  badgeDescription?: string | undefined;
}

export interface TabBarProps {
  tabs: readonly TabBarItem[];
  activeId: string;
  onSelect: (id: string) => void;
}

/**
 * Abas embaixo (mobile): `[salas]  amigos 2  conta`. A ativa vai entre colchetes e em `fg`; o
 * contador é texto. Cada aba é `tab` com `selected` e lê o contador ("amigos, 2 pedidos").
 */
export function TabBar({ tabs, activeId, onSelect }: TabBarProps) {
  const palette = usePalette();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        borderTopWidth: 1,
        borderTopColor: palette.border,
        backgroundColor: palette.bg,
      }}
    >
      {tabs.map((tab) => {
        const selected = tab.id === activeId;
        const description = tab.badge && tab.badgeDescription ? `, ${tab.badgeDescription}` : '';
        return (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${tab.label}${description}`}
            onPress={() => onSelect(tab.id)}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: spacing[4],
              minHeight: 48,
            }}
          >
            <MonoText size="sm" tone={selected ? 'fg' : 'muted'} bold={selected}>
              {selected ? `[${tab.label}]` : tab.label}
              {tab.badge ? (
                <MonoText size="sm" tone="notify" bold={selected}>
                  {` ${tab.badge}`}
                </MonoText>
              ) : null}
            </MonoText>
          </Pressable>
        );
      })}
    </View>
  );
}
