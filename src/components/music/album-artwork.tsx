import { memo, useState } from 'react';
import { Image } from 'expo-image';
import { Music2 } from 'lucide-react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { useAlbumArtwork } from '@/hooks/useAlbumArtwork';

interface AlbumArtworkProps {
  accessibilityLabel?: string;
  albumId?: string | null;
  size: number;
  uri?: string | null;
  style?: StyleProp<ViewStyle>;
}

export const AlbumArtwork = memo(function AlbumArtwork({
  accessibilityLabel = 'Album artwork',
  albumId,
  size,
  uri,
  style,
}: AlbumArtworkProps) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const resolvedUri = useAlbumArtwork(albumId, uri);
  const displayedUri = resolvedUri && resolvedUri !== failedUri ? resolvedUri : null;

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
          cachePolicy="memory-disk"
          contentFit="cover"
          onError={() => setFailedUri(displayedUri)}
          recyclingKey={displayedUri}
          source={{ uri: displayedUri }}
          style={StyleSheet.absoluteFill}
          transition={120}
        />
      ) : (
        <Music2
          color={Colors.accentDeep}
          size={Math.max(14, size * 0.36)}
          strokeWidth={1.5}
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  artwork: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.mediaBorder,
    borderRadius: 10,
    backgroundColor: Colors.surfaceRaised,
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
  },
});
