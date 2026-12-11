import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Disc3, Search, SlidersHorizontal, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyLibraryState } from '@/components/common/empty-library-state';
import { SectionHeading } from '@/components/common/section-heading';
import { SongRow } from '@/components/music/song-row';
import { SortIcons, SortSheet } from '@/components/music/sort-sheet';
import { Colors } from '@/constants/colors';
import { AppConfig, Layout, Radius, Spacing, Typography } from '@/constants/config';
import { useMusicLibrary } from '@/hooks/useMusicLibrary';
import { useOnlineMusic } from '@/hooks/useOnlineMusic';
import { usePlaybackActions, usePlaybackLibrary } from '@/hooks/usePlayback';
import { getCachedAlbumArtwork } from '@/services/album-artwork';
import { preloadRestoredPlayback, restoreLastPlayed } from '@/services/audio-player';
import { readLastPlayed, setHomeFilter } from '@/services/last-played';
import { shuffleIndices } from '@/utils/shuffle-songs';
import { SongSortOptions, sortSongs, type SongSortMode } from '@/utils/sort-songs';
import type { Song } from '@/types/music';

const SONG_ROW_STRIDE = Layout.songRowHeight + Layout.songRowGap;
const ARTWORK_PREFETCH_COUNT = 20;

function getSongItemLayout(_: ArrayLike<Song> | null | undefined, index: number) {
  return {
    length: SONG_ROW_STRIDE,
    offset: SONG_ROW_STRIDE * index,
    index,
  };
}

