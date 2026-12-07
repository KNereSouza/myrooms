import { badgeLabel, destinationsFor, totalUnread } from '@myrooms/client-core';
import { PresenceChip, SCREEN_GUTTER, spacing, TabBar, usePalette } from '@myrooms/ui-native';
import { type BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  type NavigatorScreenParams,
  type useNavigation,
} from '@react-navigation/native';
import {
  createNativeStackNavigator,
  type NativeStackNavigationProp,
} from '@react-navigation/native-stack';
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
import { ChatScreen, NewRoomScreen, RoomsScreen } from '../features/rooms/index';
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

type TabParams = Record<'salas' | 'amigos' | 'conta', undefined>;
// biome-ignore lint/style/useConsistentTypeDefinitions: o React Navigation exige `type` (um `interface` não tem assinatura de índice).
type RootParams = {
  abas: NavigatorScreenParams<TabParams>;
  conversa: { roomId: string };
  'nova-sala': undefined;
};
const Root = createNativeStackNavigator<RootParams>();

/** Barra de abas própria (terminal): usa o `TabBar` do design system e o contador de pedidos. */
function AppTabBar({ state, navigation }: BottomTabBarProps) {
  const { friends, chat } = useServices();
  const incoming = useStore(friends, (s) => s.friends.list.incoming.length);
  const unread = useStore(chat, (s) => totalUnread(s.rooms));
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  const active = state.routes[state.index]?.name ?? 'salas';
  return (
    <View style={{ backgroundColor: palette.bg, paddingBottom: insets.bottom }}>
      <TabBar
        activeId={active}
        onSelect={(id) => navigation.navigate(id)}
        tabs={destinationsFor('mobile').map((id) => {
          const count = { salas: unread, amigos: incoming, conta: 0 }[id];
          const noun = id === 'amigos' ? ['pedido', 'pedidos'] : ['não lida', 'não lidas'];
          return {
            id,
            label: id,
            badge: badgeLabel(count),
            badgeDescription: `${count} ${count === 1 ? noun[0] : noun[1]}`,
          };
        })}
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

type RootNav = ReturnType<typeof useNavigation<NativeStackNavigationProp<RootParams>>>;

/** As três abas. Chat e nova sala ficam na raiz, por cima delas (sem a barra de abas). */
function TabsNavigator({ navigation }: { navigation: RootNav }) {
  return (
    <Tabs.Navigator
      initialRouteName="amigos"
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{ header: () => <TopBar /> }}
    >
      <Tabs.Screen name="salas">
        {() => (
          <RoomsScreen
            onOpen={(roomId) => navigation.navigate('conversa', { roomId })}
            onNew={() => navigation.navigate('nova-sala')}
          />
        )}
      </Tabs.Screen>
      <Tabs.Screen name="amigos">
        {() => <FriendsScreen onChat={(roomId) => navigation.navigate('conversa', { roomId })} />}
      </Tabs.Screen>
      <Tabs.Screen name="conta" component={AccountNavigator} />
    </Tabs.Navigator>
  );
}

/** Navegação do app logado: abas (salas, amigos, conta) e, por cima, a conversa e a nova sala. */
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
      <Root.Navigator screenOptions={{ headerShown: false, animation: 'none' }}>
        <Root.Screen name="abas">
          {({ navigation }) => <TabsNavigator navigation={navigation} />}
        </Root.Screen>
        <Root.Screen name="conversa">
          {({ navigation, route }) => (
            <ChatScreen roomId={route.params.roomId} onBack={() => navigation.goBack()} />
          )}
        </Root.Screen>
        <Root.Screen name="nova-sala">
          {({ navigation }) => (
            <NewRoomScreen
              onCancel={() => navigation.goBack()}
              onCreated={(roomId) => navigation.replace('conversa', { roomId })}
            />
          )}
        </Root.Screen>
      </Root.Navigator>
    </NavigationContainer>
  );
}
