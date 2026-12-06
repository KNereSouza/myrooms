import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import { SCREEN_SHARE_1080P60 } from '@myrooms/media-core';
import {
  Backdrop,
  FONT,
  Heading,
  SCREEN_GUTTER,
  spacing,
  TerminalLine,
  usePalette,
} from '@myrooms/ui-native';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { ScrollView, useColorScheme, View } from 'react-native';
import { AccountCard, AuthGate } from './features/auth/index';
import { FriendsScreen } from './features/friends/index';

function Home() {
  return (
    <View style={{ flex: 1 }}>
      <Backdrop variant="dots" />
      <ScrollView
        contentContainerStyle={{
          alignItems: 'center',
          gap: spacing[8],
          paddingHorizontal: SCREEN_GUTTER,
          paddingVertical: spacing[12],
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ alignItems: 'center', gap: spacing[2] }}>
          <Heading level={1} prefix={null}>
            myrooms
          </Heading>
          <TerminalLine>
            {`mobile scaffold // screen share ${SCREEN_SHARE_1080P60.height}p${SCREEN_SHARE_1080P60.maxFramerate}`}
          </TerminalLine>
        </View>
        <FriendsScreen />
        <AccountCard />
      </ScrollView>
    </View>
  );
}

/** Raiz do app mobile: carrega a Space Mono, aplica o tema e entrega à porta de entrada. */
export function App() {
  const palette = usePalette();
  const scheme = useColorScheme();
  const [fontsLoaded] = useFonts({
    [FONT.regular]: SpaceMono_400Regular,
    [FONT.bold]: SpaceMono_700Bold,
  });

  return (
    <View style={{ flex: 1, backgroundColor: palette.bg }}>
      {fontsLoaded ? (
        <AuthGate>
          <Home />
        </AuthGate>
      ) : null}
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
    </View>
  );
}
