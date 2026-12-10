import { memo, useState } from 'react';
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

export const AlbumArtwork = memo(function AlbumArtwork({
  accessibilityLabel = 'Album artwork',
  size,
  uri,
  style,
}: AlbumArtworkProps) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const displayedUri = uri && uri !== failedUri ? uri : null;

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.artwork,
        { width: size, height: size },
        style,
        !displayedUri && styles.placeholder,
      ]}>
      {displayedUri ? (
        <Image
          accessibilityLabel={accessibilityLabel}
          cachePolicy="disk"
          contentFit="cover"
          onError={() => setFailedUri(displayedUri)}
          recyclingKey={displayedUri}
          source={{ uri: displayedUri }}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <Music2 color={Colors.accent} size={size * 0.34} strokeWidth={1.5} />
      )}
    </View>
  );
});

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
