import { Link } from 'expo-router';
import { Pause, Play, SkipForward } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlbumArtwork } from '@/components/music/album-artwork';
import { Colors } from '@/constants/colors';
import { AppConfig, Spacing } from '@/constants/config';
import { usePlayback } from '@/hooks/usePlayback';

export const MiniPlayer = memo(function MiniPlayer() {
  const playback = usePlayback();
  const song = playback.currentSong;
  if (!song) {
    return null;
  }

  const progress =
    playback.duration > 0
      ? Math.min(100, Math.max(0, (playback.position / playback.duration) * 100))
      : 0;

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeArea}>
      <View style={styles.content}>
        <View style={styles.row}>
          <Link href="/player" asChild>
            <Pressable
              accessibilityLabel={`Open now playing: ${song.title}`}
              accessibilityRole="button"
              style={({ pressed }) => [styles.trackButton, pressed && styles.pressed]}>
              <AlbumArtwork accessibilityLabel={`${song.title} artwork`} size={44} uri={song.artworkUri} />
              <View style={styles.trackDetails}>
                <Text numberOfLines={1} style={styles.title}>
                  {song.title}
                </Text>
                <Text numberOfLines={1} style={styles.artist}>
                  {song.artist ?? 'Unknown artist'}
                </Text>
              </View>
            </Pressable>
          </Link>
          <Pressable
            accessibilityLabel={playback.isPlaying ? 'Pause playback' : 'Resume playback'}
            accessibilityRole="button"
            disabled={playback.status !== 'ready'}
            onPress={() => void playback.togglePlayback()}
            style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}>
            {playback.isPlaying ? (
              <Pause color={Colors.text} fill={Colors.text} size={19} />
            ) : (
              <Play color={Colors.text} fill={Colors.text} size={19} />
            )}
          </Pressable>
          <Pressable
            accessibilityLabel="Next song"
            accessibilityRole="button"
            disabled={
              playback.status !== 'ready' ||
              playback.queueIndex === null ||
              playback.queueIndex >= playback.queue.length - 1
            }
            onPress={() => void playback.skipToNext()}
            style={({ pressed }) => [styles.controlButton, pressed && styles.pressed]}>
            <SkipForward color={Colors.secondary} size={19} />
          </Pressable>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
      </View>
    </SafeAreaView>
  );
});

const styles = StyleSheet.create({
  safeArea: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  content: {
    position: 'relative',
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
  },
  row: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  trackButton: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  trackDetails: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  artist: {
    color: Colors.secondary,
    fontSize: 11,
  },
  controlButton: {
    width: 42,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  progressTrack: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    left: 0,
    height: 2,
    backgroundColor: Colors.border,
  },
  progressFill: {
    height: 2,
    backgroundColor: Colors.accent,
  },
  pressed: {
    opacity: 0.72,
  },
});
