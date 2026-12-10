import { router } from 'expo-router';
import { Pause, Play, SkipForward } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AlbumArtwork } from '@/components/music/album-artwork';
import { Colors } from '@/constants/colors';
import { Layout, Radius, Spacing, Typography } from '@/constants/config';
import {
  usePlaybackActions,
  usePlaybackLibrary,
  usePlaybackProgress,
} from '@/hooks/usePlayback';

export const MiniPlayer = memo(function MiniPlayer() {
  const { currentSong: song, isPlaying, status } = usePlaybackLibrary();
  const { duration, position } = usePlaybackProgress();
  const { skipToNext, togglePlayback } = usePlaybackActions();

  if (!song) {
    return null;
  }

  const totalDuration = duration || song.duration || 0;
  const progress = totalDuration > 0 ? Math.min(position / totalDuration, 1) : 0;
  const ready = status === 'ready';

  return (
    <View style={styles.dock}>
      <View style={styles.card}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
        </View>
        <View style={styles.row}>
          <Pressable
            accessibilityLabel={`Open now playing: ${song.title}`}
            accessibilityRole="button"
            onPress={() => router.push('/player')}
            style={({ pressed }) => [styles.trackButton, pressed && styles.pressed]}>
            <AlbumArtwork
              accessibilityLabel={`${song.title} artwork`}
              size={44}
              uri={song.artworkUri}
            />
            <View style={styles.trackDetails}>
              <Text ellipsizeMode="tail" numberOfLines={1} style={styles.title}>
                {song.title}
              </Text>
              <Text ellipsizeMode="tail" numberOfLines={1} style={styles.artist}>
                {song.artist ?? 'Unknown artist'}
              </Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityLabel="Next track"
            accessibilityRole="button"
            accessibilityState={{ disabled: !ready }}
            disabled={!ready}
            hitSlop={4}
            onPress={() => void skipToNext()}
            style={({ pressed }) => [
              styles.control,
              !ready && styles.disabled,
              pressed && styles.pressed,
            ]}>
            <SkipForward color={Colors.secondary} size={20} strokeWidth={2} />
          </Pressable>
          <Pressable
            accessibilityLabel={isPlaying ? 'Pause playback' : 'Resume playback'}
            accessibilityRole="button"
            accessibilityState={{ disabled: !ready }}
            disabled={!ready}
            onPress={() => void togglePlayback()}
            style={({ pressed }) => [
              styles.playButton,
              !ready && styles.disabledPlayButton,
              pressed && styles.pressed,
            ]}>
            {isPlaying ? (
              <Pause
                color={ready ? Colors.text : Colors.disabled}
                fill={ready ? Colors.text : Colors.disabled}
                size={18}
              />
            ) : (
              <Play
                color={ready ? Colors.text : Colors.disabled}
                fill={ready ? Colors.text : Colors.disabled}
                size={18}
              />
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  dock: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.background,
  },
  card: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  progressTrack: {
    height: 2,
    backgroundColor: Colors.border,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.accent,
  },
  row: {
    minHeight: Layout.miniPlayerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  trackButton: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingRight: Spacing.xs,
  },
  trackDetails: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    ...Typography.label,
    color: Colors.text,
  },
  artist: {
    ...Typography.caption,
    color: Colors.secondary,
  },
  control: {
    width: Layout.touchTarget,
    height: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
  },
  playButton: {
    width: Layout.touchTarget,
    height: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
  },
  disabledPlayButton: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.7,
  },
});
