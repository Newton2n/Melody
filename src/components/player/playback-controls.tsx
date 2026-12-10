import { Pause, Play, Repeat1, Repeat2, Shuffle, SkipBack, SkipForward } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Layout, Radius, Spacing } from '@/constants/config';
import type { RepeatMode } from '@/types/playback';

interface PlaybackControlsProps {
  disabled: boolean;
  shuffleDisabled: boolean;
  nextDisabled: boolean;
  isPlaying: boolean;
  isShuffled: boolean;
  repeatMode: RepeatMode;
  onPlayPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onShuffle: () => void;
  onRepeat: () => void;
}

export const PlaybackControls = memo(function PlaybackControls({
  disabled,
  shuffleDisabled,
  nextDisabled,
  isPlaying,
  isShuffled,
  repeatMode,
  onPlayPause,
  onPrevious,
  onNext,
  onShuffle,
  onRepeat,
}: PlaybackControlsProps) {
  const RepeatIcon = repeatMode === 'single' ? Repeat1 : Repeat2;

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityLabel={isShuffled ? 'Turn shuffle off' : 'Turn shuffle on'}
        accessibilityRole="button"
        accessibilityState={{ disabled: shuffleDisabled, selected: isShuffled }}
        disabled={shuffleDisabled}
        hitSlop={4}
        onPress={onShuffle}
        style={({ pressed }) => [
          styles.secondaryControl,
          shuffleDisabled && styles.disabledControl,
          pressed && styles.pressed,
        ]}>
        <Shuffle
          color={isShuffled ? Colors.accent : Colors.secondary}
          size={20}
          strokeWidth={2}
        />
      </Pressable>
      <Pressable
        accessibilityLabel="Previous track"
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        hitSlop={4}
        onPress={onPrevious}
        style={({ pressed }) => [
          styles.skipControl,
          disabled && styles.disabledControl,
          pressed && styles.pressed,
        ]}>
        <SkipBack color={Colors.text} fill={Colors.text} size={26} />
      </Pressable>
      <Pressable
        accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPlayPause}
        style={({ pressed }) => [
          styles.playControl,
          disabled && styles.disabledPlayControl,
          pressed && styles.pressed,
        ]}>
        {isPlaying ? (
          <Pause
            color={disabled ? Colors.disabled : Colors.text}
            fill={disabled ? Colors.disabled : Colors.text}
            size={26}
          />
        ) : (
          <Play
            color={disabled ? Colors.disabled : Colors.text}
            fill={disabled ? Colors.disabled : Colors.text}
            size={26}
            style={styles.playIcon}
          />
        )}
      </Pressable>
      <Pressable
        accessibilityLabel="Next track"
        accessibilityRole="button"
        accessibilityState={{ disabled: nextDisabled }}
        disabled={nextDisabled}
        hitSlop={4}
        onPress={onNext}
        style={({ pressed }) => [
          styles.skipControl,
          nextDisabled && styles.disabledControl,
          pressed && styles.pressed,
        ]}>
        <SkipForward color={Colors.text} fill={Colors.text} size={26} />
      </Pressable>
      <Pressable
        accessibilityLabel={
          repeatMode === 'none'
            ? 'Repeat off'
            : repeatMode === 'all'
              ? 'Repeat all tracks'
              : 'Repeat current track'
        }
        accessibilityRole="button"
        accessibilityState={{ disabled, selected: repeatMode !== 'none' }}
        disabled={disabled}
        hitSlop={4}
        onPress={onRepeat}
        style={({ pressed }) => [
          styles.secondaryControl,
          disabled && styles.disabledControl,
          pressed && styles.pressed,
        ]}>
        <RepeatIcon
          color={repeatMode === 'none' ? Colors.secondary : Colors.accent}
          size={20}
          strokeWidth={2}
        />
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xs,
  },
  secondaryControl: {
    width: Layout.touchTarget,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipControl: {
    width: 48,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playControl: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
  },
  disabledPlayControl: {
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
  },
  playIcon: {
    marginLeft: 2,
  },
  disabledControl: {
    opacity: 0.38,
  },
  pressed: {
    opacity: 0.72,
  },
});
