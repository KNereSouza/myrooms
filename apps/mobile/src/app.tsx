import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import { FONT, usePalette } from '@myrooms/ui-native';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppServicesProvider } from './app/app-services-provider';
import { AppNavigation } from './app/navigation';
import { AuthGate } from './features/auth/index';

/** Raiz do app mobile: carrega a Space Mono, aplica o tema e entrega à porta de entrada. */
export function App() {
  const palette = usePalette();
  const scheme = useColorScheme();
  const [fontsLoaded] = useFonts({
    [FONT.regular]: SpaceMono_400Regular,
    [FONT.bold]: SpaceMono_700Bold,
  });

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: palette.bg }}>
        {fontsLoaded ? (
          <AuthGate>
            <AppServicesProvider>
              <AppNavigation />
            </AppServicesProvider>
          </AuthGate>
        ) : null}
        <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      </View>
    </SafeAreaProvider>
  );
}
