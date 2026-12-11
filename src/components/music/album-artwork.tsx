import { memo, useCallback, useState } from 'react';
import { Image } from 'expo-image';
import { Music2 } from 'lucide-react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { useAlbumArtwork } from '@/hooks/useAlbumArtwork';

interface AlbumArtworkProps {
  accessibilityLabel?: string;
  albumId?: string | null;
  recyclingKey?: string;
  size: number;
  uri?: string | null;
  style?: StyleProp<ViewStyle>;
}

export const AlbumArtwork = memo(function AlbumArtwork({
  accessibilityLabel = 'Album artwork',
  albumId,
  recyclingKey,
  size,
  uri,
  style,
}: AlbumArtworkProps) {
  const [failure, setFailure] = useState<{ uri: string; attempt: number } | null>(null);
  const resolvedUri = useAlbumArtwork(albumId, uri);
  // The retry counter belongs to the URI, so a recycled row never inherits the
  // previous image's failure.
  const attempt = failure?.uri === resolvedUri ? failure.attempt : 0;
  const displayedUri = resolvedUri && attempt <= 1 ? resolvedUri : null;

  const handleError = useCallback(() => {
    if (!resolvedUri) {
      return;
    }
    setFailure((current) => ({
      uri: resolvedUri,
      attempt: (current?.uri === resolvedUri ? current.attempt : 0) + 1,
    }));
  }, [resolvedUri]);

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
          key={`${recyclingKey ?? displayedUri}:${attempt}`}
          accessibilityLabel={accessibilityLabel}
          cachePolicy="memory-disk"
          contentFit="cover"
          onError={handleError}
          recyclingKey={recyclingKey ?? displayedUri}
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
