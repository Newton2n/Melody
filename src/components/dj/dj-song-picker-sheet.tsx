import { Search, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type ListRenderItemInfo,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/common/bottom-sheet';
import { EmptyLibraryState } from '@/components/common/empty-library-state';
import { SongRow } from '@/components/music/song-row';
import { Colors } from '@/constants/colors';
import { Layout, Radius, Spacing, Typography } from '@/constants/config';
import { useMusicLibrary } from '@/hooks/useMusicLibrary';
import { useOnlineMusic } from '@/hooks/useOnlineMusic';
import type { Song } from '@/types/music';

interface DjSongPickerSheetProps {
  visible: boolean;
  title: string;
  subtitle: string;
  onClose: () => void;
  onSelect: (song: Song) => void;
}

export function DjSongPickerSheet({
  visible,
  title,
  subtitle,
  onClose,
  onSelect,
}: DjSongPickerSheetProps) {
  const [mode, setMode] = useState<'offline' | 'online'>('offline');
  const [query, setQuery] = useState('');
  const { fontScale, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const modeTextLineHeight = useMemo(() => ({ lineHeight: 18 * fontScale }), [fontScale]);
  const captionLineHeight = useMemo(() => ({ lineHeight: 16 * fontScale }), [fontScale]);
  const searchInputStyle = useMemo(
    () => [styles.searchInput, { lineHeight: 21 * fontScale }],
    [fontScale],
  );
  const isOnline = mode === 'online';

  const { songs: localSongs, status: localStatus } = useMusicLibrary();
  const {
    tracks: onlineTracks,
    status: onlineStatus,
    error: onlineError,
    feedMode,
    setFeedMode,
    verifiedOnly,
    setVerifiedOnly,
    loadMore,
    refresh: refreshOnline,
  } = useOnlineMusic(visible && isOnline, query);

  const filteredLocalSongs = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) {
      return localSongs;
    }
    return localSongs.filter((song) =>
      `${song.title}\n${song.artist ?? ''}\n${song.album ?? ''}`.toLocaleLowerCase().includes(q),
    );
  }, [localSongs, query]);

  const data = isOnline ? onlineTracks : filteredLocalSongs;
  const rowHeight = Math.max(Layout.songRowHeight, 19 + (21 + 15) * fontScale);
  const rowWrapStyle = useMemo(() => [styles.rowWrap, { height: rowHeight }], [rowHeight]);
  const songKeyExtractor = useCallback((song: Song) => song.id, []);

  const handleSelect = useCallback(
    (song: Song) => {
      onSelect(song);
      onClose();
    },
    [onClose, onSelect],
  );

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<Song>) => (
      <View style={rowWrapStyle}>
        <SongRow fontScale={fontScale} onPress={handleSelect} song={item} />
      </View>
    ),
    [fontScale, handleSelect, rowWrapStyle],
  );

  const renderEmpty = useCallback(() => {
    if (isOnline) {
      if (onlineStatus === 'loading' || onlineStatus === 'idle') {
        return (
          <View style={styles.centerBox}>
            <ActivityIndicator color={Colors.accent} />
          </View>
        );
      }
      if (onlineStatus === 'error') {
        return (
          <View style={styles.centerBox}>
            <EmptyLibraryState
              title="Could not load online tracks"
              message={onlineError ?? 'Please try again.'}
            />
            <Pressable onPress={refreshOnline} style={styles.retryButton}>
              <Text style={[styles.retryText, modeTextLineHeight]}>Try again</Text>
            </Pressable>
          </View>
        );
      }
      return (
        <View style={styles.emptyState}>
          <EmptyLibraryState
            title="No online tracks"
            message={
              verifiedOnly
                ? 'No tracks matched the current filters. Turn off Verified artists to show all eligible tracks.'
                : query.trim()
                  ? 'Try another search query.'
                  : 'No recent or trending tracks are available.'
            }
          />
          {verifiedOnly ? (
            <Pressable onPress={() => setVerifiedOnly(false)} style={styles.retryButton}>
              <Text style={[styles.retryText, modeTextLineHeight]}>Show all</Text>
            </Pressable>
          ) : null}
        </View>
      );
    }

    if (localStatus === 'loading') {
      return (
        <View style={styles.centerBox}>
          <ActivityIndicator color={Colors.accent} />
        </View>
      );
    }

    return (
      <EmptyLibraryState
        title="No local songs"
        message={query.trim() ? 'Try another search query.' : 'No device audio found.'}
      />
    );
  }, [
    isOnline,
    localStatus,
    modeTextLineHeight,
    onlineError,
    onlineStatus,
    query,
    refreshOnline,
    setVerifiedOnly,
    verifiedOnly,
  ]);
  const getItemLayout = useCallback(
    (_: ArrayLike<Song> | null | undefined, index: number) => ({
      length: rowHeight + Spacing.xs,
      offset: (rowHeight + Spacing.xs) * index,
      index,
    }),
    [rowHeight],
  );
  const maxSheetHeight = Math.min(height * 0.9, height - insets.top - Spacing.md);
  const listHeight = Math.min(height * 0.48, 420);

  return (
    <BottomSheet
      closeLabel="Close song picker"
      maxHeight={maxSheetHeight}
      onClose={onClose}
      subtitle={subtitle}
      title={title}
      visible={visible}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={insets.top}
        style={styles.keyboardAvoiding}>
        <View style={styles.modeSwitch}>
          <Pressable
            onPress={() => setMode('offline')}
            style={[styles.modeTab, !isOnline && styles.modeTabActive]}>
            <Text
              style={[styles.modeText, modeTextLineHeight, !isOnline && styles.modeTextActive]}>
              Offline
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('online')}
            style={[styles.modeTab, isOnline && styles.modeTabActive]}>
            <Text
              style={[styles.modeText, modeTextLineHeight, isOnline && styles.modeTextActive]}>
              Online
            </Text>
          </Pressable>
        </View>

        {isOnline ? (
          <View style={styles.onlineFilterRow}>
            <View style={styles.onlineChips}>
              {!query.trim() ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: feedMode === 'trending' }}
                    onPress={() => setFeedMode('trending')}
                    style={[
                      styles.filterChip,
                      feedMode === 'trending' && styles.filterChipActive,
                    ]}>
                    <Text
                      style={[
                        styles.filterChipText,
                        captionLineHeight,
                        feedMode === 'trending' && styles.filterChipTextActive,
                      ]}>
                      Trending
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: feedMode === 'new' }}
                    onPress={() => setFeedMode('new')}
                    style={[styles.filterChip, feedMode === 'new' && styles.filterChipActive]}>
                    <Text
                      style={[
                        styles.filterChipText,
                        captionLineHeight,
                        feedMode === 'new' && styles.filterChipTextActive,
                      ]}>
                      New
                    </Text>
                  </Pressable>
                </>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: verifiedOnly }}
              onPress={() => setVerifiedOnly((current) => !current)}
              style={[styles.filterChip, verifiedOnly && styles.filterChipActive]}>
              <Text
                style={[
                  styles.filterChipText,
                  captionLineHeight,
                  verifiedOnly && styles.filterChipTextActive,
                ]}>
                Verified artists
              </Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.searchBox}>
          <Search color={Colors.muted} size={16} strokeWidth={2} />
          <TextInput
            autoCapitalize="none"
            onChangeText={setQuery}
            placeholder={isOnline ? 'Search online songs, artists' : 'Search local songs'}
            placeholderTextColor={Colors.muted}
            returnKeyType="search"
            selectionColor={Colors.accent}
            style={searchInputStyle}
            value={query}
          />
          {query.length > 0 ? (
            <Pressable hitSlop={8} onPress={() => setQuery('')} style={styles.clearButton}>
              <X color={Colors.secondary} size={16} strokeWidth={2} />
            </Pressable>
          ) : null}
        </View>

        <FlatList
          data={data}
          getItemLayout={getItemLayout}
          initialNumToRender={8}
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
          keyExtractor={songKeyExtractor}
          ListEmptyComponent={renderEmpty}
          ListFooterComponent={
            isOnline && onlineStatus === 'loadingMore' ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator color={Colors.accent} />
              </View>
            ) : undefined
          }
          maxToRenderPerBatch={8}
          onEndReached={isOnline ? loadMore : undefined}
          onEndReachedThreshold={0.4}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          style={[styles.list, { height: listHeight }]}
          updateCellsBatchingPeriod={50}
          windowSize={5}
        />
      </KeyboardAvoidingView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  keyboardAvoiding: {
    flex: 1,
  },
  modeSwitch: {
    flexDirection: 'row',
    padding: 3,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
  },
  modeTabActive: {
    backgroundColor: Colors.accent,
  },
  modeText: {
    ...Typography.label,
    color: Colors.secondary,
  },
  modeTextActive: {
    color: Colors.onAccent,
  },
  onlineFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  onlineChips: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  filterChip: {
    minHeight: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceRaised,
  },
  filterChipActive: {
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.accentSoft,
  },
  filterChipText: {
    ...Typography.caption,
    color: Colors.secondary,
  },
  filterChipTextActive: {
    color: Colors.accent,
    fontWeight: '700',
  },
  searchBox: {
    minHeight: Layout.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceRaised,
  },
  searchInput: {
    ...Typography.body,
    flex: 1,
    paddingVertical: 0,
    color: Colors.text,
  },
  clearButton: {
    width: Layout.touchTarget,
    height: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    flexGrow: 0,
  },
  rowWrap: {
    marginBottom: Spacing.xs,
  },
  centerBox: {
    paddingVertical: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  emptyState: {
    alignItems: 'center',
    gap: Spacing.md,
  },
  retryButton: {
    minHeight: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
  },
  retryText: {
    ...Typography.label,
    color: Colors.onAccent,
  },
  footerLoader: {
    paddingVertical: Spacing.md,
    alignItems: 'center',
  },
});
