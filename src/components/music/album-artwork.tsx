import { Image } from 'expo-image';
import { Music2 } from 'lucide-react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/colors';

interface AlbumArtworkProps {
  accessibilityLabel?: string;
  size: number;
  uri?: string | null;
  style?: StyleProp<ViewStyle>;
}

export function AlbumArtwork({
  accessibilityLabel = 'Album artwork',
  size,
  uri,
  style,
}: AlbumArtworkProps) {
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={[styles.artwork, { width: size, height: size }, style, !uri && styles.placeholder]}>
      {uri ? (
        <Image
          accessibilityLabel={accessibilityLabel}
          contentFit="cover"
          source={{ uri }}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <Music2 color={Colors.accent} size={size * 0.34} strokeWidth={1.5} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  artwork: {
    overflow: 'hidden',
    borderRadius: 18,
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceRaised,
  },
});
