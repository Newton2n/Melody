import { Headphones, Music2, RefreshCw, Search } from 'lucide-react-native';
import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyLibraryState } from '@/components/common/empty-library-state';
import { SectionHeading } from '@/components/common/section-heading';
import { SongRow } from '@/components/music/song-row';
import { Colors } from '@/constants/colors';
import { AppConfig, Spacing } from '@/constants/config';
import { useMusicLibrary } from '@/hooks/useMusicLibrary';
import { usePlayback } from '@/hooks/usePlayback';
import type { Song } from '@/types/music';

export default function HomeScreen() {
  const [query, setQuery] = useState('');
  const { width } = useWindowDimensions();
  const { songs, status, error, canAskAgain, refresh, requestPermission } = useMusicLibrary();
  const playback = usePlayback();
  const contentWidth = Math.min(width, AppConfig.maxContentWidth);
  const filteredSongs = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    if (!search) {
      return songs;
    }

    return songs.filter((song) =>
      [song.title, song.artist, song.album, song.filename]
        .some((value) => value?.toLocaleLowerCase().includes(search)),
    );
  }, [query, songs]);

  const playSong = (song: Song) => {
    const index = songs.findIndex((librarySong) => librarySong.id === song.id);
    if (index >= 0) {
      void playback.playQueue(songs, index);
      router.push('/player');
    }
  };

  const openSettings = async () => {
    try {
      await Linking.openSettings();
    } catch (settingsError) {
      console.error('Could not open Android app settings.', settingsError);
    }
  };

  const renderEmptyState = () => {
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
            ? 'Try another title or artist.'
            : 'Music stored on your device will appear here.'
        }
      />
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <FlatList
        data={filteredSongs}
        keyExtractor={(song) => song.id}
        renderItem={({ item }) => <SongRow song={item} onPress={() => playSong(item)} />}
        ListHeaderComponent={
          <View style={[styles.content, { width: contentWidth }]}>
            <View style={styles.heading}>
              <View>
                <Text style={styles.eyebrow}>YOUR OFFLINE LIBRARY</Text>
                <Text style={styles.title}>{AppConfig.appName}</Text>
              </View>
              <View style={styles.headerActions}>
                <Pressable
                  accessibilityLabel="Refresh music library"
                  accessibilityRole="button"
                  disabled={status === 'loading' || status === 'unsupported'}
                  onPress={refresh}
                  style={styles.iconButton}>
                  <RefreshCw color={Colors.secondary} size={19} />
                </Pressable>
                <Link href="/player" asChild>
                  <Pressable accessibilityRole="button" style={styles.playerLink}>
                    <Headphones color={Colors.accent} size={18} />
                    <Text style={styles.playerLinkText}>Player</Text>
                  </Pressable>
                </Link>
              </View>
            </View>

            <View style={styles.searchBox}>
              <Search color={Colors.secondary} size={20} />
              <TextInput
                accessibilityLabel="Search songs and artists"
                placeholder="Search songs or artists"
                placeholderTextColor={Colors.muted}
                returnKeyType="search"
                style={styles.searchInput}
                value={query}
                onChangeText={setQuery}
              />
            </View>

            <View style={styles.section}>
              <SectionHeading title="Recently added" />
              {songs.length > 0 ? (
                <View style={styles.recentList}>
                  {songs.slice(0, 3).map((song) => (
                    <SongRow key={song.id} song={song} onPress={() => playSong(song)} />
                  ))}
                </View>
              ) : (
                <View style={styles.recentEmpty}>
                  <View style={styles.recentIcon}>
                    {status === 'loading' ? (
                      <ActivityIndicator color={Colors.accent} />
                    ) : (
                      <Music2 color={Colors.accent} size={22} />
                    )}
                  </View>
                  <View style={styles.recentCopy}>
                    <Text style={styles.recentTitle}>
                      {status === 'loading' ? 'Finding your music' : 'A little quiet for now'}
                    </Text>
                    <Text style={styles.recentSubtitle}>
                      {status === 'loading'
                        ? 'Your on-device audio library is being scanned.'
                        : 'Recently added songs will appear here.'}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            <View style={styles.allSongsHeading}>
              <SectionHeading title="All songs" detail={String(filteredSongs.length)} />
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={[styles.content, { width: contentWidth }]}>{renderEmptyState()}</View>
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  listContent: {
    alignItems: 'center',
    paddingBottom: Spacing.xxxl,
  },
  content: {
    paddingHorizontal: Spacing.xl,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: Colors.surface,
  },
  playerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
    backgroundColor: Colors.surface,
  },
  playerLinkText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  eyebrow: {
    color: Colors.accent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginBottom: Spacing.sm,
  },
  title: {
    color: Colors.text,
    fontSize: 36,
    fontWeight: '700',
    letterSpacing: -1,
  },
  searchBox: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  searchInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 15,
    paddingVertical: 0,
  },
  section: {
    marginTop: Spacing.xxxl,
  },
  recentList: {
    marginTop: Spacing.md,
    marginHorizontal: -Spacing.xl,
  },
  recentEmpty: {
    minHeight: 88,
    marginTop: Spacing.md,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  recentIcon: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: Colors.surfaceRaised,
  },
  recentCopy: {
    flex: 1,
    gap: Spacing.xs,
  },
  recentTitle: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  recentSubtitle: {
    color: Colors.secondary,
    fontSize: 12,
    lineHeight: 17,
  },
  allSongsHeading: {
    marginTop: Spacing.xxxl,
    marginBottom: Spacing.md,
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
});
