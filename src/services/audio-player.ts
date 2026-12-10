import {
  createAudioPlaylist,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlaylist,
  type AudioPlaylistLoopMode,
  type AudioPlaylistStatus,
} from 'expo-audio';
import { PermissionsAndroid, Platform } from 'react-native';

import {
  getCachedAlbumArtwork,
  hasResolvedAlbumArtwork,
  requestAlbumArtwork,
  subscribeToAlbumArtwork,
} from '@/services/album-artwork';
import type { PlaybackSnapshot } from '@/types/playback';
import type { Song } from '@/types/music';
import { shuffleSongs } from '@/utils/shuffle-songs';

const lockScreenOptions = {
  showNextTrack: true,
  showPreviousTrack: true,
};

let playlist: AudioPlaylist | null = null;
let queue: Song[] = [];
let unshuffledQueue: Song[] = [];
let isShuffled = false;
let repeatMode: AudioPlaylistLoopMode = 'none';
let initialization: Promise<void> | null = null;
let notificationPermissionGranted: boolean | null = null;
let shuffleTransitionInFlight = false;
const validatedQueues = new WeakSet<Song[]>();
const playbackListeners = new Set<{
  onChange: () => void;
  onError: (message: string) => void;
}>();

export function initializePlayer(): Promise<void> {
  if (!initialization) {
    initialization = (async () => {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMix',
      });
    })().catch((error: unknown) => {
      initialization = null;
      throw error;
    });
  }

  return initialization;
}

export async function requestMediaNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  if (notificationPermissionGranted !== null) {
    return notificationPermissionGranted;
  }

  const permission = await requestNotificationPermissionsAsync();
  notificationPermissionGranted = permission.granted;
  return permission.granted;
}

/**
 * Re-checks an existing notification-permission decision without opening a
 * system dialog. Used when the app returns to the foreground so a permission
 * granted in Android settings takes effect without restarting the app.
 */
export async function checkMediaNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) {
    return true;
  }

  try {
    const granted = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    if (granted) {
      notificationPermissionGranted = true;
    }
    return granted;
  } catch (error) {
    console.warn('Could not check the Android notification permission.', error);
    return notificationPermissionGranted ?? false;
  }
}

function getLockScreenMetadata(song: Song): AudioMetadata {
  return {
    title: song.title,
    ...(song.artist ? { artist: song.artist } : {}),
    ...(song.album ? { albumTitle: song.album } : {}),
    ...(song.artworkUri ? { artworkUrl: song.artworkUri } : {}),
  };
}

function getErrorMessage(status: AudioPlaylistStatus): string | null {
  const nativeError = (status as AudioPlaylistStatus & { error?: unknown }).error;
  if (!nativeError || typeof nativeError !== 'object') {
    return null;
  }

  const message = (nativeError as { message?: unknown }).message;
  return typeof message === 'string' && message.length > 0 ? message : null;
}

function attachPlaylistListeners(player: AudioPlaylist, songs: Song[]): void {
  player.addListener('playlistStatusUpdate', (status) => {
    const error = getErrorMessage(status);
    if (error) {
      playbackListeners.forEach((listener) => listener.onError(error));
    }
    playbackListeners.forEach((listener) => listener.onChange());
  });
  player.addListener('trackChanged', ({ currentIndex }) => {
    const song = songs[currentIndex];
    if (song) {
      player.updateLockScreenMetadata(getLockScreenMetadata(song));
      resolveLockScreenArtwork(player, song);
    }
    playbackListeners.forEach((listener) => listener.onChange());
  });
}

function resolveLockScreenArtwork(player: AudioPlaylist, song: Song): void {
  if (song.artworkUri) {
    return;
  }

  const cachedArtwork = getCachedAlbumArtwork(song.albumId);
  if (cachedArtwork) {
    player.updateLockScreenMetadata(getLockScreenMetadata({ ...song, artworkUri: cachedArtwork }));
    return;
  }

  const albumId = song.albumId;
  if (!albumId) {
    return;
  }

  // A previous lookup already established that this album has no artwork.
  // Subscribing again would never receive a result and would leak a listener
  // for the rest of the session.
  if (hasResolvedAlbumArtwork(albumId)) {
    return;
  }

  requestAlbumArtwork(albumId);
  let unsubscribe = () => {};
  unsubscribe = subscribeToAlbumArtwork((resolvedAlbumId, artworkUri) => {
    if (resolvedAlbumId !== albumId) {
      return;
    }
    unsubscribe();
    if (!artworkUri || playlist !== player) {
      return;
    }

    const currentSong = queue[player.currentIndex];
    if (currentSong?.albumId === albumId) {
      player.updateLockScreenMetadata(getLockScreenMetadata({ ...currentSong, artworkUri }));
    }
  });
}

