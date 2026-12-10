import { memo } from 'react';
import { AudioLines } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AlbumArtwork } from '@/components/music/album-artwork';
import { Colors } from '@/constants/colors';
import { AppConfig, Spacing } from '@/constants/config';
import type { Song } from '@/types/music';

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
  return (
    <Pressable
      accessibilityLabel={`${song.title}, ${song.artist ?? 'Unknown artist'}`}
      accessibilityRole="button"
      onPress={() => onPress(song)}
      style={({ pressed }) => [
        styles.container,
        pressed && styles.pressed,
      ]}>
      <AlbumArtwork size={60} uri={song.artworkUri} style={styles.artwork} />
      <View style={styles.details}>
        <Text
          ellipsizeMode="tail"
          numberOfLines={1}
          style={[styles.title, isCurrent && styles.currentText]}>
          {song.title}
        </Text>
        <Text ellipsizeMode="tail" numberOfLines={1} style={styles.metadata}>
          {[song.artist, song.album].filter(Boolean).join(' · ') || 'Unknown artist'}
        </Text>
      </View>
      {isCurrent && isPlaying ? <AudioLines color={Colors.accent} size={16} /> : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    alignSelf: 'center',
    minHeight: 74,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
  },
  artwork: {
    borderRadius: 13,
  },
  details: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.xs,
  },
  title: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  currentText: {
    color: Colors.accent,
  },
  metadata: {
    color: Colors.secondary,
    fontSize: 13,
  },
  pressed: {
    opacity: 0.72,
  },
});
