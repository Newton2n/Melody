import { router } from 'expo-router';
import {
  AudioLines,
  ChevronDown,
  Disc3,
  Heart,
  ListMusic,
  MoreVertical,
  Repeat2,
  Shuffle,
} from 'lucide-react-native';
import { useState } from 'react';
import {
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
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/common/bottom-sheet';
import { AlbumArtwork } from '@/components/music/album-artwork';
import { PlaybackControls } from '@/components/player/playback-controls';
import { Colors } from '@/constants/colors';
import { Layout, Radius, Spacing, Typography } from '@/constants/config';
import { usePlayback } from '@/hooks/usePlayback';
import { formatDuration } from '@/utils/format-duration';

export default function PlayerScreen() {
  const { width, height } = useWindowDimensions();
  const [progressWidth, setProgressWidth] = useState(0);
  const [artworkAreaHeight, setArtworkAreaHeight] = useState(0);
  const [isFavorite, setIsFavorite] = useState(false);
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [queueVisible, setQueueVisible] = useState(false);
  const playback = usePlayback();
  const maxArtworkSize = Math.min(width - Spacing.xl * 2, 340);
  const artworkSize = Math.max(
    0,
    Math.min(maxArtworkSize, artworkAreaHeight > 0 ? artworkAreaHeight : height * 0.3),
  );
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
          : '');

  const closePlayer = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const updateProgressWidth = (event: LayoutChangeEvent) => {
    setProgressWidth(event.nativeEvent.layout.width);
  };

  const updateArtworkArea = (event: LayoutChangeEvent) => {
    const nextHeight = Math.floor(event.nativeEvent.layout.height);
    setArtworkAreaHeight((current) => (Math.abs(current - nextHeight) > 1 ? nextHeight : current));
  };

  const seekFromTouch = (event: NativeSyntheticEvent<NativeTouchEvent>) => {
    if (duration > 0 && progressWidth > 0) {
      const ratio = Math.max(0, Math.min(event.nativeEvent.locationX / progressWidth, 1));
      void playback.seekTo(ratio * duration);
    }
  };

  const repeatLabel =
    playback.repeatMode === 'none' ? 'Off' : playback.repeatMode === 'all' ? 'All' : 'One';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable
            accessibilityLabel="Close player"
            accessibilityRole="button"
            hitSlop={8}
            onPress={closePlayer}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
            <ChevronDown color={Colors.text} size={24} strokeWidth={2} />
          </Pressable>
          <View style={styles.headerLabel}>
            <View style={[styles.statusDot, playback.isPlaying && styles.statusDotActive]} />
            <Text style={styles.headerTitle}>NOW PLAYING</Text>
          </View>
          <Pressable
            accessibilityLabel="More playback options"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setOptionsVisible(true)}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
            <MoreVertical color={Colors.secondary} size={22} strokeWidth={2} />
          </Pressable>
        </View>

        <View style={styles.playerContent}>
          <View onLayout={updateArtworkArea} style={styles.artworkArea}>
            <AlbumArtwork
              accessibilityLabel={playback.currentSong?.title ?? 'Album artwork placeholder'}
              size={artworkSize}
              style={styles.artwork}
              uri={playback.currentSong?.artworkUri}
            />
          </View>

          <View style={styles.trackDetails}>
            <View style={styles.titleRow}>
              <View style={styles.titleBlock}>
                <Text numberOfLines={1} style={styles.trackTitle}>
                  {playback.currentSong?.title ?? 'Nothing playing'}
                </Text>
                <Text numberOfLines={1} style={styles.artist}>
                  {playback.currentSong?.artist ?? 'Choose a song from your library'}
                </Text>
              </View>
              <Pressable
                accessibilityLabel={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                accessibilityRole="button"
                accessibilityState={{ disabled, selected: isFavorite }}
                disabled={disabled}
                hitSlop={4}
                onPress={() => setIsFavorite((favorite) => !favorite)}
                style={({ pressed }) => [
                  styles.favoriteButton,
                  disabled && styles.disabledControl,
                  pressed && styles.pressed,
                ]}>
                <Heart
                  color={isFavorite ? Colors.accent : Colors.secondary}
                  fill={isFavorite ? Colors.accent : 'transparent'}
                  size={22}
                  strokeWidth={2}
                />
              </Pressable>
            </View>
            {playback.currentSong?.album ? (
              <View style={styles.albumRow}>
                <Disc3 color={Colors.muted} size={12} strokeWidth={2} />
                <Text numberOfLines={1} style={styles.album}>
                  {playback.currentSong.album}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.progressSection}>
            <Pressable
              accessibilityLabel="Seek through current song"
              accessibilityRole="adjustable"
              accessibilityValue={{
                min: 0,
                max: Math.round(duration),
                now: Math.round(Math.min(playback.position, duration)),
              }}
              disabled={disabled || duration <= 0}
              onLayout={updateProgressWidth}
              onPress={seekFromTouch}
              style={styles.progressTouchArea}>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
                {progress > 0 ? (
                  <View
                    pointerEvents="none"
                    style={[styles.progressThumb, { left: `${progress * 100}%` }]}
                  />
                ) : null}
              </View>
            </Pressable>
            <View style={styles.timeLabels}>
              <Text style={styles.time}>{formatDuration(playback.position)}</Text>
              <Text style={styles.time}>{formatDuration(duration > 0 ? duration : null)}</Text>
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
            <Text numberOfLines={1} style={styles.queueSummary}>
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
              <ListMusic color={Colors.text} size={20} strokeWidth={2} />
            </Pressable>
          </View>

          {statusMessage ? <Text style={styles.status}>{statusMessage}</Text> : null}
        </View>
      </View>

      <BottomSheet
        closeLabel="Close playback options"
        onClose={() => setOptionsVisible(false)}
        subtitle="Shuffle and repeat the current queue"
        title="Playback options"
        visible={optionsVisible}>
        <View style={styles.optionList}>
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
            style={({ pressed }) => [
              styles.optionRow,
              (disabled || playback.queue.length < 2) && styles.disabledControl,
              pressed && styles.pressed,
            ]}>
            <Shuffle
              color={playback.isShuffled ? Colors.accent : Colors.secondary}
              size={20}
              strokeWidth={2}
            />
            <Text style={styles.optionText}>Shuffle</Text>
            <Text style={[styles.optionState, playback.isShuffled && styles.optionStateActive]}>
              {playback.isShuffled ? 'On' : 'Off'}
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
            style={({ pressed }) => [
              styles.optionRow,
              disabled && styles.disabledControl,
              pressed && styles.pressed,
            ]}>
            <Repeat2
              color={playback.repeatMode === 'none' ? Colors.secondary : Colors.accent}
              size={20}
              strokeWidth={2}
            />
            <Text style={styles.optionText}>Repeat</Text>
            <Text
              style={[
                styles.optionState,
                playback.repeatMode !== 'none' && styles.optionStateActive,
              ]}>
              {repeatLabel}
            </Text>
          </Pressable>
        </View>
      </BottomSheet>

      <BottomSheet
        closeLabel="Close playback queue"
        maxHeight="72%"
        onClose={() => setQueueVisible(false)}
        subtitle={`${playback.queue.length} ${playback.queue.length === 1 ? 'track' : 'tracks'}`}
        title="Up next"
        visible={queueVisible}>
        <ScrollView
          contentContainerStyle={styles.queueContent}
          showsVerticalScrollIndicator={false}
          style={styles.queueScroll}>
          {playback.queue.map((song, index) => {
            const current = playback.queueIndex === index;
            return (
              <Pressable
                accessibilityRole="button"
                key={`${song.id}-${index}`}
                onPress={() => {
                  void playback.playQueue(playback.queue, index);
                  setQueueVisible(false);
                }}
                style={({ pressed }) => [
                  styles.queueItem,
                  current && styles.currentQueueItem,
                  pressed && styles.pressed,
                ]}>
                <AlbumArtwork
                  accessibilityLabel={`${song.title} artwork`}
                  size={40}
                  uri={song.artworkUri}
                />
                <View style={styles.queueItemDetails}>
                  <Text
                    numberOfLines={1}
                    style={[styles.queueTitle, current && styles.currentQueueText]}>
                    {song.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.queueArtist}>
                    {song.artist ?? 'Unknown artist'}
                  </Text>
                </View>
                {current && playback.isPlaying ? (
                  <AudioLines color={Colors.accent} size={16} strokeWidth={2} />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </BottomSheet>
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
    maxWidth: 440,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerButton: {
    width: Layout.touchTarget,
    height: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.disabled,
  },
  statusDotActive: {
    backgroundColor: Colors.accent,
  },
  headerTitle: {
    ...Typography.micro,
    color: Colors.muted,
  },
  playerContent: {
    width: '100%',
    maxWidth: 440,
    flex: 1,
    gap: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  artworkArea: {
    flex: 1,
    minHeight: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artwork: {
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
  },
  trackDetails: {
    width: '100%',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  trackTitle: {
    ...Typography.display,
    color: Colors.text,
  },
  artist: {
    ...Typography.body,
    color: Colors.secondary,
  },
  albumRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.xs,
  },
  album: {
    ...Typography.caption,
    flex: 1,
    color: Colors.muted,
  },
  favoriteButton: {
    width: Layout.touchTarget,
    height: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressSection: {
    width: '100%',
  },
  progressTouchArea: {
    height: 24,
    justifyContent: 'center',
  },
  progressTrack: {
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
  },
  progressThumb: {
    position: 'absolute',
    top: -3,
    width: 10,
    height: 10,
    marginLeft: -5,
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
  },
  timeLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  time: {
    ...Typography.caption,
    color: Colors.muted,
    fontVariant: ['tabular-nums'],
  },
  footer: {
    width: '100%',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  queueSummary: {
    ...Typography.caption,
    flex: 1,
    color: Colors.muted,
  },
  queueButton: {
    width: Layout.touchTarget,
    height: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
  },
  status: {
    ...Typography.caption,
    minHeight: 16,
    color: Colors.muted,
    textAlign: 'center',
  },
  optionList: {
    gap: Spacing.xs,
  },
  optionRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
  },
  optionText: {
    ...Typography.body,
    flex: 1,
    color: Colors.text,
  },
  optionState: {
    ...Typography.label,
    color: Colors.muted,
  },
  optionStateActive: {
    color: Colors.text,
  },
  queueContent: {
    paddingBottom: Spacing.xs,
  },
  queueScroll: {
    flexShrink: 1,
  },
  queueItem: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.sm,
    marginBottom: 2,
    borderRadius: Radius.sm,
  },
  currentQueueItem: {
    backgroundColor: Colors.accentSoft,
  },
  queueItemDetails: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  queueTitle: {
    ...Typography.label,
    color: Colors.text,
  },
  queueArtist: {
    ...Typography.caption,
    color: Colors.secondary,
  },
  currentQueueText: {
    color: Colors.text,
    fontWeight: '600',
  },
  disabledControl: {
    opacity: 0.38,
  },
  pressed: {
    opacity: 0.72,
  },
});
