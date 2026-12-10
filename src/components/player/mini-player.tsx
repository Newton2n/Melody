import { Link } from 'expo-router';
import { Pause, Play, Repeat2 } from 'lucide-react-native';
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

  return (
    <SafeAreaView edges={['bottom']} style={styles.safeArea}>
      <View style={styles.content}>
        <View style={styles.row}>
          <Link href="/player" asChild>
            <Pressable
              accessibilityLabel={`Open now playing: ${song.title}`}
              accessibilityRole="button"
              style={({ pressed }) => [styles.trackButton, pressed && styles.pressed]}>
              <AlbumArtwork
                accessibilityLabel={`${song.title} artwork`}
                size={58}
                uri={song.artworkUri}
                style={styles.artwork}
              />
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
            accessibilityLabel={
              playback.repeatMode === 'none'
                ? 'Repeat off'
                : playback.repeatMode === 'all'
                  ? 'Repeat all songs'
                  : 'Repeat current song'
            }
            accessibilityRole="button"
            disabled={playback.status !== 'ready'}
            accessibilityState={{ selected: playback.repeatMode !== 'none' }}
            onPress={() => void playback.toggleRepeatMode()}
            style={({ pressed }) => [styles.repeatButton, pressed && styles.pressed]}>
            <Repeat2
              color={
                playback.repeatMode === 'none'
                  ? Colors.miniPlayerSecondary
                  : Colors.miniPlayerText
              }
              size={22}
            />
          </Pressable>
          <Pressable
            accessibilityLabel={playback.isPlaying ? 'Pause playback' : 'Resume playback'}
            accessibilityRole="button"
            disabled={playback.status !== 'ready'}
            onPress={() => void playback.togglePlayback()}
            style={({ pressed }) => [styles.playButton, pressed && styles.pressed]}>
            {playback.isPlaying ? (
              <Pause color={Colors.miniPlayerText} fill={Colors.miniPlayerText} size={20} />
            ) : (
              <Play color={Colors.miniPlayerText} fill={Colors.miniPlayerText} size={20} />
            )}
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
});

const styles = StyleSheet.create({
  safeArea: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: Colors.miniPlayer,
  },
  content: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.lg,
  },
  row: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  trackButton: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  artwork: {
    borderRadius: 14,
  },
  trackDetails: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    color: Colors.miniPlayerText,
    fontSize: 17,
    fontWeight: '700',
  },
  artist: {
    color: Colors.miniPlayerSecondary,
    fontSize: 12,
  },
  repeatButton: {
    width: 42,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.miniPlayerSecondary,
    borderRadius: 22,
  },
  pressed: {
    opacity: 0.72,
  },
});
