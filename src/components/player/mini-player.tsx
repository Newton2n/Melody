import { router } from 'expo-router';
import { Pause, Play, Repeat1, Repeat2 } from 'lucide-react-native';
import { memo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AlbumArtwork } from '@/components/music/album-artwork';
import { Colors } from '@/constants/colors';
import { AppConfig, Layout, Radius, Spacing, Typography } from '@/constants/config';
import {
  usePlaybackActions,
  usePlaybackLibrary,
  usePlaybackProgress,
} from '@/hooks/usePlayback';

export const MiniPlayer = memo(function MiniPlayer() {
  const { currentSong: song, isBuffering, isPlaying, repeatMode, status } = usePlaybackLibrary();
  const { togglePlayback, toggleRepeatMode } = usePlaybackActions();

  if (!song) {
    return null;
  }

  const ready = status === 'ready';
  const repeatActive = repeatMode !== 'none';
  const RepeatIcon = repeatMode === 'single' ? Repeat1 : Repeat2;
  const repeatLabel =
    repeatMode === 'single' ? 'Repeat one' : repeatMode === 'all' ? 'Repeat all' : 'Repeat off';

  return (
    <View style={styles.dock}>
      <View style={styles.card}>
        <View style={styles.row}>
          <Pressable
            accessibilityLabel={`Open now playing: ${song.title}`}
            accessibilityRole="button"
            onPress={() => router.navigate('/player')}
            style={({ pressed }) => [styles.trackButton, pressed && styles.pressed]}>
            <AlbumArtwork
              accessibilityLabel={`${song.title} artwork`}
              albumId={song.albumId}
              recyclingKey={song.id}
              size={Layout.miniPlayerArtworkSize}
              style={styles.artwork}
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
            accessibilityLabel={repeatLabel}
            accessibilityRole="button"
            accessibilityState={{ disabled: !ready, selected: repeatActive }}
            disabled={!ready}
            hitSlop={4}
            onPress={() => void toggleRepeatMode()}
            style={({ pressed }) => [
              styles.control,
              !ready && styles.disabled,
              pressed && styles.pressed,
            ]}>
            <RepeatIcon
              color={repeatActive ? Colors.onAccent : Colors.onAccentMuted}
              size={19}
              strokeWidth={2}
            />
          </Pressable>

          <Pressable
            accessibilityLabel={isPlaying ? 'Pause playback' : 'Resume playback'}
            accessibilityRole="button"
            accessibilityState={{ disabled: !ready }}
            disabled={!ready}
            hitSlop={4}
            onPress={() => void togglePlayback()}
            style={({ pressed }) => [
              styles.playButton,
              !ready && styles.disabledPlayButton,
              pressed && styles.pressed,
            ]}>
            {isBuffering ? (
              <ActivityIndicator color={Colors.onAccent} size="small" />
            ) : isPlaying ? (
              <Pause color={Colors.onAccent} fill={Colors.onAccent} size={17} />
            ) : (
              <Play color={Colors.onAccent} fill={Colors.onAccent} size={17} />
            )}
          </Pressable>
        </View>

        <MiniPlayerProgress />
      </View>
    </View>
  );
});

const MiniPlayerProgress = memo(function MiniPlayerProgress() {
  const { currentSong } = usePlaybackLibrary();
  const { duration, position } = usePlaybackProgress();
  const totalDuration = duration || currentSong?.duration || 0;
  const progress = totalDuration > 0 ? Math.min(position / totalDuration, 1) : 0;

  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
    </View>
  );
});

const styles = StyleSheet.create({
  dock: {
    paddingHorizontal: 15,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.sm,
    backgroundColor: Colors.background,
  },
  card: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    alignSelf: 'center',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.onAccentBorder,
    borderRadius: Layout.miniPlayerRadius,
    backgroundColor: Colors.accentDeep,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm + 2,
    paddingTop: Spacing.sm + 2,
    paddingBottom: Spacing.sm,
  },
  trackButton: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  artwork: {
    borderRadius: 12,
    borderColor: Colors.onAccentBorder,
  },
  trackDetails: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    gap: 2,
  },
  title: {
    ...Typography.label,
    fontSize: 15.5,
    lineHeight: 20,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: Colors.onAccent,
  },
  artist: {
    ...Typography.caption,
    fontSize: 11.5,
    lineHeight: 15,
    color: Colors.onAccentMuted,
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
    borderWidth: 1,
    borderColor: Colors.onAccentBorder,
    borderRadius: Radius.full,
    backgroundColor: Colors.onAccentFill,
  },
  disabledPlayButton: {
    opacity: 0.45,
  },
  disabled: {
    opacity: 0.45,
  },
  progressTrack: {
    height: 3,
    backgroundColor: Colors.onAccentTrack,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.onAccent,
  },
  pressed: {
    opacity: 0.7,
  },
});
