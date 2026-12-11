import { FolderOpen, Pause, Play, Volume2 } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { DjSlider } from '@/components/dj/dj-slider';
import { AlbumArtwork } from '@/components/music/album-artwork';
import { Colors } from '@/constants/colors';
import { Layout, Radius, Spacing, Typography } from '@/constants/config';
import type { DeckProgressListener } from '@/hooks/useDjStudio';
import type { DeckId, DeckStatus } from '@/types/dj';
import type { Song } from '@/types/music';
import { formatDuration } from '@/utils/format-duration';

interface DjDeckCardProps {
  deckId: DeckId;
  song: Song | null;
  status: DeckStatus;
  volume: number;
  isPrimary?: boolean;
  onOpenPicker: (deck: DeckId) => void;
  onTogglePlay: (deck: DeckId) => void;
  onSeek: (deck: DeckId, seconds: number) => void;
  onVolumeChange: (deck: DeckId, volume: number) => void;
  subscribeProgress: (deck: DeckId, listener: DeckProgressListener) => () => void;
}

interface DjDeckProgressProps {
  deckId: DeckId;
  fallbackDuration: number;
  isLoaded: boolean;
  onSeek: (deck: DeckId, seconds: number) => void;
  subscribeProgress: (deck: DeckId, listener: DeckProgressListener) => () => void;
}

const PROGRESS_UPDATE_MS = 350;

const DjDeckProgress = memo(function DjDeckProgress({
  deckId,
  fallbackDuration,
  isLoaded,
  onSeek,
  subscribeProgress,
}: DjDeckProgressProps) {
  const [progress, setProgress] = useState({ position: 0, duration: 0 });
  const lastUpdateAt = useRef(0);
  const durationRef = useRef(0);
  const { fontScale } = useWindowDimensions();
  const timeStyle = useMemo(
    () => [styles.timeText, { lineHeight: 16 * fontScale }],
    [fontScale],
  );
  const handleProgress = useCallback((position: number, duration: number) => {
    const now = Date.now();
    if (now - lastUpdateAt.current >= PROGRESS_UPDATE_MS || duration !== durationRef.current) {
      lastUpdateAt.current = now;
      durationRef.current = duration;
      setProgress({ position, duration });
    }
  }, []);
  const handleSeek = useCallback((seconds: number) => onSeek(deckId, seconds), [deckId, onSeek]);

  useEffect(
    () => subscribeProgress(deckId, handleProgress),
    [deckId, handleProgress, subscribeProgress],
  );

  const totalDuration = progress.duration || fallbackDuration;

  return (
    <View style={styles.seekSection}>
      <DjSlider
        accessibilityLabel={`Deck ${deckId} seek position`}
        deferUpdates
        disabled={!isLoaded || totalDuration <= 0}
        max={totalDuration > 0 ? totalDuration : 1}
        min={0}
        onChange={handleSeek}
        value={progress.position}
      />
      <View style={styles.timeRow}>
        <Text style={timeStyle}>{formatDuration(progress.position)}</Text>
        <Text style={timeStyle}>
          {formatDuration(totalDuration > 0 ? totalDuration : null)}
        </Text>
      </View>
    </View>
  );
});

