import { memo } from 'react';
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
  onPress: (song: Song) => void;
}

export const SongRow = memo(function SongRow({
  song,
  isCurrent = false,
  isPlaying = false,
  onPress,
}: SongRowProps) {
  const artist = song.artist ?? 'Unknown artist';

  return (
    <Pressable
      accessibilityLabel={`${song.title}, ${artist}, ${formatDuration(song.duration)}`}
      accessibilityRole="button"
      android_ripple={{ color: Colors.ripple }}
      onPress={() => onPress(song)}
      style={({ pressed }) => [
        styles.container,
        isCurrent && styles.currentContainer,
        pressed && styles.pressed,
      ]}>
      {isCurrent ? <View style={styles.activeBar} /> : null}
      <AlbumArtwork
        accessibilityLabel={`${song.title} artwork`}
        size={48}
        uri={song.artworkUri}
      />
      <View style={styles.details}>
        <Text ellipsizeMode="tail" numberOfLines={1} style={styles.title}>
          {song.title}
        </Text>
        <Text ellipsizeMode="tail" numberOfLines={1} style={styles.artist}>
          {artist}
        </Text>
      </View>
      <View style={styles.playingSlot}>
        {isCurrent && isPlaying ? (
          <AudioLines color={Colors.accent} size={16} strokeWidth={2} />
        ) : null}
      </View>
      <Text style={[styles.duration, isCurrent && styles.currentDuration]}>
        {formatDuration(song.duration)}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  container: {
    minHeight: Layout.songRowHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.borderSubtle,
  },
  currentContainer: {
    backgroundColor: Colors.accentSoft,
  },
  activeBar: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 3,
    borderTopRightRadius: Radius.full,
    borderBottomRightRadius: Radius.full,
    backgroundColor: Colors.accent,
  },
  details: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    ...Typography.body,
    fontWeight: '600',
    color: Colors.text,
  },
  artist: {
    ...Typography.caption,
    color: Colors.secondary,
  },
  playingSlot: {
    width: 18,
    alignItems: 'center',
  },
  duration: {
    ...Typography.caption,
    width: 50,
    color: Colors.muted,
    fontVariant: ['tabular-nums'],
    textAlign: 'right',
  },
  currentDuration: {
    color: Colors.secondary,
  },
  pressed: {
    opacity: 0.72,
  },
});
