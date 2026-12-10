import { Pause, Play, Repeat2, Shuffle, SkipBack, SkipForward } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/colors';
import { Spacing } from '@/constants/config';

interface PlaybackControlsProps {
  disabled: boolean;
  isPlaying: boolean;
  onPlayPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
}

export function PlaybackControls({
  disabled,
  isPlaying,
  onPlayPause,
  onPrevious,
  onNext,
}: PlaybackControlsProps) {
  return (
    <View style={styles.container}>
      <Pressable
        accessibilityLabel="Shuffle unavailable"
        accessibilityState={{ disabled: true }}
        disabled
        style={styles.secondaryControl}>
        <Shuffle color={Colors.muted} size={20} />
      </Pressable>
      <Pressable
        accessibilityLabel="Previous track"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPrevious}
        style={styles.skipControl}>
        <SkipBack color={Colors.secondary} size={25} fill={Colors.secondary} />
      </Pressable>
      <Pressable
        accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPlayPause}
        style={[styles.playControl, disabled && styles.disabledControl]}>
        {isPlaying ? (
          <Pause color={Colors.background} size={29} fill={Colors.background} />
        ) : (
          <Play color={Colors.background} size={29} fill={Colors.background} />
        )}
      </Pressable>
      <Pressable
        accessibilityLabel="Next track"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onNext}
        style={styles.skipControl}>
        <SkipForward color={Colors.secondary} size={25} fill={Colors.secondary} />
      </Pressable>
      <Pressable
        accessibilityLabel="Repeat unavailable"
        accessibilityState={{ disabled: true }}
        disabled
        style={styles.secondaryControl}>
        <Repeat2 color={Colors.muted} size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
  },
  secondaryControl: {
    width: 42,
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
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 34,
    backgroundColor: Colors.accent,
  },
  disabledControl: {
    opacity: 0.55,
  },
});
