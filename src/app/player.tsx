import { ArrowLeft, Heart, ListMusic, MoreVertical, Repeat2, Shuffle } from 'lucide-react-native';
import { Link } from 'expo-router';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type NativeTouchEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlbumArtwork } from '@/components/music/album-artwork';
import { PlaybackControls } from '@/components/player/playback-controls';
import { Colors } from '@/constants/colors';
import { AppConfig, Spacing } from '@/constants/config';
import { usePlayback } from '@/hooks/usePlayback';
import { formatDuration } from '@/utils/format-duration';

export default function PlayerScreen() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [progressWidth, setProgressWidth] = useState(0);
  const [isFavorite, setIsFavorite] = useState(false);
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [queueVisible, setQueueVisible] = useState(false);
  const playback = usePlayback();
  const artworkSize = Math.max(0, Math.min(width - Spacing.lg * 2, 360));
  const duration = playback.duration || playback.currentSong?.duration || 0;
  const progress = duration > 0 ? Math.min(playback.position / duration, 1) : 0;
  const disabled = playback.status !== 'ready' || playback.currentSong === null;
  const statusMessage =
    playback.error ??
    playback.notificationWarning ??
    (playback.status === 'initializing'
      ? 'Preparing audio player…'
      : playback.status === 'unsupported'
        ? 'Playback is available in the Android app.'
        : playback.status === 'error'
          ? 'The audio player could not be started.'
          : playback.currentSong
            ? ''
            : 'Choose a song from your library to begin.');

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
            <Pressable
              accessibilityLabel="Back to library"
              accessibilityRole="button"
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
              <ArrowLeft color={Colors.playerText} size={22} />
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
            <View style={styles.trackHeading}>
              <Text numberOfLines={2} style={styles.trackTitle}>
                {playback.currentSong?.title ?? 'Nothing playing'}
              </Text>
              <View style={styles.trackActions}>
                <Pressable
                  accessibilityLabel={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isFavorite }}
                  onPress={() => setIsFavorite((favorite) => !favorite)}
                  style={({ pressed }) => [styles.trackAction, pressed && styles.pressed]}>
                  <Heart
                    color={isFavorite ? Colors.playerAccent : Colors.playerSecondary}
                    fill={isFavorite ? Colors.playerAccent : 'transparent'}
                    size={24}
                  />
                </Pressable>
                <Pressable
                  accessibilityLabel="More playback options"
                  accessibilityRole="button"
                  onPress={() => setOptionsVisible(true)}
                  style={({ pressed }) => [styles.trackAction, pressed && styles.pressed]}>
                  <MoreVertical color={Colors.playerSecondary} size={24} />
                </Pressable>
              </View>
            </View>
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

          <View style={styles.footer}>
            <Text style={styles.queueSummary}>
              {playback.queueIndex === null
                ? 'Your music, on this device'
                : `Track ${playback.queueIndex + 1} of ${playback.queue.length}`}
            </Text>
            <Pressable
              accessibilityLabel={`Open queue, ${playback.queue.length} tracks`}
              accessibilityRole="button"
              disabled={playback.queue.length === 0}
              onPress={() => setQueueVisible(true)}
              style={({ pressed }) => [
                styles.queueButton,
                playback.queue.length === 0 && styles.disabledControl,
                pressed && styles.pressed,
              ]}>
              <ListMusic color={Colors.playerSecondary} size={23} />
            </Pressable>
          </View>

          {statusMessage ? <Text style={styles.status}>{statusMessage}</Text> : null}
        </View>
      </View>

      <Modal
        animationType="slide"
        onRequestClose={() => setOptionsVisible(false)}
        transparent
        visible={optionsVisible}>
        <Pressable
          accessibilityLabel="Close playback options"
          onPress={() => setOptionsVisible(false)}
          style={styles.modalBackdrop}>
          <Pressable
            onPress={(event) => event.stopPropagation()}
            style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, Spacing.xl) }]}>
            <Text style={styles.modalTitle}>Playback options</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                disabled: disabled || playback.queue.length < 2,
                selected: playback.isShuffled,
              }}
              disabled={disabled || playback.queue.length < 2}
              onPress={() => {
                void playback.toggleShuffle();
                setOptionsVisible(false);
              }}
              style={({ pressed }) => [styles.optionRow, pressed && styles.pressed]}>
              <Shuffle color={Colors.playerAccent} size={20} />
              <Text style={styles.optionText}>
                {playback.isShuffled ? 'Turn shuffle off' : 'Turn shuffle on'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled, selected: playback.repeatMode !== 'none' }}
              disabled={disabled}
              onPress={() => {
                void playback.toggleRepeatMode();
                setOptionsVisible(false);
              }}
              style={({ pressed }) => [styles.optionRow, pressed && styles.pressed]}>
              <Repeat2 color={Colors.playerAccent} size={20} />
              <Text style={styles.optionText}>
                {playback.repeatMode === 'none'
                  ? 'Repeat off'
                  : playback.repeatMode === 'all'
                    ? 'Repeat all tracks'
                    : 'Repeat current track'}
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        animationType="slide"
        onRequestClose={() => setQueueVisible(false)}
        transparent
        visible={queueVisible}>
        <Pressable
          accessibilityLabel="Close playback queue"
          onPress={() => setQueueVisible(false)}
          style={styles.modalBackdrop}>
          <Pressable
            onPress={(event) => event.stopPropagation()}
            style={[styles.modalSheet, styles.queueSheet, { paddingBottom: Math.max(insets.bottom, Spacing.xl) }]}>
            <Text style={styles.modalTitle}>Up next</Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              {playback.queue.map((song, index) => (
                <Pressable
                  accessibilityRole="button"
                  key={song.id}
                  onPress={() => {
                    void playback.playQueue(playback.queue, index);
                    setQueueVisible(false);
                  }}
                  style={({ pressed }) => [
                    styles.queueItem,
                    playback.queueIndex === index && styles.currentQueueItem,
                    pressed && styles.pressed,
                  ]}>
                  <View style={styles.queueItemDetails}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.optionText,
                        playback.queueIndex === index && styles.currentQueueText,
                      ]}>
                      {song.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.queueArtist}>
                      {song.artist ?? 'Unknown artist'}
                    </Text>
                  </View>
                  {playback.queueIndex === index && playback.isPlaying ? (
                    <Text style={styles.nowPlaying}>PLAYING</Text>
                  ) : null}
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.playerBackground,
  },
  container: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
  },
  header: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    height: 48,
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
    color: Colors.playerSecondary,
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
    justifyContent: 'space-between',
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  artwork: {
    marginBottom: Spacing.md,
    borderRadius: 26,
  },
  trackDetails: {
    width: '100%',
    marginBottom: Spacing.md,
  },
  trackHeading: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  trackTitle: {
    flex: 1,
    color: Colors.playerAccent,
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  trackActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trackAction: {
    width: 38,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artist: {
    color: Colors.playerSecondary,
    fontSize: 15,
    marginTop: Spacing.xs,
  },
  progressSection: {
    width: '100%',
    marginTop: 'auto',
    marginBottom: Spacing.lg,
  },
  progressTouchArea: {
    height: 24,
    justifyContent: 'center',
  },
  progressTrack: {
    height: 4,
    overflow: 'hidden',
    borderRadius: 2,
    backgroundColor: Colors.playerSurface,
  },
  progressFill: {
    height: '100%',
    backgroundColor: Colors.playerAccent,
  },
  timeLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
  },
  time: {
    color: Colors.playerSecondary,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  footer: {
    width: '100%',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  queueSummary: {
    color: Colors.playerSecondary,
    fontSize: 12,
  },
  queueButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  status: {
    color: Colors.playerSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginTop: Spacing.xs,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
  },
  modalSheet: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: Colors.playerSurface,
  },
  queueSheet: {
    maxHeight: '72%',
  },
  modalTitle: {
    color: Colors.playerText,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: Spacing.md,
  },
  optionRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderRadius: 12,
  },
  optionText: {
    flex: 1,
    color: Colors.playerText,
    fontSize: 15,
    fontWeight: '600',
  },
  queueItem: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    borderRadius: 12,
  },
  currentQueueItem: {
    backgroundColor: Colors.playerBackground,
  },
  queueItemDetails: {
    flex: 1,
    gap: Spacing.xs,
  },
  queueArtist: {
    color: Colors.playerSecondary,
    fontSize: 12,
  },
  currentQueueText: {
    color: Colors.playerAccent,
  },
  nowPlaying: {
    color: Colors.playerAccent,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  disabledControl: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.75,
  },
});
