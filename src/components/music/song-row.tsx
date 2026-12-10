import { memo } from 'react';
import { AudioLines, Clock3, Play } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AlbumArtwork } from '@/components/music/album-artwork';
import { Colors } from '@/constants/colors';
import { AppConfig, Spacing } from '@/constants/config';
import type { Song } from '@/types/music';
import { formatDuration } from '@/utils/format-duration';

interface SongRowProps {
  song: Song;
  isCurrent?: boolean;
  isPlaying?: boolean;
  onPress: () => void;
}

export const SongRow = memo(function SongRow({
  song,
  isCurrent = false,
  isPlaying = false,
  onPress,
}: SongRowProps) {
  return (
    <Pressable
      accessibilityLabel={`${song.title}, ${song.artist ?? 'Unknown artist'}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        isCurrent && styles.current,
        pressed && styles.pressed,
      ]}>
      <AlbumArtwork size={56} uri={song.artworkUri} />
      <View style={styles.details}>
        <Text numberOfLines={1} style={[styles.title, isCurrent && styles.currentText]}>
          {song.title}
        </Text>
        <Text numberOfLines={1} style={styles.artist}>
          {song.artist ?? 'Unknown artist'}
        </Text>
      </View>
      <View style={styles.duration}>
        {isCurrent ? (
          isPlaying ? (
            <AudioLines color={Colors.accent} size={16} />
          ) : (
            <Play color={Colors.accent} size={14} fill={Colors.accent} />
          )
        ) : null}
        <Clock3 color={Colors.muted} size={13} />
        <Text style={styles.durationText}>{formatDuration(song.duration)}</Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    alignSelf: 'center',
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  current: {
    backgroundColor: Colors.surface,
  },
  details: {
    flex: 1,
    gap: Spacing.xs,
  },
  title: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  currentText: {
    color: Colors.accent,
  },
  artist: {
    color: Colors.secondary,
    fontSize: 13,
  },
  duration: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  durationText: {
    color: Colors.secondary,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.72,
  },
});
