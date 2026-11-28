import { SCREEN_SHARE_1080P60 } from '@myrooms/media-core';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

export function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>myrooms</Text>
      <Text style={styles.subtitle}>
        Mobile scaffold · screen share {SCREEN_SHARE_1080P60.height}p
        {SCREEN_SHARE_1080P60.maxFramerate}
      </Text>
      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#09090b',
  },
  title: { color: '#f4f4f5', fontSize: 28, fontWeight: '600' },
  subtitle: { color: '#a1a1aa', marginTop: 8 },
});