function createPlaylist(songs: Song[]): AudioPlaylist {
  const player = createAudioPlaylist({
    sources: songs.map((song) => ({ uri: song.uri, name: song.title })),
    updateInterval: 500,
    loop: repeatMode,
  });

  attachPlaylistListeners(player, songs);

  return player;
}

function replacePlaylistQueue(player: AudioPlaylist, songs: Song[]): AudioPlaylist {
  if (player.trackCount !== queue.length) {
    throw new Error('The playback queue is out of sync with the native player.');
  }

  const nextPlaylist = createPlaylist(songs);
  if (nextPlaylist.trackCount !== songs.length) {
    nextPlaylist.destroy();
    throw new Error('Could not rebuild the playback queue with all requested songs.');
  }

  player.pause();
  player.clearLockScreenControls();
  playlist = nextPlaylist;
  queue = songs;
  player.destroy();
  return nextPlaylist;
}

export async function getPlaybackSnapshot(): Promise<PlaybackSnapshot> {
  await initializePlayer();
  if (!playlist) {
    return {
      queue: [],
      queueIndex: null,
      currentSong: null,
      playbackState: null,
      position: 0,
      duration: 0,
      buffered: 0,
      isShuffled,
      repeatMode,
    };
  }

  const status = playlist.currentStatus;
  const queueIndex =
    queue.length > 0 && status.currentIndex >= 0 && status.currentIndex < queue.length
      ? status.currentIndex
      : null;

  return {
    queue,
    queueIndex,
    currentSong: queueIndex === null ? null : queue[queueIndex],
    playbackState:
      queueIndex === null
        ? null
        : status.isBuffering
          ? 'buffering'
          : status.playing
            ? 'playing'
            : 'paused',
    position: status.currentTime,
    duration: status.duration || (queueIndex === null ? 0 : (queue[queueIndex].duration ?? 0)),
    buffered: 0,
    isShuffled,
    repeatMode,
  };
}

export interface PlayQueueOptions {
  /**
   * The incoming order is already randomized. Keeping this flag in sync lets
   * the player's shuffle control show the real state and restore the original
   * order when the user turns shuffle off.
   */
  shuffled?: boolean;
  /** Original (unshuffled) order used to restore the queue. */
  unshuffledSongs?: Song[];
}

export async function playQueue(
  songs: Song[],
  selectedIndex: number,
  options?: PlayQueueOptions,
): Promise<void> {
  await initializePlayer();
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= songs.length) {
    throw new RangeError('Select a song from the current library before starting playback.');
  }

  const selectedSong = songs[selectedIndex];
  let uniqueSongs = songs;
  if (!validatedQueues.has(songs)) {
    const seenIds = new Set<string>();
    const seenUris = new Set<string>();
    const deduplicated: Song[] = [];
    for (const song of songs) {
      if (!seenIds.has(song.id) && !seenUris.has(song.uri)) {
        deduplicated.push(song);
        seenIds.add(song.id);
        seenUris.add(song.uri);
      }
    }
    uniqueSongs = deduplicated;
    if (deduplicated.length === songs.length) {
      // Library scans already remove duplicates, so remember the array and skip
      // this pass the next time the same queue is played.
      validatedQueues.add(songs);
    } else {
      validatedQueues.add(deduplicated);
    }
  }

  const queueIndex = uniqueSongs.findIndex(
    (song) => song.id === selectedSong.id && song.uri === selectedSong.uri,
  );
  if (queueIndex < 0) {
    throw new Error('The selected song is no longer available in the playback queue.');
  }

  const currentPlaylist = playlist;
  const queueMatchesCurrent =
    currentPlaylist !== null &&
    (uniqueSongs === queue ||
      (queue.length === uniqueSongs.length &&
        queue.every(
          (song, index) => song.id === uniqueSongs[index].id && song.uri === uniqueSongs[index].uri,
        )));
  const player =
    currentPlaylist === null
      ? createPlaylist(uniqueSongs)
      : queueMatchesCurrent
        ? currentPlaylist
        : replacePlaylistQueue(currentPlaylist, uniqueSongs);

  playlist = player;

  if (!queueMatchesCurrent) {
    isShuffled = options?.shuffled === true;
    const originalOrder = options?.unshuffledSongs;
    unshuffledQueue =
      isShuffled && originalOrder && originalOrder.length === uniqueSongs.length
        ? originalOrder
        : uniqueSongs;
  } else if (options?.shuffled !== undefined) {
    // Home can re-announce the same queue after a sort change; keep the
    // shuffle flag authoritative without disturbing an active queue.
    isShuffled = options.shuffled;
    if (isShuffled) {
      const originalOrder = options.unshuffledSongs;
      if (originalOrder && originalOrder.length === uniqueSongs.length) {
        unshuffledQueue = originalOrder;
      }
    } else {
      unshuffledQueue = uniqueSongs;
    }
  }

  queue = uniqueSongs;
  player.skipTo(queueIndex);
  activateLockScreen(player);
  player.play();
}

