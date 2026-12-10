import { ArrowLeft } from 'lucide-react-native';
import { Link } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type NativeTouchEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlbumArtwork } from '@/components/music/album-artwork';
import { PlaybackControls } from '@/components/player/playback-controls';
import { Colors } from '@/constants/colors';
import { AppConfig, Spacing } from '@/constants/config';
import { usePlayback } from '@/hooks/usePlayback';
import { formatDuration } from '@/utils/format-duration';

export default function PlayerScreen() {
  const { width } = useWindowDimensions();
  const [progressWidth, setProgressWidth] = useState(0);
  const playback = usePlayback();
  const artworkSize = Math.min(width - Spacing.xxxl * 2, 360);
  const duration = playback.duration || playback.currentSong?.duration || 0;
  const progress = duration > 0 ? Math.min(playback.position / duration, 1) : 0;
  const disabled = playback.status !== 'ready' || playback.currentSong === null;

  const updateProgressWidth = (event: LayoutChangeEvent) => {
    setProgressWidth(event.nativeEvent.layout.width);
  };

  const seekFromTouch = (event: NativeSyntheticEvent<NativeTouchEvent>) => {
    if (duration > 0 && progressWidth > 0) {
      const ratio = Math.max(0, Math.min(event.nativeEvent.locationX / progressWidth, 1));
      void playback.seekTo(ratio * duration);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Link href="/" asChild>
            <Pressable accessibilityLabel="Back to library" style={styles.backButton}>
              <ArrowLeft color={Colors.text} size={22} />
            </Pressable>
          </Link>
          <Text style={styles.headerTitle}>NOW PLAYING</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.playerContent}>
          <AlbumArtwork
            accessibilityLabel={playback.currentSong?.title ?? 'Album artwork placeholder'}
            size={artworkSize}
            uri={playback.currentSong?.artworkUri}
            style={styles.artwork}
          />

          <View style={styles.trackDetails}>
            <Text numberOfLines={1} style={styles.trackTitle}>
              {playback.currentSong?.title ?? 'Nothing playing'}
            </Text>
            <Text numberOfLines={1} style={styles.artist}>
              {playback.currentSong?.artist ?? 'Choose a song from your library'}
            </Text>
          </View>

          <View style={styles.progressSection}>
            <Pressable
              accessibilityLabel="Seek through current song"
              accessibilityRole="adjustable"
              accessibilityValue={{
                min: 0,
                max: duration,
                now: Math.min(playback.position, duration),
              }}
              disabled={disabled || duration <= 0}
              onLayout={updateProgressWidth}
              onPress={seekFromTouch}
              style={styles.progressTouchArea}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
              </View>
            </Pressable>
            <View style={styles.timeLabels}>
              <Text style={styles.time}>{formatDuration(playback.position)}</Text>
              <Text style={styles.time}>
                {formatDuration(duration > 0 ? duration : null)}
              </Text>
            </View>
          </View>

          <PlaybackControls
            disabled={disabled}
            isPlaying={playback.isPlaying}
            isShuffled={playback.isShuffled}
            onNext={() => void playback.skipToNext()}
            onPlayPause={() => void playback.togglePlayback()}
            onPrevious={() => void playback.skipToPrevious()}
            onRepeat={() => void playback.toggleRepeatMode()}
            onShuffle={() => void playback.toggleShuffle()}
            repeatMode={playback.repeatMode}
            shuffleDisabled={disabled || playback.queue.length < 2}
          />

          <Text
            style={[
              styles.status,
              playback.error
                ? styles.error
                : playback.notificationWarning
                  ? styles.notificationWarning
                  : null,
            ]}>
            {playback.error ??
              playback.notificationWarning ??
              (playback.status === 'initializing'
                ? 'Preparing audio player…'
                : playback.status === 'unsupported'
                  ? 'Playback is available in the Android app.'
                  : playback.status === 'error'
                    ? 'The audio player could not be started.'
                    : playback.currentSong
                      ? ''
                      : 'Choose a song from your library to begin.')}
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
  },
  header: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 44,
    height: 44,
    justifyContent: 'center',
  },
  headerTitle: {
    color: Colors.secondary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  headerSpacer: {
    width: 44,
  },
  playerContent: {
    width: '100%',
    maxWidth: 440,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: Spacing.xl,
  },
  artwork: {
    marginBottom: Spacing.xxxl,
  },
  trackDetails: {
    width: '100%',
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  trackTitle: {
    color: Colors.text,
    fontSize: 25,
    fontWeight: '700',
    textAlign: 'center',
  },
  artist: {
    color: Colors.secondary,
    fontSize: 15,
    marginTop: Spacing.sm,
    textAlign: 'center',
  },
  progressSection: {
    width: '100%',
    marginBottom: Spacing.xl,
  },
  progressTouchArea: {
    height: 24,
    justifyContent: 'center',
  },
  progressTrack: {
    height: 4,
    overflow: 'hidden',
    borderRadius: 2,
    backgroundColor: Colors.border,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.accent,
  },
  timeLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
  },
  time: {
    color: Colors.muted,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  status: {
    minHeight: 18,
    color: Colors.muted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: Spacing.lg,
    textAlign: 'center',
  },
  notificationWarning: {
    color: Colors.secondary,
  },
  error: {
    color: '#FF8B8B',
  },
});
