import { router } from 'expo-router';
import {
  AudioLines,
  ChevronDown,
  Disc3,
  ListMusic,
  MoreVertical,
  Repeat1,
  Repeat2,
  Shuffle,
  X,
} from 'lucide-react-native';
import { memo, useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type ListRenderItemInfo,
  type AccessibilityActionEvent,
  type NativeSyntheticEvent,
  type NativeTouchEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/common/bottom-sheet';
import { AlbumArtwork } from '@/components/music/album-artwork';
import { PlaybackControls } from '@/components/player/playback-controls';
import { Colors } from '@/constants/colors';
import { Layout, Radius, Spacing, Typography } from '@/constants/config';
import {
  usePlaybackActions,
  usePlaybackLibrary,
  usePlaybackProgress,
  usePlaybackQueue,
} from '@/hooks/usePlayback';
import type { Song } from '@/types/music';
import { formatDuration } from '@/utils/format-duration';

interface PlayerProgressProps {
  disabled: boolean;
}

const PlayerProgress = memo(function PlayerProgress({ disabled }: PlayerProgressProps) {
  const { currentSong, status } = usePlaybackLibrary();
  const { duration, position } = usePlaybackProgress();
  const { seekTo } = usePlaybackActions();
  const [progressWidth, setProgressWidth] = useState(0);
  const totalDuration = duration || currentSong?.duration || 0;
  const progress = totalDuration > 0 ? Math.min(position / totalDuration, 1) : 0;
  const seekDisabled = disabled || status !== 'ready' || totalDuration <= 0;

  const updateProgressWidth = (event: LayoutChangeEvent) => {
    setProgressWidth(event.nativeEvent.layout.width);
  };

  const seekFromTouch = (event: NativeSyntheticEvent<NativeTouchEvent>) => {
    if (totalDuration > 0 && progressWidth > 0) {
      const ratio = Math.max(0, Math.min(event.nativeEvent.locationX / progressWidth, 1));
      void seekTo(ratio * totalDuration);
    }
  };

  const seekFromAccessibility = (event: AccessibilityActionEvent) => {
    if (seekDisabled) {
      return;
    }
    const step = Math.max(10, totalDuration / 20);
    const direction = event.nativeEvent.actionName === 'increment' ? 1 : -1;
    const nextPosition = Math.max(0, Math.min(position + direction * step, totalDuration));
    void seekTo(nextPosition);
  };

  return (
    <View style={styles.progressSection}>
      <Pressable
        accessibilityActions={[
          { name: 'increment', label: 'Forward' },
          { name: 'decrement', label: 'Back' },
        ]}
        accessibilityLabel="Seek through current song"
        accessibilityRole="adjustable"
        accessibilityValue={{
          min: 0,
          max: Math.round(totalDuration),
          now: Math.round(Math.min(position, totalDuration)),
        }}
        disabled={seekDisabled}
        onAccessibilityAction={seekFromAccessibility}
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
        <Text style={styles.time}>{formatDuration(position)}</Text>
        <Text style={styles.time}>{formatDuration(totalDuration > 0 ? totalDuration : null)}</Text>
      </View>
    </View>
  );
});

interface QueueListProps {
  isPlaying: boolean;
  onSelect: (index: number) => void;
  order: number[] | null;
  queue: Song[];
  queueIndex: number | null;
}

interface QueueRowProps {
  current: boolean;
  index: number;
  isPlaying: boolean;
  onSelect: (index: number) => void;
  song: Song;
}

const QUEUE_ROW_STRIDE = 58;

function getQueueItemLayout(_: ArrayLike<Song | number> | null | undefined, index: number) {
  return {
    length: QUEUE_ROW_STRIDE,
    offset: QUEUE_ROW_STRIDE * index,
    index,
  };
}

const QueueRow = memo(function QueueRow({
  current,
  index,
  isPlaying,
  onSelect,
  song,
}: QueueRowProps) {
  const handlePress = useCallback(() => onSelect(index), [index, onSelect]);

  return (
    <Pressable
      accessibilityRole="button"
      onPress={handlePress}
      style={({ pressed }) => [
        styles.queueItem,
        current && styles.currentQueueItem,
        pressed && styles.pressed,
      ]}>
      <AlbumArtwork
        accessibilityLabel={`${song.title} artwork`}
        albumId={song.albumId}
        recyclingKey={song.id}
        size={40}
        uri={song.artworkUri}
      />
      <View style={styles.queueItemDetails}>
        <Text numberOfLines={1} style={[styles.queueTitle, current && styles.currentQueueText]}>
          {song.title}
        </Text>
        <Text numberOfLines={1} style={styles.queueArtist}>
          {song.artist ?? 'Unknown artist'}
        </Text>
      </View>
      {current && isPlaying ? (
        <AudioLines color={Colors.accent} size={16} strokeWidth={2} />
      ) : null}
    </Pressable>
  );
});

const QueueList = memo(function QueueList({
  isPlaying,
  onSelect,
  order,
  queue,
  queueIndex,
}: QueueListProps) {
  const renderQueueItem = useCallback(
    ({ item, index }: ListRenderItemInfo<Song | number>) => {
      const itemQueueIndex = typeof item === 'number' ? item : index;
      const song = typeof item === 'number' ? queue[item] : item;
      if (!song) {
        return null;
      }

      return (
        <QueueRow
          current={itemQueueIndex === queueIndex}
          index={itemQueueIndex}
          isPlaying={isPlaying}
          onSelect={onSelect}
          song={song}
        />
      );
    },
    [isPlaying, onSelect, queue, queueIndex],
  );

  return (
    <FlatList
      contentContainerStyle={styles.queueContent}
      data={order ?? queue}
      getItemLayout={getQueueItemLayout}
      initialNumToRender={12}
      initialScrollIndex={queueIndex !== null && queueIndex > 0 ? queueIndex : undefined}
      keyExtractor={(item) =>
        typeof item === 'number' ? (queue[item]?.id ?? String(item)) : item.id
      }
      maxToRenderPerBatch={10}
      removeClippedSubviews
      renderItem={renderQueueItem}
      showsVerticalScrollIndicator={false}
      style={styles.queueScroll}
      updateCellsBatchingPeriod={50}
      windowSize={7}
    />
  );
});

export default function PlayerScreen() {
  const { width, height } = useWindowDimensions();
  const {
    canSkipNext,
    currentSong,
    error,
    isBuffering,
    isPlaying,
    notificationWarning,
    repeatMode,
    status,
  } = usePlaybackLibrary();
  const { queue, queueIndex, queueOrder, isShuffled } = usePlaybackQueue();
  const {
    playQueue,
    skipToNext,
    skipToPrevious,
    stopAndRelease,
    togglePlayback,
    toggleRepeatMode,
    toggleShuffle,
  } = usePlaybackActions();
  const [artworkAreaHeight, setArtworkAreaHeight] = useState(0);
  const [optionsVisible, setOptionsVisible] = useState(false);
  const [queueVisible, setQueueVisible] = useState(false);
  const closingRef = useRef(false);
  const maxArtworkSize = Math.min(width - Spacing.xl * 2, 340);
  const artworkSize = Math.max(
    0,
    Math.min(maxArtworkSize, artworkAreaHeight > 0 ? artworkAreaHeight : height * 0.3),
  );
  const disabled = status !== 'ready' || currentSong === null;
  const nextDisabled = disabled || !canSkipNext;
  const statusMessage =
    error ??
    notificationWarning ??
    (status === 'initializing'
      ? 'Preparing audio player…'
      : status === 'unsupported'
        ? 'Playback is available in the Android app.'
        : status === 'error'
          ? 'The audio player could not be started.'
          : isBuffering
            ? 'Buffering audio…'
            : '');

  const closePlayer = () => {
    if (closingRef.current) {
      return;
    }
    closingRef.current = true;

    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const updateArtworkArea = useCallback((event: LayoutChangeEvent) => {
    const nextHeight = Math.floor(event.nativeEvent.layout.height);
    setArtworkAreaHeight((current) => (Math.abs(current - nextHeight) > 1 ? nextHeight : current));
  }, []);

  const selectQueueItem = useCallback(
    (index: number) => {
      if (!queue[index]) {
        return;
      }
      void playQueue(queue, index);
      setQueueVisible(false);
    },
    [playQueue, queue],
  );

  const handleNext = useCallback(() => {
    void skipToNext();
  }, [skipToNext]);
  const handlePlayPause = useCallback(() => {
    void togglePlayback();
  }, [togglePlayback]);
  const handlePrevious = useCallback(() => {
    void skipToPrevious();
  }, [skipToPrevious]);
  const handleRepeat = useCallback(() => {
    void toggleRepeatMode();
  }, [toggleRepeatMode]);
  const handleShuffle = useCallback(() => {
    void toggleShuffle();
  }, [toggleShuffle]);
  const handleStop = useCallback(() => {
    void stopAndRelease();
  }, [stopAndRelease]);

  const repeatLabel = repeatMode === 'none' ? 'Off' : repeatMode === 'all' ? 'All' : 'One';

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
            {isBuffering ? (
              <ActivityIndicator color={Colors.accent} size="small" />
            ) : (
              <View style={[styles.statusDot, isPlaying && styles.statusDotActive]} />
            )}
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
              accessibilityLabel={currentSong?.title ?? 'Album artwork placeholder'}
              albumId={currentSong?.albumId}
              recyclingKey={currentSong?.id}
              size={artworkSize}
              style={styles.artwork}
              uri={currentSong?.artworkUri}
            />
          </View>

          <View style={styles.trackDetails}>
            <View style={styles.titleRow}>
              <View style={styles.titleBlock}>
                <Text numberOfLines={1} style={styles.trackTitle}>
                  {currentSong?.title ?? 'Nothing playing'}
                </Text>
                <Text numberOfLines={1} style={styles.artist}>
                  {currentSong
                    ? (currentSong.artist ?? 'Unknown artist')
                    : 'Choose a song from your library'}
                </Text>
              </View>
            </View>
            {currentSong?.album ? (
              <View style={styles.albumRow}>
                <Disc3 color={Colors.muted} size={12} strokeWidth={2} />
                <Text numberOfLines={1} style={styles.album}>
                  {currentSong.album}
                </Text>
              </View>
            ) : null}
          </View>

          <PlayerProgress disabled={disabled} />

          <PlaybackControls
            disabled={disabled}
            isPlaying={isPlaying}
            isShuffled={isShuffled}
            nextDisabled={nextDisabled}
            onNext={handleNext}
            onPlayPause={handlePlayPause}
            onPrevious={handlePrevious}
            onRepeat={handleRepeat}
            onShuffle={handleShuffle}
            repeatMode={repeatMode}
            shuffleDisabled={disabled || queue.length < 2}
          />

          <View style={styles.footer}>
            <Text numberOfLines={1} style={styles.queueSummary}>
              {queueIndex === null
                ? 'Your music, on this device'
                : `Track ${(queueOrder?.indexOf(queueIndex) ?? queueIndex) + 1} of ${queue.length}`}
            </Text>
            <View style={styles.footerActions}>
              <Pressable
                accessibilityLabel="Stop playback and remove media controls"
                accessibilityRole="button"
                disabled={disabled}
                onPress={handleStop}
                style={({ pressed }) => [
                  styles.queueButton,
                  disabled && styles.disabledControl,
                  pressed && styles.pressed,
                ]}>
                <X color={Colors.text} size={20} strokeWidth={2} />
              </Pressable>
              <Pressable
                accessibilityLabel={`Open queue, ${queue.length} tracks`}
                accessibilityRole="button"
                disabled={queue.length === 0}
                onPress={() => setQueueVisible(true)}
                style={({ pressed }) => [
                  styles.queueButton,
                  queue.length === 0 && styles.disabledControl,
                  pressed && styles.pressed,
                ]}>
                <ListMusic color={Colors.text} size={20} strokeWidth={2} />
              </Pressable>
            </View>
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
              disabled: disabled || queue.length < 2,
              selected: isShuffled,
            }}
            disabled={disabled || queue.length < 2}
            onPress={() => {
              void toggleShuffle();
              setOptionsVisible(false);
            }}
            style={({ pressed }) => [
              styles.optionRow,
              (disabled || queue.length < 2) && styles.disabledControl,
              pressed && styles.pressed,
            ]}>
            <Shuffle
              color={isShuffled ? Colors.accent : Colors.secondary}
              size={20}
              strokeWidth={2}
            />
            <Text style={styles.optionText}>Shuffle</Text>
            <Text style={[styles.optionState, isShuffled && styles.optionStateActive]}>
              {isShuffled ? 'On' : 'Off'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled, selected: repeatMode !== 'none' }}
            disabled={disabled}
            onPress={() => {
              void toggleRepeatMode();
              setOptionsVisible(false);
            }}
            style={({ pressed }) => [
              styles.optionRow,
              disabled && styles.disabledControl,
              pressed && styles.pressed,
            ]}>
            {repeatMode === 'single' ? (
              <Repeat1 color={Colors.accent} size={20} strokeWidth={2} />
            ) : (
              <Repeat2
                color={repeatMode === 'none' ? Colors.secondary : Colors.accent}
                size={20}
                strokeWidth={2}
              />
            )}
            <Text style={styles.optionText}>Repeat</Text>
            <Text style={[styles.optionState, repeatMode !== 'none' && styles.optionStateActive]}>
              {repeatLabel}
            </Text>
          </Pressable>
        </View>
      </BottomSheet>

      <BottomSheet
        closeLabel="Close playback queue"
        maxHeight="72%"
        onClose={() => setQueueVisible(false)}
        subtitle={`${queue.length} ${queue.length === 1 ? 'track' : 'tracks'}`}
        title="Up next"
        visible={queueVisible}>
        {queueVisible ? (
          <QueueList
            isPlaying={isPlaying}
            onSelect={selectQueueItem}
            order={queueOrder}
            queue={queue}
            queueIndex={queueIndex}
          />
        ) : null}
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
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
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
