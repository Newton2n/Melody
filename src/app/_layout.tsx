import { Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';

import { BottomNavigation } from '@/components/navigation/bottom-navigation';
import { MiniPlayer } from '@/components/player/mini-player';
import { Colors } from '@/constants/colors';
import { PlaybackProvider } from '@/hooks/usePlayback';

export default function RootLayout() {
  const pathname = usePathname();
  const hideMiniPlayer = pathname === '/player' || pathname === '/dj';

  return (
    <PlaybackProvider>
      <View style={styles.root}>
        <StatusBar style="light" />
        <View style={styles.stage}>
          <Stack
            screenOptions={{
              animation: 'fade',
              contentStyle: { backgroundColor: Colors.background },
              headerShown: false,
            }}>
            <Stack.Screen name="player" options={{ animation: 'slide_from_bottom' }} />
          </Stack>
        </View>
        {hideMiniPlayer ? null : <MiniPlayer />}
        <BottomNavigation />
      </View>
    </PlaybackProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  stage: {
    flex: 1,
  },
});
