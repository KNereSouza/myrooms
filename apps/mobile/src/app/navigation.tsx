import { badgeLabel, destinationsFor } from '@myrooms/client-core';
import { PresenceChip, SCREEN_GUTTER, spacing, TabBar, usePalette } from '@myrooms/ui-native';
import { type BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from 'zustand';
import {
  AccountMenuScreen,
  type AccountSection,
  KeyScreen,
  PreferencesScreen,
  ProfileScreen,
  SessionsScreen,
} from '../features/account/screens';
import { FriendsScreen } from '../features/friends/index';
import { RoomsScreen } from '../features/rooms/index';
import { useServices } from '../shared/services/index';

type AccountStackParams = Record<'menu' | AccountSection, undefined>;
const AccountStack = createNativeStackNavigator<AccountStackParams>();

/** Conta empilhada: o menu e, por cima, cada seção (com `[voltar]` no próprio cabeçalho da tela). */
function AccountNavigator() {
  return (
    <AccountStack.Navigator screenOptions={{ headerShown: false, animation: 'none' }}>
      <AccountStack.Screen name="menu">
        {({ navigation }) => (
          <AccountMenuScreen onOpen={(section) => navigation.navigate(section)} />
        )}
      </AccountStack.Screen>
      <AccountStack.Screen name="perfil">
        {({ navigation }) => <ProfileScreen onBack={() => navigation.goBack()} />}
      </AccountStack.Screen>
      <AccountStack.Screen name="sessoes">
        {({ navigation }) => <SessionsScreen onBack={() => navigation.goBack()} />}
      </AccountStack.Screen>
      <AccountStack.Screen name="chave">
        {({ navigation }) => <KeyScreen onBack={() => navigation.goBack()} />}
      </AccountStack.Screen>
      <AccountStack.Screen name="preferencias">
        {({ navigation }) => <PreferencesScreen onBack={() => navigation.goBack()} />}
      </AccountStack.Screen>
    </AccountStack.Navigator>
  );
}

const Tabs = createBottomTabNavigator();
const SCREENS = { salas: RoomsScreen, amigos: FriendsScreen, conta: AccountNavigator } as const;

/** Barra de abas própria (terminal): usa o `TabBar` do design system e o contador de pedidos. */
function AppTabBar({ state, navigation }: BottomTabBarProps) {
  const { friends } = useServices();
  const incoming = useStore(friends, (s) => s.friends.list.incoming.length);
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const active = state.routes[state.index]?.name ?? 'salas';
  return (
    <View style={{ backgroundColor: palette.bg, paddingBottom: insets.bottom }}>
      <TabBar
        activeId={active}
        onSelect={(id) => navigation.navigate(id)}
        tabs={destinationsFor('mobile').map((id) => ({
          id,
          label: id,
          badge: id === 'amigos' ? badgeLabel(incoming) : null,
          badgeDescription: incoming === 1 ? '1 pedido' : `${incoming} pedidos`,
        }))}
      />
    </View>
  );
}

/** Presença própria e aviso de conexão, no topo de todas as abas. */
function TopBar() {
  const { friends, ownPresence, setOwnPresence } = useServices();
  const connected = useStore(friends, (s) => s.connected);
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  return (
    <View
      style={{
        backgroundColor: palette.bg,
        borderBottomWidth: 1,
        borderBottomColor: palette.border,
        paddingTop: insets.top + spacing[2],
        paddingBottom: spacing[3],
        paddingHorizontal: SCREEN_GUTTER,
      }}
    >
      <PresenceChip value={ownPresence} onChange={setOwnPresence} connected={connected} />
    </View>
  );
}

/**
 * Navegação do app logado: abas embaixo (salas, amigos, conta). Chat e chamada entram depois como
 * telas da raiz, por cima das abas. A primeira aba é a das salas; sem salas ainda, o app abre em amigos.
 */
export function AppNavigation() {
  const scheme = useColorScheme();
  const palette = usePalette();
  const base = scheme === 'light' ? DefaultTheme : DarkTheme;
  return (
    <NavigationContainer
      theme={{
        ...base,
        colors: {
          ...base.colors,
          background: palette.bg,
          card: palette.bg,
          text: palette.fg,
          border: palette.border,
          primary: palette.fg,
        },
      }}
    >
      <Tabs.Navigator
        initialRouteName="amigos"
        tabBar={(props) => <AppTabBar {...props} />}
        screenOptions={{ header: () => <TopBar /> }}
      >
        {destinationsFor('mobile').map((id) => (
          <Tabs.Screen key={id} name={id} component={SCREENS[id]} />
        ))}
      </Tabs.Navigator>
    </NavigationContainer>
  );
}
