import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';

import { MiniPlayer } from '@/components/player/mini-player';
import { Colors } from '@/constants/colors';
import { PlaybackProvider } from '@/hooks/usePlayback';

export default function RootLayout() {
  const pathname = usePathname();

  return (
    <PlaybackProvider>
      <View style={styles.root}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors.background },
          }}
        />
        {pathname !== '/player' ? <MiniPlayer /> : null}
      </View>
    </PlaybackProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
});
