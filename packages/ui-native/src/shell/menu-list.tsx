import { Pressable, View } from 'react-native';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';

export interface MenuItem {
  id: string;
  label: string;
  /** Texto de apoio à direita (`3 aparelhos`). */
  hint?: string | undefined;
  /** Ação destrutiva (`sair`): rótulo em `danger`. */
  danger?: boolean | undefined;
}

export interface MenuListProps {
  items: readonly MenuItem[];
  onSelect: (id: string) => void;
}

/** Lista de destinos da Conta: `> sessões   3 aparelhos`. Cada linha tem ao menos 48 de altura. */
export function MenuList({ items, onSelect }: MenuListProps) {
  const palette = usePalette();
  return (
    <View accessibilityRole="menu">
      {items.map((item) => (
        <Pressable
          key={item.id}
          accessibilityRole="menuitem"
          onPress={() => onSelect(item.id)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing[3],
            minHeight: 48,
            borderBottomWidth: 1,
            borderBottomColor: palette.border,
          }}
        >
          <MonoText tone="muted">{'>'}</MonoText>
          <MonoText style={{ flex: 1 }} tone={item.danger ? 'danger' : 'fg'}>
            {item.label}
          </MonoText>
          {item.hint ? (
            <MonoText size="xs" tone="muted">
              {item.hint}
            </MonoText>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}
