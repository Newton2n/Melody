import { memo, useCallback } from 'react';
import { AudioLines } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AlbumArtwork } from '@/components/music/album-artwork';
import { Colors } from '@/constants/colors';
import { Layout, Radius, Spacing, Typography } from '@/constants/config';
import type { Song } from '@/types/music';
import { formatDuration } from '@/utils/format-duration';

interface SongRowProps {
  song: Song;
  isCurrent?: boolean;
  isPlaying?: boolean;
  fontScale?: number;
  onPress: (song: Song) => void;
}

function buildMetadata(artist: string | null, album: string | null): string {
  return [artist?.trim() || 'Unknown artist', album?.trim()].filter(Boolean).join(' · ');
}

export const SongRow = memo(function SongRow({
  song,
  isCurrent = false,
  isPlaying = false,
  fontScale = 1,
  onPress,
}: SongRowProps) {
  const metadata = buildMetadata(song.artist, song.album);
  const handlePress = useCallback(() => onPress(song), [onPress, song]);

  return (
    <Pressable
      accessibilityLabel={`${song.title}, ${metadata}, ${formatDuration(song.duration)}`}
      accessibilityRole="button"
      accessibilityState={{ selected: isCurrent }}
      android_ripple={{ color: Colors.ripple, borderless: false }}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.container,
        isCurrent && styles.currentContainer,
        pressed && styles.pressed,
      ]}>
      <View style={styles.artworkSlot}>
        <AlbumArtwork
          accessibilityLabel={`${song.title} artwork`}
          albumId={song.albumId}
          recyclingKey={song.id}
          size={Layout.songArtworkSize}
          style={[styles.artwork, isCurrent && styles.currentArtwork]}
          uri={song.artworkUri}
        />
        {isCurrent && isPlaying ? (
          <View pointerEvents="none" style={styles.playingBadge}>
            <AudioLines color={Colors.text} size={11} strokeWidth={2.4} />
          </View>
        ) : null}
      </View>

      <View style={styles.details}>
        <Text
          ellipsizeMode="tail"
          numberOfLines={1}
          style={[styles.title, { lineHeight: 21 * fontScale }]}>
          {song.title}
        </Text>
        <Text
          ellipsizeMode="tail"
          numberOfLines={1}
          style={[styles.metadata, { lineHeight: 15 * fontScale }]}>
          {metadata}
        </Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  container: {
    minHeight: Layout.songRowHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md + 2,
    paddingVertical: Spacing.sm,
    overflow: 'hidden',
    borderRadius: Radius.md,
  },
  currentContainer: {
    backgroundColor: Colors.accentSoft,
  },
  artworkSlot: {
    width: Layout.songArtworkSize,
    height: Layout.songArtworkSize,
  },
  artwork: {
    borderRadius: 13,
  },
  currentArtwork: {
    borderWidth: 1.5,
    borderColor: Colors.accent,
  },
  playingBadge: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.background,
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
  },
  details: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  title: {
    ...Typography.body,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: Colors.text,
  },
  metadata: {
    ...Typography.caption,
    marginTop: 3,
    fontSize: 11.5,
    lineHeight: 15,
    color: Colors.secondary,
  },
  pressed: {
    opacity: 0.72,
  },
});