export default function HomeScreen() {
  const [libraryMode, setLibraryMode] = useState<'offline' | 'online'>('offline');
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<SongSortMode>('newest');
  const [shuffleOrder, setShuffleOrder] = useState<number[]>([]);
  const [sortMenuVisible, setSortMenuVisible] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const isOnline = libraryMode === 'online';
  const { songs, status, error, canAskAgain, refresh, requestPermission } = useMusicLibrary();
  const {
    tracks: onlineTracks,
    status: onlineStatus,
    error: onlineError,
    hasMore: onlineHasMore,
    feedMode,
    setFeedMode,
    verifiedOnly,
    setVerifiedOnly,
    refresh: refreshOnline,
    loadMore: loadMoreOnline,
  } = useOnlineMusic(isOnline, query);
  const { currentSong, isPlaying } = usePlaybackLibrary();
  const { playQueue, warmUp } = usePlaybackActions();
  const currentSongId = currentSong?.id;
  const prefetchedArtworkUris = useRef(new Set<string>());

  const activeShuffleOrder = useMemo(() => {
    if (sortMode !== 'shuffle' || shuffleOrder.length === songs.length) {
      return shuffleOrder;
    }

    return shuffleIndices(songs.length, songs.findIndex((song) => song.id === currentSongId));
  }, [currentSongId, shuffleOrder, songs, sortMode]);

  const sortedSongs = useMemo(
    () => sortSongs(songs, sortMode, activeShuffleOrder),
    [activeShuffleOrder, songs, sortMode],
  );
  const searchIndex = useMemo(() => {
    const index = new Map<string, string>();
    for (const song of songs) {
      index.set(
        song.id,
        `${song.title}\n${song.artist ?? 'Unknown artist'}\n${song.album ?? ''}`.toLocaleLowerCase(),
      );
    }
    return index;
  }, [songs]);
  const filteredSongs = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    if (!search) {
      return sortedSongs;
    }

    return sortedSongs.filter((song) => searchIndex.get(song.id)?.includes(search));
  }, [query, searchIndex, sortedSongs]);
  const displayedSongs = isOnline ? onlineTracks : filteredSongs;

  const hasMissingDateAdded = useMemo(
    () => songs.some((song) => song.dateAdded === null),
    [songs],
  );

  // Restore the last session once the library is known. This only fills a
  // paused snapshot; audio and the notification stay untouched until the first
  // play. Without a saved session the player is warmed up as before.
  useEffect(() => {
    if (status !== 'ready' || songs.length === 0) {
      return;
    }

    let active = true;
    const handle = setTimeout(() => {
      void (async () => {
        const saved = await readLastPlayed();
        if (!active) {
          return;
        }
        if (saved) {
          setSortMode(saved.filter);
          setHomeFilter(saved.filter);
        }
        const didRestore = await restoreLastPlayed(songs, saved);
        if (active && didRestore) {
          void preloadRestoredPlayback().catch((preloadError: unknown) => {
            console.warn('Could not preload the restored track.', preloadError);
          });
        } else if (active) {
          warmUp(songs);
        }
      })();
    }, 0);

    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [songs, status, warmUp]);

  // Warm the image cache for the songs the current filter shows first.
  useEffect(() => {
    const uris: string[] = [];
    for (const song of displayedSongs.slice(0, ARTWORK_PREFETCH_COUNT)) {
      const artworkUri = song.artworkUri ?? getCachedAlbumArtwork(song.albumId);
      if (artworkUri && !prefetchedArtworkUris.current.has(artworkUri)) {
        prefetchedArtworkUris.current.add(artworkUri);
        uris.push(artworkUri);
      }
    }
    if (uris.length > 0) {
      void Image.prefetch(uris, 'memory-disk');
    }
  }, [displayedSongs]);

  const currentSortLabel =
    SongSortOptions.find((option) => option.value === sortMode)?.label ?? 'Name: A to Z';
  const ActiveSortIcon = SortIcons[sortMode];

  const playSong = useCallback(
    (song: Song) => {
      if (isOnline) {
        const index = onlineTracks.findIndex((onlineSong) => onlineSong.id === song.id);
        if (index >= 0) {
          void playQueue(onlineTracks, index);
          router.navigate('/player');
        }
        return;
      }

      const index =
        sortMode === 'shuffle'
          ? songs.findIndex((librarySong) => librarySong.id === song.id)
          : sortedSongs.findIndex((librarySong) => librarySong.id === song.id);
      if (index >= 0) {
        void playQueue(
          sortMode === 'shuffle' ? songs : sortedSongs,
          index,
          sortMode === 'shuffle' ? { shuffled: true, shuffleOrder: activeShuffleOrder } : undefined,
        );
        router.navigate('/player');
      }
    },
    [activeShuffleOrder, isOnline, onlineTracks, playQueue, songs, sortMode, sortedSongs],
  );

  const chooseSortMode = useCallback(
    (mode: SongSortMode) => {
      if (mode === 'shuffle') {
        const currentIndex = songs.findIndex((song) => song.id === currentSongId);
        setShuffleOrder(shuffleIndices(songs.length, currentIndex));
      }
      setSortMode(mode);
      setHomeFilter(mode);
      setSortMenuVisible(false);
    },
    [currentSongId, songs],
  );

  const cycleSortMode = useCallback(() => {
    const currentIndex = SongSortOptions.findIndex((option) => option.value === sortMode);
    const nextOption = SongSortOptions[(currentIndex + 1) % SongSortOptions.length];
    chooseSortMode(nextOption.value);
  }, [chooseSortMode, sortMode]);

  const openSettings = async () => {
    try {
      await Linking.openSettings();
    } catch (settingsError) {
      console.error('Could not open Android app settings.', settingsError);
    }
  };

  const renderSong = useCallback(
    ({ item }: ListRenderItemInfo<Song>) => (
      <View style={styles.songItem}>
        <SongRow
          isCurrent={currentSongId === item.id}
          isPlaying={isPlaying}
          onPress={playSong}
          song={item}
        />
      </View>
    ),
    [currentSongId, isPlaying, playSong],
  );

  const renderEmptyState = useCallback(() => {
    if (isOnline) {
      if (onlineStatus === 'loading' || onlineStatus === 'idle') {
        return (
          <View style={styles.statusBox}>
            <ActivityIndicator color={Colors.accent} />
            <Text style={styles.statusText}>Loading online music…</Text>
          </View>
        );
      }

      if (onlineStatus === 'error') {
        return (
          <View style={styles.statusBox}>
            <EmptyLibraryState
              title="Could not load online music"
              message={onlineError ?? 'Please try again.'}
            />
            <Pressable
              accessibilityRole="button"
              onPress={refreshOnline}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
              <Text style={styles.primaryButtonText}>Try again</Text>
            </Pressable>
          </View>
        );
      }

      return (
        <View style={styles.statusBox}>
          <EmptyLibraryState
            title={query.trim() ? 'No matching tracks' : 'No tracks matched filters'}
            message={
              verifiedOnly
                ? 'Showing full-length tracks from verified artists. Turn off "Verified artists" to see all results.'
                : query.trim()
                  ? 'Try another song title or artist.'
                  : 'Pull down to refresh.'
            }
          />
          {verifiedOnly ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setVerifiedOnly(false)}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
              <Text style={styles.primaryButtonText}>Show all</Text>
            </Pressable>
          ) : null}
        </View>
      );
    }

    if (status === 'loading') {
      return (
        <View style={styles.statusBox}>
          <ActivityIndicator color={Colors.accent} />
          <Text style={styles.statusText}>Scanning audio stored on this device…</Text>
        </View>
      );
    }

    if (status === 'denied') {
      return (
        <View style={styles.statusBox}>
          <EmptyLibraryState
            title="Audio access is needed"
            message="Allow Melody to read audio files on this device to build your library."
          />
          <Pressable
            accessibilityRole="button"
            onPress={canAskAgain ? requestPermission : openSettings}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
            <Text style={styles.primaryButtonText}>
              {canAskAgain ? 'Allow audio access' : 'Open app settings'}
            </Text>
          </Pressable>
        </View>
      );
    }

    if (status === 'error') {
      return (
        <View style={styles.statusBox}>
          <EmptyLibraryState
            title="Could not scan your library"
            message={error ?? 'Please try again.'}
          />
          <Pressable
            accessibilityRole="button"
            onPress={refresh}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
            <Text style={styles.primaryButtonText}>Try again</Text>
          </Pressable>
        </View>
      );
    }

    if (status === 'unsupported') {
      return (
        <EmptyLibraryState
          title="Android app required"
          message="Local music discovery is available in the Android app."
        />
      );
    }

    return (
      <EmptyLibraryState
        title={query ? 'No matching songs' : 'Your library is empty'}
        message={
          query
            ? 'Try another title, artist or album.'
            : 'Music stored on your device will appear here.'
        }
      />
    );
  }, [
    canAskAgain,
    error,
    isOnline,
    onlineError,
    onlineStatus,
    query,
    refresh,
    refreshOnline,
    requestPermission,
    setVerifiedOnly,
    status,
    verifiedOnly,
  ]);

  const renderListEmpty = useCallback(
    () => <View style={styles.emptyState}>{renderEmptyState()}</View>,
    [renderEmptyState],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <View style={styles.topBar}>
            <View style={styles.brand}>
              <Image
                contentFit="contain"
                source={require('@/assets/images/melody-mark.png')}
                style={styles.brandLogo}
              />
              <Text style={styles.brandText}>{AppConfig.appName}</Text>
            </View>
            <View style={styles.topActions}>
              <Pressable
                accessibilityLabel="Open DJ Studio"
                accessibilityRole="button"
                onPress={() => router.navigate('/dj')}
                style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
                <Disc3 color={Colors.accent} size={19} strokeWidth={2} />
              </Pressable>
              {!isOnline ? (
                <>
                  <Pressable
                    accessibilityLabel={`Cycle sort order, currently ${currentSortLabel}`}
                    accessibilityRole="button"
                    onPress={cycleSortMode}
                    style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
                    <ActiveSortIcon
                      color={sortMode === 'shuffle' ? Colors.accent : Colors.secondary}
                      size={19}
                      strokeWidth={2}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityLabel={`Sort songs, currently ${currentSortLabel}`}
                    accessibilityRole="button"
                    onPress={() => setSortMenuVisible(true)}
                    style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
                    <SlidersHorizontal color={Colors.secondary} size={19} strokeWidth={2} />
                    {sortMode !== 'newest' ? <View style={styles.activeDot} /> : null}
                  </Pressable>
                </>
              ) : null}
            </View>
          </View>

          <View accessibilityRole="tablist" style={styles.modeSwitch}>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: !isOnline }}
              onPress={() => setLibraryMode('offline')}
              style={({ pressed }) => [
                styles.modeOption,
                !isOnline && styles.modeOptionActive,
                pressed && styles.pressed,
              ]}>
              <Text style={[styles.modeOptionText, !isOnline && styles.modeOptionTextActive]}>
                Offline
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: isOnline }}
              onPress={() => setLibraryMode('online')}
              style={({ pressed }) => [
                styles.modeOption,
                isOnline && styles.modeOptionActive,
                pressed && styles.pressed,
              ]}>
              <Text style={[styles.modeOptionText, isOnline && styles.modeOptionTextActive]}>
                Online
              </Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => searchInputRef.current?.focus()}
            style={[styles.searchBox, searchFocused && styles.searchBoxFocused]}>
            <Search
              color={searchFocused ? Colors.accent : Colors.muted}
              size={18}
              strokeWidth={2}
            />
            <TextInput
              ref={searchInputRef}
              accessibilityLabel={
                isOnline ? 'Search online songs and artists' : 'Search songs, artists and albums'
              }
              autoCapitalize="none"
              onBlur={() => setSearchFocused(false)}
              onChangeText={setQuery}
              onFocus={() => setSearchFocused(true)}
              placeholder={
                isOnline ? 'Search online songs, artists' : 'Search songs, artists, albums'
              }
              placeholderTextColor={Colors.muted}
              returnKeyType="search"
              selectionColor={Colors.accent}
              style={styles.searchInput}
              value={query}
            />
            {query.length > 0 ? (
              <Pressable
                accessibilityLabel="Clear search"
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setQuery('')}
                style={styles.clearButton}>
                <X color={Colors.secondary} size={17} strokeWidth={2} />
              </Pressable>
            ) : null}
          </Pressable>

          {isOnline ? (
            <View style={styles.onlineFilterRow}>
              <View style={styles.onlineChipsGroup}>
                {!query.trim() ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: feedMode === 'trending' }}
                      onPress={() => setFeedMode('trending')}
                      style={({ pressed }) => [
                        styles.filterChip,
                        feedMode === 'trending' && styles.filterChipActive,
                        pressed && styles.pressed,
                      ]}>
                      <Text
                        style={[
                          styles.filterChipText,
                          feedMode === 'trending' && styles.filterChipTextActive,
                        ]}>
                        Trending
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: feedMode === 'new' }}
                      onPress={() => setFeedMode('new')}
                      style={({ pressed }) => [
                        styles.filterChip,
                        feedMode === 'new' && styles.filterChipActive,
                        pressed && styles.pressed,
                      ]}>
                      <Text
                        style={[
                          styles.filterChipText,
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
                onPress={() => setVerifiedOnly((prev) => !prev)}
                style={({ pressed }) => [
                  styles.filterChip,
                  verifiedOnly && styles.filterChipActive,
                  pressed && styles.pressed,
                ]}>
                <Text
                  style={[
                    styles.filterChipText,
                    verifiedOnly && styles.filterChipTextActive,
                  ]}>
                  Verified artists
                </Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.sectionRow}>
            <SectionHeading
              title={
                isOnline
                  ? query.trim()
                    ? 'Results'
                    : feedMode === 'new'
                      ? 'New'
                      : 'Trending'
                  : 'Songs'
              }
            />
            <Text style={styles.songCount}>
              {isOnline
                ? `${onlineTracks.length.toLocaleString()} ${
                    onlineTracks.length === 1 ? 'track' : 'tracks'
                  }${onlineHasMore ? '+' : ''}`
                : `${filteredSongs.length.toLocaleString()}${
                    query ? ` of ${songs.length.toLocaleString()}` : ''
                  } ${songs.length === 1 ? 'song' : 'songs'}`}
            </Text>
          </View>
        </View>

        <FlatList
          contentContainerStyle={styles.listContent}
          data={displayedSongs}
          getItemLayout={getSongItemLayout}
          initialNumToRender={12}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(song) => song.id}
          ListEmptyComponent={renderListEmpty}
          ListFooterComponent={
            isOnline && onlineStatus === 'loadingMore' ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator color={Colors.accent} />
              </View>
            ) : undefined
          }
          maxToRenderPerBatch={12}
          onEndReached={isOnline ? loadMoreOnline : undefined}
          onEndReachedThreshold={0.4}
          refreshControl={
            <RefreshControl
              colors={[Colors.accent]}
              onRefresh={isOnline ? refreshOnline : refresh}
              progressBackgroundColor={Colors.surface}
              refreshing={isOnline ? onlineStatus === 'loading' : status === 'loading'}
              tintColor={Colors.accent}
            />
          }
          removeClippedSubviews={false}
          renderItem={renderSong}
          showsVerticalScrollIndicator={false}
          style={styles.list}
          updateCellsBatchingPeriod={50}
          windowSize={7}
        />
      </View>

      <SortSheet
        hasMissingDateAdded={hasMissingDateAdded}
        onClose={() => setSortMenuVisible(false)}
        onSelect={chooseSortMode}
        sortMode={sortMode}
        visible={sortMenuVisible}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  screen: {
    flex: 1,
    alignItems: 'center',
  },
  header: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    paddingHorizontal: 18,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  topBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  brandLogo: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
  },
  brandText: {
    ...Typography.brand,
    color: Colors.text,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  actionButton: {
    width: Layout.touchTarget,
    height: Layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
  },
  disabledButton: {
    opacity: 0.4,
  },
  activeDot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 6,
    height: 6,
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
  },
  modeSwitch: {
    flexDirection: 'row',
    padding: 3,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
    gap: 4,
  },
  modeOption: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
  },
  modeOptionActive: {
    backgroundColor: Colors.accent,
  },
  modeOptionText: {
    ...Typography.label,
    color: Colors.secondary,
  },
  modeOptionTextActive: {
    color: Colors.onAccent,
  },
  onlineFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
    gap: Spacing.sm,
  },
  onlineChipsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  filterChip: {
    minHeight: 32,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    backgroundColor: Colors.surface,
  },
  filterChipActive: {
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.accentSoft,
  },
  filterChipText: {
    ...Typography.caption,
    fontWeight: '600',
    color: Colors.secondary,
  },
  filterChipTextActive: {
    color: Colors.accent,
  },
  searchBox: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: Colors.surface,
  },
  searchBoxFocused: {
    borderColor: Colors.accentBorder,
  },
  searchInput: {
    ...Typography.body,
    flex: 1,
    paddingVertical: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
    color: Colors.text,
  },
  clearButton: {
    width: 28,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionRow: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
  },
  songCount: {
    ...Typography.caption,
    color: Colors.muted,
    fontVariant: ['tabular-nums'],
  },
  list: {
    flex: 1,
    width: '100%',
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingBottom: Spacing.xxl,
  },
  songItem: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    alignSelf: 'center',
    marginBottom: Layout.songRowGap,
  },
  emptyState: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    alignSelf: 'center',
    paddingTop: Spacing.xxl,
    alignItems: 'center',
  },
  footerLoader: {
    paddingVertical: Spacing.lg,
    alignItems: 'center',
  },
  statusBox: {
    alignItems: 'center',
  },
  statusText: {
    ...Typography.body,
    marginTop: Spacing.md,
    color: Colors.secondary,
  },
  primaryButton: {
    minHeight: Layout.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
    borderRadius: Radius.full,
    backgroundColor: Colors.accent,
  },
  primaryButtonText: {
    ...Typography.body,
    fontWeight: '600',
    color: Colors.text,
  },
  pressed: {
    opacity: 0.72,
  },
});
