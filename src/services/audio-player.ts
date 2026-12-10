import {
  createAudioPlaylist,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlaylist,
  type AudioPlaylistLoopMode,
  type AudioPlaylistStatus,
} from 'expo-audio';
import { Platform } from 'react-native';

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

  const permission = await requestNotificationPermissionsAsync();
  return permission.granted;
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

function attachPlaylistListeners(player: AudioPlaylist): void {
  player.addListener('playlistStatusUpdate', (status) => {
    const error = getErrorMessage(status);
    if (error) {
      playbackListeners.forEach((listener) => listener.onError(error));
    }
    playbackListeners.forEach((listener) => listener.onChange());
  });
  player.addListener('trackChanged', ({ currentIndex }) => {
    const song = queue[currentIndex];
    if (song) {
      player.updateLockScreenMetadata(getLockScreenMetadata(song));
    }
    playbackListeners.forEach((listener) => listener.onChange());
  });
}

function createPlaylist(songs: Song[]): AudioPlaylist {
  const player = createAudioPlaylist({
    sources: songs.map((song) => ({ uri: song.uri, name: song.title })),
    updateInterval: 500,
    loop: repeatMode,
  });

  playlist = player;
  queue = songs;
  attachPlaylistListeners(player);

  return player;
}

function updatePlaylistQueue(player: AudioPlaylist, songs: Song[]): void {
  const previousCount = player.trackCount;
  if (previousCount !== queue.length) {
    throw new Error('The playback queue is out of sync with the native player.');
  }

  const wasPlaying = player.playing;
  player.pause();
  let addedCount = 0;
  try {
    for (const song of songs) {
      player.add({ uri: song.uri, name: song.title });
      if (player.trackCount !== previousCount + addedCount + 1) {
        throw new Error(`Could not add "${song.title}" to the playback queue.`);
      }
      addedCount += 1;
    }

    for (let index = 0; index < previousCount; index += 1) {
      player.remove(0);
    }
    queue = songs;
  } catch (error) {
    while (player.trackCount > previousCount) {
      player.remove(player.trackCount - 1);
    }
    if (wasPlaying) {
      activateLockScreen(player);
      player.play();
    }
    throw error;
  }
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

export async function playQueue(songs: Song[], selectedIndex: number): Promise<void> {
  await initializePlayer();
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= songs.length) {
    throw new RangeError('Select a song from the current library before starting playback.');
  }

  const selectedSong = songs[selectedIndex];
  const uniqueSongs: Song[] = [];
  const seenIds = new Set<string>();
  const seenUris = new Set<string>();
  for (const song of songs) {
    if (!seenIds.has(song.id) && !seenUris.has(song.uri)) {
      uniqueSongs.push(song);
      seenIds.add(song.id);
      seenUris.add(song.uri);
    }
  }

  const queueIndex = uniqueSongs.findIndex(
    (song) => song.id === selectedSong.id && song.uri === selectedSong.uri,
  );
  if (queueIndex < 0) {
    throw new Error('The selected song is no longer available in the playback queue.');
  }

  const currentPlaylist = playlist;
  const player = currentPlaylist ?? createPlaylist(uniqueSongs);
  if (currentPlaylist) {
    const unchangedQueue =
      queue.length === uniqueSongs.length &&
      queue.every(
        (song, index) => song.id === uniqueSongs[index].id && song.uri === uniqueSongs[index].uri,
      );
    if (unchangedQueue) {
      queue = uniqueSongs;
    } else {
      updatePlaylistQueue(player, uniqueSongs);
    }
  } else {
    queue = uniqueSongs;
  }

  queue = uniqueSongs;
  unshuffledQueue = uniqueSongs;
  isShuffled = false;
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
  if (!playlist || queue.length < 2) {
    return;
  }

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
  updatePlaylistQueue(player, nextQueue);
  isShuffled = !isShuffled;
  player.skipTo(nextIndex);
  await player.seekTo(currentTime);
  activateLockScreen(player);
  if (wasPlaying) {
    player.play();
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