export const DjDeckCard = memo(function DjDeckCard({
  deckId,
  song,
  status,
  volume,
  isPrimary = false,
  onOpenPicker,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  subscribeProgress,
}: DjDeckCardProps) {
  const playDisabled = !song;
  const { fontScale } = useWindowDimensions();
  const titleStyle = useMemo(
    () => [styles.title, { lineHeight: 21 * fontScale }],
    [fontScale],
  );
  const artistStyle = useMemo(
    () => [styles.artist, { lineHeight: 16 * fontScale }],
    [fontScale],
  );
  const errorStyle = useMemo(
    () => [styles.errorText, { lineHeight: 16 * fontScale }],
    [fontScale],
  );
  const loadButtonTextStyle = useMemo(
    () => [styles.loadButtonText, { lineHeight: 16 * fontScale }],
    [fontScale],
  );
  const volumeValueStyle = useMemo(
    () => [styles.volumeValue, { width: 38 * fontScale, lineHeight: 16 * fontScale }],
    [fontScale],
  );
  const handleOpenPicker = useCallback(() => onOpenPicker(deckId), [deckId, onOpenPicker]);
  const handleTogglePlay = useCallback(() => onTogglePlay(deckId), [deckId, onTogglePlay]);
  const handleVolumeChange = useCallback(
    (nextVolume: number) => onVolumeChange(deckId, nextVolume),
    [deckId, onVolumeChange],
  );

  return (
    <View style={[styles.card, (status.isPlaying || isPrimary) && styles.activeCard]}>
      <View style={styles.topRow}>
        <View style={styles.badgeRow}>
          <View style={[styles.badge, status.isPlaying && styles.badgeActive]}>
            <Text
              style={[
                styles.badgeText,
                { lineHeight: 14 * fontScale },
                status.isPlaying && styles.badgeTextActive,
              ]}>
              DECK {deckId}
            </Text>
          </View>
          {status.isBuffering ? (
            <View style={styles.bufferingRow}>
              <ActivityIndicator color={Colors.accent} size="small" />
              <Text style={[styles.bufferingText, { lineHeight: 16 * fontScale }]}>
                Buffering…
              </Text>
            </View>
          ) : null}
        </View>

        <Pressable
          accessibilityLabel={`Load song into Deck ${deckId}`}
          accessibilityRole="button"
          onPress={handleOpenPicker}
          style={({ pressed }) => [styles.loadButton, pressed && styles.pressed]}>
          <FolderOpen color={Colors.text} size={14} strokeWidth={2} />
          <Text style={loadButtonTextStyle}>{song ? 'Change' : 'Load'}</Text>
        </Pressable>
      </View>

      <View style={styles.trackRow}>
        <AlbumArtwork
          accessibilityLabel={song ? `${song.title} artwork` : `Deck ${deckId} empty`}
          albumId={song?.albumId}
          recyclingKey={song?.id ?? `deck-${deckId}`}
          size={48}
          uri={song?.artworkUri}
        />
        <View style={styles.trackMeta}>
          <Text numberOfLines={1} style={titleStyle}>
            {song ? song.title : `Deck ${deckId} is empty`}
          </Text>
          <Text numberOfLines={1} style={artistStyle}>
            {song ? (song.artist ?? 'Unknown artist') : 'Tap Load to pick local or online music'}
          </Text>
          {status.error ? (
            <Text numberOfLines={1} style={errorStyle}>
              {status.error}
            </Text>
          ) : null}
        </View>

        <Pressable
          accessibilityLabel={
            status.isPlaying ? `Pause Deck ${deckId}` : `Play Deck ${deckId}`
          }
          accessibilityRole="button"
          disabled={playDisabled}
          onPress={handleTogglePlay}
          style={({ pressed }) => [
            styles.playButton,
            playDisabled && styles.disabled,
            pressed && styles.pressed,
          ]}>
          {status.isPlaying ? (
            <Pause color={Colors.onAccent} fill={Colors.onAccent} size={18} />
          ) : (
            <Play color={Colors.onAccent} fill={Colors.onAccent} size={18} />
          )}
        </Pressable>
      </View>

      <DjDeckProgress
        deckId={deckId}
        fallbackDuration={song?.duration ?? 0}
        isLoaded={status.isLoaded}
        onSeek={onSeek}
        subscribeProgress={subscribeProgress}
      />

      <View style={styles.volumeRow}>
        <Volume2 color={Colors.secondary} size={16} strokeWidth={2} />
        <View style={styles.volumeSliderWrap}>
          <DjSlider
            accessibilityLabel={`Deck ${deckId} volume`}
            max={1}
            min={0}
            onChange={handleVolumeChange}
            value={volume}
          />
        </View>
        <Text style={volumeValueStyle}>{Math.round(volume * 100)}%</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  activeCard: {
    borderColor: Colors.accentBorder,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  badgeActive: {
    backgroundColor: Colors.accentSoft,
    borderColor: Colors.accentBorder,
  },
  badgeText: {
    ...Typography.micro,
    color: Colors.secondary,
  },
  badgeTextActive: {
    color: Colors.accent,
  },
  bufferingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bufferingText: {
    ...Typography.caption,
    color: Colors.secondary,
  },
  loadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    minHeight: Layout.touchTarget,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
  },
  loadButtonText: {
    ...Typography.caption,
    fontWeight: '600',
    color: Colors.text,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  trackMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    ...Typography.body,
    fontWeight: '600',
    color: Colors.text,
  },
  artist: {
    ...Typography.caption,
    color: Colors.secondary,
  },
  errorText: {
    ...Typography.caption,
    color: Colors.accent,
  },
  playButton: {
    width: Layout.touchTarget,
    height: Layout.touchTarget,
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seekSection: {
    gap: 2,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  timeText: {
    ...Typography.caption,
    color: Colors.muted,
    fontVariant: ['tabular-nums'],
  },
  volumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  volumeSliderWrap: {
    flex: 1,
  },
  volumeValue: {
    ...Typography.caption,
    width: 38,
    textAlign: 'right',
    color: Colors.secondary,
    fontVariant: ['tabular-nums'],
  },
  disabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.72,
  },
});
