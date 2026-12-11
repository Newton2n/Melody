import { router } from 'expo-router';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  Plus,
  SkipForward,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react-native';
import { memo, useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListRenderItemInfo,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { DjDeckCard } from '@/components/dj/dj-deck-card';
import { DjSlider } from '@/components/dj/dj-slider';
import { DjSongPickerSheet } from '@/components/dj/dj-song-picker-sheet';
import { Colors } from '@/constants/colors';
import { AppConfig, Layout, Radius, Spacing, Typography } from '@/constants/config';
import { useDjStudio } from '@/hooks/useDjStudio';
import type { AutoDjQueueItem, DeckId } from '@/types/dj';
import type { Song } from '@/types/music';
import { computeEqualPowerGains } from '@/utils/dj-mix';

type PickerTarget = DeckId | 'queue' | null;
const CROSSFADE_OPTIONS = [4, 8, 12] as const;
const QueueSeparator = () => <View style={styles.queueSeparator} />;

interface FadeDurationButtonProps {
  seconds: number;
  selected: boolean;
  onSelect: (seconds: number) => void;
}

const FadeDurationButton = memo(function FadeDurationButton({
  seconds,
  selected,
  onSelect,
}: FadeDurationButtonProps) {
  const { fontScale } = useWindowDimensions();
  const buttonStyle = useMemo(
    () => [styles.fadePill, selected && styles.fadePillActive],
    [selected],
  );
  const textStyle = useMemo(
    () => [
      styles.fadePillText,
      selected && styles.fadePillTextActive,
      { lineHeight: 16 * fontScale },
    ],
    [fontScale, selected],
  );
  const handlePress = useCallback(() => onSelect(seconds), [onSelect, seconds]);

  return (
    <Pressable onPress={handlePress} style={buttonStyle}>
      <Text style={textStyle}>{seconds}s</Text>
    </Pressable>
  );
});

interface DjQueueRowProps {
  item: AutoDjQueueItem;
  index: number;
  itemCount: number;
  rowHeight: number;
  fontScale: number;
  onMove: (queueId: string, direction: 'up' | 'down') => void;
  onRemove: (queueId: string) => void;
}

const DjQueueRow = memo(function DjQueueRow({
  item,
  index,
  itemCount,
  rowHeight,
  fontScale,
  onMove,
  onRemove,
}: DjQueueRowProps) {
  const rowStyle = useMemo(() => [styles.queueItem, { height: rowHeight }], [rowHeight]);
  const upStyle = useMemo(
    () => [styles.iconBtn, index === 0 && styles.disabled],
    [index],
  );
  const downStyle = useMemo(
    () => [styles.iconBtn, index === itemCount - 1 && styles.disabled],
    [index, itemCount],
  );
  const handleMoveUp = useCallback(() => onMove(item.queueId, 'up'), [item.queueId, onMove]);
  const handleMoveDown = useCallback(() => onMove(item.queueId, 'down'), [item.queueId, onMove]);
  const handleRemove = useCallback(() => onRemove(item.queueId), [item.queueId, onRemove]);

  return (
    <View style={rowStyle}>
      <View style={styles.queueMeta}>
        <Text numberOfLines={1} style={[styles.queueTitle, { lineHeight: 18 * fontScale }]}>
          {item.song.title}
        </Text>
        <Text numberOfLines={1} style={[styles.queueArtist, { lineHeight: 16 * fontScale }]}>
          {item.song.artist ?? 'Unknown artist'}
        </Text>
      </View>
      <View style={styles.queueControls}>
        <Pressable
          accessibilityLabel={`Move ${item.song.title} up`}
          accessibilityRole="button"
          disabled={index === 0}
          onPress={handleMoveUp}
          style={upStyle}>
          <ArrowUp color={Colors.secondary} size={16} strokeWidth={2} />
        </Pressable>
        <Pressable
          accessibilityLabel={`Move ${item.song.title} down`}
          accessibilityRole="button"
          disabled={index === itemCount - 1}
          onPress={handleMoveDown}
          style={downStyle}>
          <ArrowDown color={Colors.secondary} size={16} strokeWidth={2} />
        </Pressable>
        <Pressable
          accessibilityLabel={`Remove ${item.song.title} from queue`}
          accessibilityRole="button"
          onPress={handleRemove}
          style={styles.iconBtn}>
          <Trash2 color={Colors.accent} size={16} strokeWidth={2} />
        </Pressable>
      </View>
    </View>
  );
});

export default function DjStudioScreen() {
  const {
    deckA,
    deckB,
    masterVolume,
    crossfader,
    autoDjEnabled,
    crossfadeDurationSec,
    autoDjQueue,
    activeDeck,
    autoDjNotice,
    loadDeck,
    toggleDeck,
    seekDeck,
    setDeckVolume,
    setMasterVolume,
    setCrossfader,
    setCrossfadeDurationSec,
    toggleAutoDj,
    addToQueue,
    removeFromQueue,
    moveQueueItem,
    skipAutoDj,
    subscribeDeckProgress,
  } = useDjStudio();

  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const { fontScale, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const queueRowHeight = Math.max(68, 20 + 34 * fontScale);
  const scaledLineHeights = useMemo(
    () => ({
      micro: { lineHeight: 14 * fontScale },
      label: { lineHeight: 18 * fontScale },
      caption: { lineHeight: 16 * fontScale },
      heading: { lineHeight: 22 * fontScale },
    }),
    [fontScale],
  );
  const { gainA, gainB } = computeEqualPowerGains(crossfader);

  const handleClose = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, []);

  const handlePickerSelect = useCallback(
    (song: Song) => {
      if (pickerTarget === 'A' || pickerTarget === 'B') {
        void loadDeck(pickerTarget, song);
      } else if (pickerTarget === 'queue') {
        addToQueue(song);
      }
    },
    [addToQueue, loadDeck, pickerTarget],
  );
  const openDeckPicker = useCallback((deck: DeckId) => setPickerTarget(deck), []);
  const openQueuePicker = useCallback(() => setPickerTarget('queue'), []);
  const closePicker = useCallback(() => setPickerTarget(null), []);
  const handleSeek = useCallback((deck: DeckId, seconds: number) => {
    void seekDeck(deck, seconds);
  }, [seekDeck]);
  const moveQueue = useCallback(
    (queueId: string, direction: 'up' | 'down') => moveQueueItem(queueId, direction),
    [moveQueueItem],
  );
  const removeQueueItem = useCallback((queueId: string) => removeFromQueue(queueId), [
    removeFromQueue,
  ]);
  const selectFadeDuration = useCallback(
    (seconds: number) => setCrossfadeDurationSec(seconds),
    [setCrossfadeDurationSec],
  );
  const renderFadeDuration = useCallback(
    (seconds: number) => (
      <FadeDurationButton
        key={seconds}
        onSelect={selectFadeDuration}
        seconds={seconds}
        selected={crossfadeDurationSec === seconds}
      />
    ),
    [crossfadeDurationSec, selectFadeDuration],
  );
  const queueKeyExtractor = useCallback((item: AutoDjQueueItem) => item.queueId, []);
  const getQueueItemLayout = useCallback(
    (_: ArrayLike<AutoDjQueueItem> | null | undefined, index: number) => ({
      length: queueRowHeight + Spacing.xs,
      offset: (queueRowHeight + Spacing.xs) * index,
      index,
    }),
    [queueRowHeight],
  );
  const renderQueueItem = useCallback(
    ({ item, index }: ListRenderItemInfo<AutoDjQueueItem>) => (
      <DjQueueRow
        fontScale={fontScale}
        index={index}
        item={item}
        itemCount={autoDjQueue.length}
        onMove={moveQueue}
        onRemove={removeQueueItem}
        rowHeight={queueRowHeight}
      />
    ),
    [autoDjQueue.length, fontScale, moveQueue, queueRowHeight, removeQueueItem],
  );

  const pickerTitle =
    pickerTarget === 'A'
      ? 'Load Deck A'
      : pickerTarget === 'B'
        ? 'Load Deck B'
        : 'Add to Auto DJ Queue';
  const pickerSubtitle =
    pickerTarget === 'queue'
      ? 'Select local or online tracks for Auto DJ'
      : 'Choose a local or online track';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable
            accessibilityLabel="Back to library"
            accessibilityRole="button"
            onPress={handleClose}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
            <ChevronLeft color={Colors.text} size={24} strokeWidth={2} />
          </Pressable>

          <Text style={[styles.headerTitle, scaledLineHeights.micro]}>DJ STUDIO</Text>

          <Pressable
            accessibilityLabel={autoDjEnabled ? 'Disable Auto DJ' : 'Enable Auto DJ'}
            accessibilityRole="button"
            accessibilityState={{ selected: autoDjEnabled }}
            onPress={toggleAutoDj}
            style={({ pressed }) => [
              styles.autoDjPill,
              autoDjEnabled && styles.autoDjPillActive,
              pressed && styles.pressed,
            ]}>
            <Sparkles
              color={autoDjEnabled ? Colors.onAccent : Colors.secondary}
              size={14}
              strokeWidth={2}
            />
            <Text
              style={[
                styles.autoDjPillText,
                scaledLineHeights.caption,
                autoDjEnabled && styles.autoDjPillTextActive,
              ]}>
              Auto DJ
            </Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: Math.min(18, width * 0.05),
              paddingBottom: insets.bottom + Spacing.xxl,
            },
          ]}
          style={styles.scrollView}
          showsVerticalScrollIndicator={false}>
          <DjDeckCard
            deckId="A"
            isPrimary={autoDjEnabled && activeDeck === 'A'}
            onOpenPicker={openDeckPicker}
            onSeek={handleSeek}
            onTogglePlay={toggleDeck}
            onVolumeChange={setDeckVolume}
            song={deckA.song}
            status={deckA.status}
            subscribeProgress={subscribeDeckProgress}
            volume={deckA.volume}
          />

          <View style={styles.mixerCard}>
            <View style={styles.mixerRow}>
              <View style={styles.mixerLabelRow}>
                <Volume2 color={Colors.secondary} size={15} strokeWidth={2} />
                <Text style={[styles.mixerLabel, scaledLineHeights.micro]}>MASTER VOLUME</Text>
              </View>
              <Text style={[styles.mixerValue, scaledLineHeights.caption]}>
                {Math.round(masterVolume * 100)}%
              </Text>
            </View>
            <DjSlider
              accessibilityLabel="Master volume"
              max={1}
              min={0}
              onChange={setMasterVolume}
              value={masterVolume}
            />

            <View style={styles.crossfaderHeader}>
              <Text style={[styles.deckTag, scaledLineHeights.caption]}>
                A {Math.round(gainA * 100)}%
              </Text>
              <Text style={[styles.mixerLabel, scaledLineHeights.micro]}>CROSSFADER</Text>
              <Text style={[styles.deckTag, scaledLineHeights.caption]}>
                {Math.round(gainB * 100)}% B
              </Text>
            </View>
            <DjSlider
              accessibilityLabel="Crossfader between Deck A and Deck B"
              centered
              max={1}
              min={0}
              onChange={setCrossfader}
              value={crossfader}
            />
          </View>

          <DjDeckCard
            deckId="B"
            isPrimary={autoDjEnabled && activeDeck === 'B'}
            onOpenPicker={openDeckPicker}
            onSeek={handleSeek}
            onTogglePlay={toggleDeck}
            onVolumeChange={setDeckVolume}
            song={deckB.song}
            status={deckB.status}
            subscribeProgress={subscribeDeckProgress}
            volume={deckB.volume}
          />

          <View style={styles.autoDjCard}>
            <View style={styles.autoDjHeader}>
              <View>
                <Text style={[styles.autoDjTitle, scaledLineHeights.heading]}>Auto DJ Queue</Text>
                <Text style={[styles.autoDjSubtitle, scaledLineHeights.caption]}>
                  {autoDjQueue.length} {autoDjQueue.length === 1 ? 'track' : 'tracks'} queued
                </Text>
              </View>
              <View style={styles.autoDjActions}>
                <Pressable
                  accessibilityLabel="Skip to next Auto DJ track"
                  accessibilityRole="button"
                  disabled={!autoDjEnabled}
                  onPress={skipAutoDj}
                  style={({ pressed }) => [
                    styles.smallButton,
                    !autoDjEnabled && styles.disabled,
                    pressed && styles.pressed,
                  ]}>
                  <SkipForward color={Colors.text} size={14} strokeWidth={2} />
                  <Text style={[styles.smallButtonText, scaledLineHeights.caption]}>Skip</Text>
                </Pressable>
                <Pressable
                  accessibilityLabel="Add track to Auto DJ queue"
                  accessibilityRole="button"
                  onPress={openQueuePicker}
                  style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}>
                  <Plus color={Colors.onAccent} size={15} strokeWidth={2.2} />
                  <Text style={[styles.addButtonText, scaledLineHeights.caption]}>Add</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.fadeDurationRow}>
              <Text style={[styles.fadeLabel, scaledLineHeights.caption]}>
                Crossfade duration
              </Text>
              <View style={styles.fadePills}>{CROSSFADE_OPTIONS.map(renderFadeDuration)}</View>
            </View>

            {autoDjNotice ? (
              <Text style={[styles.noticeText, scaledLineHeights.caption]}>{autoDjNotice}</Text>
            ) : null}

            {autoDjQueue.length === 0 ? (
              <Text style={[styles.emptyQueueText, scaledLineHeights.caption]}>
                Add local or online songs, then enable Auto DJ for timed crossfades.
              </Text>
            ) : (
              <FlatList
                data={autoDjQueue}
                getItemLayout={getQueueItemLayout}
                initialNumToRender={8}
                ItemSeparatorComponent={QueueSeparator}
                keyExtractor={queueKeyExtractor}
                maxToRenderPerBatch={8}
                renderItem={renderQueueItem}
                scrollEnabled={false}
                showsVerticalScrollIndicator={false}
                updateCellsBatchingPeriod={50}
                windowSize={5}
              />
            )}
          </View>
        </ScrollView>
      </View>

      <DjSongPickerSheet
        onClose={closePicker}
        onSelect={handlePickerSelect}
        subtitle={pickerSubtitle}
        title={pickerTitle}
        visible={pickerTarget !== null}
      />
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
  },
  header: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  headerButton: {
    width: Layout.touchTarget,
    height: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...Typography.micro,
    color: Colors.text,
  },
  autoDjPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    minHeight: Layout.touchTarget,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  autoDjPillActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accent,
  },
  autoDjPillText: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.secondary,
  },
  autoDjPillTextActive: {
    color: Colors.onAccent,
  },
  scrollContent: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    paddingTop: Spacing.xs,
    gap: Spacing.md,
  },
  scrollView: {
    width: '100%',
    flex: 1,
  },
  mixerCard: {
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    gap: Spacing.xs,
  },
  mixerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mixerLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mixerLabel: {
    ...Typography.micro,
    color: Colors.muted,
  },
  mixerValue: {
    ...Typography.caption,
    color: Colors.secondary,
    fontVariant: ['tabular-nums'],
  },
  crossfaderHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  deckTag: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.text,
    fontVariant: ['tabular-nums'],
  },
  autoDjCard: {
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  autoDjHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  autoDjTitle: {
    ...Typography.heading,
    color: Colors.text,
  },
  autoDjSubtitle: {
    ...Typography.caption,
    color: Colors.muted,
  },
  autoDjActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  smallButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    minHeight: Layout.touchTarget,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
  },
  smallButtonText: {
    ...Typography.caption,
    fontWeight: '600',
    color: Colors.text,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.md,
    minHeight: Layout.touchTarget,
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
  },
  addButtonText: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.onAccent,
  },
  fadeDurationRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingTop: Spacing.xs,
  },
  fadeLabel: {
    ...Typography.caption,
    color: Colors.secondary,
  },
  fadePills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  fadePill: {
    paddingHorizontal: Spacing.sm + 2,
    minHeight: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
  },
  fadePillActive: {
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.accentSoft,
  },
  fadePillText: {
    ...Typography.caption,
    color: Colors.secondary,
    fontVariant: ['tabular-nums'],
  },
  fadePillTextActive: {
    color: Colors.accent,
    fontWeight: '700',
  },
  noticeText: {
    ...Typography.caption,
    color: Colors.accent,
  },
  emptyQueueText: {
    ...Typography.caption,
    color: Colors.muted,
    paddingVertical: Spacing.sm,
  },
  queueList: {
    gap: Spacing.xs,
  },
  queueSeparator: {
    height: Spacing.xs,
  },
  queueItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surfaceRaised,
    gap: Spacing.sm,
  },
  queueMeta: {
    flex: 1,
    minWidth: 0,
  },
  queueTitle: {
    ...Typography.label,
    color: Colors.text,
  },
  queueArtist: {
    ...Typography.caption,
    color: Colors.secondary,
  },
  queueControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  iconBtn: {
    width: Layout.touchTarget,
    height: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.35,
  },
  pressed: {
    opacity: 0.72,
  },
});
