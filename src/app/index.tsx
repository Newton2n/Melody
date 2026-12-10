import { router } from 'expo-router';
import { Check, Music2, RefreshCw, Search, Shuffle, SlidersHorizontal, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyLibraryState } from '@/components/common/empty-library-state';
import { SongRow } from '@/components/music/song-row';
import { Colors } from '@/constants/colors';
import { AppConfig, Spacing } from '@/constants/config';
import { useMusicLibrary } from '@/hooks/useMusicLibrary';
import { usePlaybackActions, usePlaybackLibrary } from '@/hooks/usePlayback';
import { shuffleSongs } from '@/utils/shuffle-songs';
import { SongSortOptions, sortSongs, type SongSortMode } from '@/utils/sort-songs';
import type { Song } from '@/types/music';

export default function HomeScreen() {
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<SongSortMode>('nameAsc');
  const [shuffleOrder, setShuffleOrder] = useState<string[]>([]);
  const [sortMenuVisible, setSortMenuVisible] = useState(false);
  const insets = useSafeAreaInsets();
  const { songs, status, error, canAskAgain, refresh, requestPermission } = useMusicLibrary();
  const { currentSong, isPlaying } = usePlaybackLibrary();
  const { playQueue } = usePlaybackActions();
  const currentSongId = currentSong?.id;

  const sortedSongs = useMemo(
    () => sortSongs(songs, sortMode, shuffleOrder),
    [shuffleOrder, songs, sortMode],
  );
  const filteredSongs = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    if (!search) {
      return sortedSongs;
    }

    return sortedSongs.filter((song) =>
      [song.title, song.artist, song.album].some((value) =>
        value?.toLocaleLowerCase().includes(search),
      ),
    );
  }, [query, sortedSongs]);

  const playSong = useCallback(
    (song: Song) => {
      const index = sortedSongs.findIndex((librarySong) => librarySong.id === song.id);
      if (index >= 0) {
        void playQueue(sortedSongs, index);
        router.push('/player');
      }
    },
    [playQueue, sortedSongs],
  );

  const shuffleAll = useCallback(() => {
    if (songs.length === 0) {
      return;
    }
    const shuffled = shuffleSongs(songs, currentSongId ?? null);
    setShuffleOrder(shuffled.map((song) => song.id));
    setSortMode('shuffle');
    void playQueue(shuffled, 0);
    router.push('/player');
  }, [currentSongId, playQueue, songs]);

  const chooseSortMode = useCallback(
    (mode: SongSortMode) => {
      if (mode === 'shuffle') {
        const shuffled = shuffleSongs(songs, currentSongId ?? null);
        setShuffleOrder(shuffled.map((song) => song.id));
      }
      setSortMode(mode);
      setSortMenuVisible(false);
    },
    [currentSongId, songs],
  );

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
          onPress={() => playSong(item)}
          song={item}
        />
      </View>
    ),
    [currentSongId, isPlaying, playSong],
  );

  const renderEmptyState = useCallback(() => {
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
            style={styles.actionButton}>
            <Text style={styles.actionButtonText}>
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
          <Pressable accessibilityRole="button" onPress={refresh} style={styles.actionButton}>
            <Text style={styles.actionButtonText}>Try again</Text>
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
  }, [canAskAgain, error, query, refresh, requestPermission, status]);

  const renderListEmpty = useCallback(
    () => <View style={styles.emptyState}>{renderEmptyState()}</View>,
    [renderEmptyState],
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.brand}>
              <Music2 color={Colors.accent} size={19} />
              <Text style={styles.brandText}>{AppConfig.appName}</Text>
            </View>
            <Pressable
              accessibilityLabel="Refresh music library"
              accessibilityRole="button"
              disabled={status === 'loading' || status === 'unsupported'}
              onPress={refresh}
              style={({ pressed }) => [styles.refreshButton, pressed && styles.pressed]}>
              {status === 'loading' ? (
                <ActivityIndicator color={Colors.accent} size="small" />
              ) : (
                <RefreshCw color={Colors.secondary} size={18} />
              )}
            </Pressable>
          </View>

          <View style={styles.titleRow}>
            <Text style={styles.title}>Songs</Text>
            <Text style={styles.songCount}>
              {songs.length} {songs.length === 1 ? 'song' : 'songs'}
            </Text>
          </View>

          <View style={styles.searchBox}>
            <Search color={Colors.secondary} size={19} />
            <TextInput
              accessibilityLabel="Search songs, artists and albums"
              autoCapitalize="none"
              placeholder="Search songs, artists, albums"
              placeholderTextColor={Colors.muted}
              returnKeyType="search"
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
            />
            {query.length > 0 ? (
              <Pressable
                accessibilityLabel="Clear search"
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setQuery('')}
                style={styles.clearButton}>
                <X color={Colors.secondary} size={18} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              disabled={songs.length === 0}
              onPress={shuffleAll}
              style={({ pressed }) => [
                styles.shuffleButton,
                songs.length === 0 && styles.disabledButton,
                pressed && songs.length > 0 && styles.pressed,
              ]}>
              <Shuffle color={Colors.background} size={17} />
              <Text style={styles.shuffleText}>Shuffle all</Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Sort songs"
              accessibilityRole="button"
              onPress={() => setSortMenuVisible(true)}
              style={({ pressed }) => [styles.sortButton, pressed && styles.pressed]}>
              <SlidersHorizontal color={Colors.text} size={17} />
              <Text style={styles.sortText}>Sort</Text>
            </Pressable>
          </View>
        </View>

        <FlatList
          data={filteredSongs}
          initialNumToRender={12}
          keyExtractor={(song) => song.id}
          keyboardShouldPersistTaps="handled"
          maxToRenderPerBatch={12}
          renderItem={renderSong}
          ListEmptyComponent={renderListEmpty}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          style={styles.list}
          updateCellsBatchingPeriod={50}
          windowSize={7}
        />
      </View>

      <Modal
        animationType="fade"
        onRequestClose={() => setSortMenuVisible(false)}
        transparent
        visible={sortMenuVisible}>
        <Pressable
          accessibilityLabel="Close sort options"
          onPress={() => setSortMenuVisible(false)}
          style={styles.modalBackdrop}>
          <Pressable
            onPress={(event) => event.stopPropagation()}
            style={[
              styles.sortSheet,
              { paddingBottom: Math.max(insets.bottom, Spacing.xl) },
            ]}>
            <View style={styles.sheetHeading}>
              <View>
                <Text style={styles.sheetTitle}>Sort songs</Text>
                <Text style={styles.sheetSubtitle}>Choose how your library is arranged</Text>
              </View>
              <Pressable
                accessibilityLabel="Close sort options"
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setSortMenuVisible(false)}
                style={styles.closeButton}>
                <X color={Colors.secondary} size={20} />
              </Pressable>
            </View>
            {SongSortOptions.map((option) => (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: sortMode === option.value }}
                key={option.value}
                onPress={() => chooseSortMode(option.value)}
                style={({ pressed }) => [
                  styles.sortOption,
                  sortMode === option.value && styles.selectedOption,
                  pressed && styles.pressed,
                ]}>
                <Text
                  style={[
                    styles.sortOptionText,
                    sortMode === option.value && styles.selectedOptionText,
                  ]}>
                  {option.label}
                </Text>
                {sortMode === option.value ? (
                  <Check color={Colors.accent} size={18} />
                ) : null}
              </Pressable>
            ))}
            {!songs.some((song) => song.dateAdded !== null) ? (
              <Text style={styles.timestampNote}>
                Android’s media library does not expose its DATE_ADDED timestamp here. Tracks
                without one stay at the end in their original relative order.
              </Text>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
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
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
  },
  brandRow: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  brandText: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  refreshButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.md,
    marginTop: Spacing.lg,
    marginBottom: Spacing.md,
  },
  title: {
    color: Colors.text,
    fontSize: 32,
    fontWeight: '700',
    letterSpacing: -0.8,
  },
  songCount: {
    color: Colors.secondary,
    fontSize: 13,
  },
  searchBox: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  searchInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    paddingVertical: 0,
  },
  clearButton: {
    width: 32,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  shuffleButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: 22,
    backgroundColor: Colors.accent,
  },
  shuffleText: {
    color: Colors.background,
    fontSize: 13,
    fontWeight: '700',
  },
  sortButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 22,
    backgroundColor: Colors.surface,
  },
  sortText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.45,
  },
  list: {
    flex: 1,
    width: '100%',
  },
  listContent: {
    alignItems: 'center',
    paddingBottom: Spacing.md,
  },
  songItem: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    paddingHorizontal: Spacing.xl,
  },
  emptyState: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xxl,
    alignItems: 'center',
  },
  statusBox: {
    alignItems: 'center',
  },
  statusText: {
    color: Colors.secondary,
    fontSize: 14,
    marginTop: Spacing.md,
  },
  actionButton: {
    marginTop: -Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: 22,
    backgroundColor: Colors.surfaceRaised,
  },
  actionButtonText: {
    color: Colors.accent,
    fontSize: 14,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
  },
  sortSheet: {
    width: '100%',
    maxWidth: AppConfig.maxContentWidth,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: Colors.surface,
  },
  sheetHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  sheetTitle: {
    color: Colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  sheetSubtitle: {
    color: Colors.secondary,
    fontSize: 12,
    marginTop: Spacing.xs,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: Colors.surfaceRaised,
  },
  sortOption: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    borderRadius: 12,
  },
  selectedOption: {
    backgroundColor: Colors.surfaceRaised,
  },
  sortOptionText: {
    color: Colors.secondary,
    fontSize: 14,
  },
  selectedOptionText: {
    color: Colors.text,
    fontWeight: '600',
  },
  timestampNote: {
    color: Colors.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: Spacing.md,
  },
  pressed: {
    opacity: 0.75,
  },
});