function activateLockScreen(player: AudioPlaylist): void {
  const currentSong = queue[player.currentIndex];
  if (currentSong) {
    player.setActiveForLockScreen(
      true,
      getLockScreenMetadata(currentSong),
      lockScreenOptions,
    );
    resolveLockScreenArtwork(player, currentSong);
  }
}

export async function play(): Promise<void> {
  await initializePlayer();
  if (queue.length === 0) {
    throw new Error('Choose a song from your library before starting playback.');
  }
  if (!playlist) {
    throw new Error('The audio playlist is unavailable.');
  }
  activateLockScreen(playlist);
  playlist.play();
}

export async function pause(): Promise<void> {
  await initializePlayer();
  playlist?.pause();
}

export async function togglePlayback(): Promise<void> {
  await initializePlayer();
  if (!playlist) {
    await play();
    return;
  }
  const player = playlist;
  if (player.playing) {
    player.pause();
  } else {
    await play();
  }
}

export async function stop(): Promise<void> {
  await initializePlayer();
  if (!playlist) {
    return;
  }
  const player = playlist;
  player.pause();
  await player.seekTo(0);
  player.clearLockScreenControls();
}

export async function skipToNext(): Promise<void> {
  await initializePlayer();
  if (!playlist) {
    return;
  }
  const player = playlist;
  if (repeatMode === 'all' || player.currentIndex < queue.length - 1) {
    player.next();
  }
}

export async function skipToPrevious(): Promise<void> {
  await initializePlayer();
  if (!playlist) {
    return;
  }
  const player = playlist;
  if (player.currentTime > 3 || player.currentIndex === 0) {
    await player.seekTo(0);
  } else if (player.currentIndex > 0 || repeatMode === 'all') {
    player.previous();
  }
}

export async function toggleShuffle(): Promise<void> {
  await initializePlayer();
  if (!playlist || queue.length < 2 || shuffleTransitionInFlight) {
    return;
  }

  shuffleTransitionInFlight = true;
  try {
    const player = playlist;
    const currentSong = queue[player.currentIndex];
    if (!currentSong) {
      throw new Error('The current song is unavailable in the playback queue.');
    }

    const wasPlaying = player.playing;
    const currentTime = player.currentTime;
    const nextQueue = isShuffled
      ? unshuffledQueue
      : shuffleSongs(queue, currentSong.id);
    const nextIndex = nextQueue.findIndex((song) => song.id === currentSong.id);
    if (nextIndex < 0 || nextQueue.length !== queue.length) {
      throw new Error('The playback queue could not be reordered safely.');
    }

    if (!isShuffled) {
      unshuffledQueue = queue;
    }
    const nextPlaylist = replacePlaylistQueue(player, nextQueue);
    isShuffled = !isShuffled;
    nextPlaylist.skipTo(nextIndex);

    try {
      await nextPlaylist.seekTo(currentTime);
    } catch (seekError) {
      // A concurrent queue action may have replaced this playlist while the
      // seek was pending; the replacement owns playback now.
      if (playlist !== nextPlaylist) {
        return;
      }
      throw seekError;
    }

    if (playlist !== nextPlaylist) {
      return;
    }
    activateLockScreen(nextPlaylist);
    if (wasPlaying) {
      nextPlaylist.play();
    }
  } finally {
    shuffleTransitionInFlight = false;
  }
}

export async function toggleRepeatMode(): Promise<void> {
  await initializePlayer();
  const modes: AudioPlaylistLoopMode[] = ['none', 'all', 'single'];
  // Expo Audio 58 reads playlist.loop off the main thread on Android.
  repeatMode = modes[(modes.indexOf(repeatMode) + 1) % modes.length];
  if (playlist) {
    playlist.loop = repeatMode;
  }
}

export async function seekTo(position: number): Promise<void> {
  await initializePlayer();
  if (!Number.isFinite(position) || position < 0) {
    throw new RangeError('Seek position must be a non-negative number of seconds.');
  }
  if (!playlist) {
    throw new Error('There is no song to seek.');
  }
  await playlist.seekTo(position);
}

export function subscribeToPlayback(
  onChange: () => void,
  onError: (message: string) => void,
): () => void {
  const listener = { onChange, onError };
  playbackListeners.add(listener);
  return () => {
    playbackListeners.delete(listener);
  };
}
