import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { Colors } from '@/constants/colors';
import { Layout, Radius } from '@/constants/config';

interface DjSliderProps {
  accessibilityLabel: string;
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  centered?: boolean;
  deferUpdates?: boolean;
  onChange: (nextValue: number) => void;
}

const THROTTLE_MS = 24;
const THUMB_SIZE = 16;

export const DjSlider = memo(function DjSlider({
  accessibilityLabel,
  value,
  min = 0,
  max = 1,
  disabled = false,
  centered = false,
  deferUpdates = false,
  onChange,
}: DjSliderProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const trackWidthRef = useRef(0);
  const isDraggingRef = useRef(false);
  const lastEmitAtRef = useRef(0);
  const pendingValueRef = useRef<number | null>(null);
  const range = max - min;
  const ratio = range > 0 ? Math.max(0, Math.min(1, (value - min) / range)) : 0;

  const animRatio = useRef(new Animated.Value(ratio)).current;

  useEffect(() => {
    if (!isDraggingRef.current) {
      animRatio.setValue(ratio);
    }
  }, [animRatio, ratio]);

  const updateWidth = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    trackWidthRef.current = nextWidth;
    setTrackWidth((current) => (Math.abs(current - nextWidth) > 0.5 ? nextWidth : current));
  }, []);

  const ratioFromEvent = useCallback((event: GestureResponderEvent): number | null => {
    const width = trackWidthRef.current;
    if (width <= 0) {
      return null;
    }
    return Math.max(0, Math.min(1, event.nativeEvent.locationX / width));
  }, []);

  const handleGrant = useCallback(
    (event: GestureResponderEvent) => {
      if (disabled || range <= 0) {
        return;
      }
      const nextRatio = ratioFromEvent(event);
      if (nextRatio === null) {
        return;
      }
      isDraggingRef.current = true;
      animRatio.setValue(nextRatio);
      const nextValue = min + nextRatio * range;
      pendingValueRef.current = nextValue;
      lastEmitAtRef.current = Date.now();
      if (!deferUpdates) {
        onChange(nextValue);
      }
    },
    [animRatio, deferUpdates, disabled, min, onChange, range, ratioFromEvent],
  );

  const handleMove = useCallback(
    (event: GestureResponderEvent) => {
      if (disabled || range <= 0) {
        return;
      }
      const nextRatio = ratioFromEvent(event);
      if (nextRatio === null) {
        return;
      }
      animRatio.setValue(nextRatio);
      const nextValue = min + nextRatio * range;
      pendingValueRef.current = nextValue;

      const now = Date.now();
      if (!deferUpdates && now - lastEmitAtRef.current >= THROTTLE_MS) {
        lastEmitAtRef.current = now;
        pendingValueRef.current = null;
        onChange(nextValue);
      }
    },
    [animRatio, deferUpdates, disabled, min, onChange, range, ratioFromEvent],
  );

  const handleRelease = useCallback(() => {
    if (!isDraggingRef.current) {
      return;
    }
    isDraggingRef.current = false;
    if (pendingValueRef.current !== null) {
      const finalValue = pendingValueRef.current;
      pendingValueRef.current = null;
      onChange(finalValue);
    }
  }, [onChange]);

  const thumbTranslateX = animRatio.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(0, trackWidth)],
  });

  const fillWidth = centered
    ? animRatio.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [trackWidth * 0.5, 0, trackWidth * 0.5],
      })
    : animRatio.interpolate({
        inputRange: [0, 1],
        outputRange: [0, trackWidth],
      });

  const fillLeft = centered
    ? animRatio.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [0, trackWidth * 0.5, trackWidth * 0.5],
      })
    : 0;

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="adjustable"
      onLayout={updateWidth}
      onResponderGrant={handleGrant}
      onResponderMove={handleMove}
      onResponderRelease={handleRelease}
      onResponderTerminate={handleRelease}
      onStartShouldSetResponder={() => !disabled}
      style={[styles.touchArea, disabled && styles.disabled]}>
      <View style={styles.track}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.fill,
            {
              left: fillLeft,
              width: fillWidth,
            },
          ]}
        />
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              transform: [{ translateX: thumbTranslateX }],
            },
          ]}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  touchArea: {
    minHeight: Layout.touchTarget,
    justifyContent: 'center',
  },
  track: {
    height: 4,
    borderRadius: Radius.full,
    backgroundColor: Colors.border,
  },
  fill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
  },
  thumb: {
    position: 'absolute',
    top: -(THUMB_SIZE - 4) / 2,
    left: -THUMB_SIZE / 2,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: Radius.full,
    backgroundColor: Colors.text,
    borderWidth: 2,
    borderColor: Colors.accent,
  },
  disabled: {
    opacity: 0.4,
  },
});
