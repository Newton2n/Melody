import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { Colors } from '@/constants/colors';
import { PlaybackProvider } from '@/hooks/usePlayback';

export default function RootLayout() {
  return (
    <PlaybackProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: Colors.background },
        }}
      />
    </PlaybackProvider>
  );
}
