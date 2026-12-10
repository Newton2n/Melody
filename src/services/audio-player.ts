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

const lockScreenOptions = {
  showNextTrack: true,
  showPreviousTrack: true,
};

let playlist: AudioPlaylist | null = null;
let queue: Song[] = [];
let isShuffled = false;
let repeatMode: AudioPlaylistLoopMode = 'none';
// Shuffle order as indices into `queue`, computed only when shuffle is toggled.
let shuffleOrder: number[] | null = null;
// Original order used to restore the queue when a pre-shuffled queue is unshuffled.
let baseOrder: number[] | null = null;
// Maps a queue index to its position in the active play order.
let orderPositions: number[] = [];
let playbackIntent = false;
let expectedTrackIndex: number | null = null;
let initialization: Promise<void> | null = null;
let notificationPermissionGranted: boolean | null = null;
let loadRequestId = 0;
let actionChain: Promise<unknown> = Promise.resolve();
let playlistSubscriptions: { remove: () => void }[] = [];
let artworkUnsubscribe: (() => void) | null = null;
const validatedQueues = new WeakSet<Song[]>();
const playbackListeners = new Set<{
  onChange: () => void;
  onError: (message: string) => void;
}>();

/**
 * Serializes player mutations so rapid taps cannot create or drive two native
 * players at the same time.
 */
function enqueue<T>(action: () => T | Promise<T>): Promise<T> {
  const result = actionChain.then(action, action);
  actionChain = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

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

function notifyPlaybackChange(): void {
  playbackListeners.forEach((listener) => listener.onChange());
}

function applyPlaybackStatus(status: AudioPlaylistStatus): void {
  // While buffering the native status keeps reporting the intended play state,
  // so only settle the intent when the player is clearly playing or paused.
  if (status.playing && !status.isBuffering) {
    playbackIntent = true;
  } else if (!status.playing && !status.isBuffering) {
    playbackIntent = false;
  }
}

function activeOrder(): number[] | null {
  if (isShuffled) {
    return shuffleOrder;
  }
  return baseOrder;
}

function rebuildOrderPositions(): void {
  const order = activeOrder();
  if (!order || order.length !== queue.length) {
    orderPositions = [];
    return;
  }

  const positions = new Array<number>(queue.length).fill(-1);
  order.forEach((queueIndex, position) => {
    if (queueIndex >= 0 && queueIndex < positions.length) {
      positions[queueIndex] = position;
    }
  });
  orderPositions = positions;
}

function getOrderPosition(queueIndex: number): number {
  if (queueIndex >= 0 && queueIndex < orderPositions.length) {
    const position = orderPositions[queueIndex];
    if (position >= 0) {
      return position;
    }
  }
  return queueIndex;
}

function getQueueIndexAtPosition(position: number): number {
  const order = activeOrder();
  if (order && order.length === queue.length) {
    return order[position];
  }
  return position;
}

function buildShuffleOrder(length: number, currentIndex: number): number[] {
  const order = Array.from({ length }, (_, index) => index);
  for (let index = length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [order[index], order[randomIndex]] = [order[randomIndex], order[index]];
  }

  if (currentIndex >= 0 && currentIndex < length) {
    const position = order.indexOf(currentIndex);
    if (position > 0) {
      [order[0], order[position]] = [order[position], order[0]];
    }
  }

  return order;
}

/**
 * Converts a song list into indices into `canonical`. Returns null when the
 * order is already the canonical order.
 */
function orderFromSongs(songs: Song[], canonical: Song[]): number[] | null {
  const indexById = new Map(canonical.map((song, index) => [song.id, index]));
  const used = new Set<number>();
  const order: number[] = [];

  for (const song of songs) {
    const index = indexById.get(song.id);
    if (index !== undefined && !used.has(index)) {
      used.add(index);
      order.push(index);
    }
  }

  if (order.length !== canonical.length) {
    return null;
  }
  return order.every((value, index) => value === index) ? null : order;
}

function nextQueueIndex(currentIndex: number): number | null {
  if (queue.length === 0) {
    return null;
  }

  const nextPosition = getOrderPosition(currentIndex) + 1;
  if (nextPosition < queue.length) {
    return getQueueIndexAtPosition(nextPosition);
  }
  if (repeatMode === 'all') {
    return getQueueIndexAtPosition(0);
  }
  return null;
}

function previousQueueIndex(currentIndex: number): number | null {
  if (queue.length === 0) {
    return null;
  }

  const previousPosition = getOrderPosition(currentIndex) - 1;
  if (previousPosition >= 0) {
    return getQueueIndexAtPosition(previousPosition);
  }
  if (repeatMode === 'all') {
    return getQueueIndexAtPosition(queue.length - 1);
  }
  return null;
}

function canSkipNext(): boolean {
  if (!playlist || queue.length === 0) {
    return false;
  }
  return repeatMode === 'all' || getOrderPosition(playlist.currentIndex) < queue.length - 1;
}

function attachPlaylistListeners(player: AudioPlaylist, songs: Song[]): void {
  playlistSubscriptions = [
    player.addListener('playlistStatusUpdate', (status) => {
      applyPlaybackStatus(status);
      const error = getErrorMessage(status);
      playbackListeners.forEach((listener) => {
        if (error) {
          listener.onError(error);
        }
        listener.onChange();
      });
    }),
    player.addListener('trackChanged', ({ previousIndex, currentIndex }) => {
      const expectedIndex = expectedTrackIndex;
      expectedTrackIndex = null;

      const song = songs[currentIndex];
      if (song) {
        player.updateLockScreenMetadata(getLockScreenMetadata(song));
        resolveLockScreenArtwork(player, song);
      }

      if (
        isShuffled &&
        repeatMode !== 'single' &&
        currentIndex !== expectedIndex &&
        playlist === player
      ) {
        // A natural (or lock-screen) forward advance follows the native queue
        // order; redirect it to the next entry in the shuffle order.
        const advancedNaturally =
          currentIndex === previousIndex + 1 ||
          (previousIndex === songs.length - 1 && currentIndex === 0);
        if (advancedNaturally) {
          const targetIndex = nextQueueIndex(previousIndex);
          if (targetIndex === null) {
            playbackIntent = false;
            player.pause();
          } else if (targetIndex !== currentIndex) {
            expectedTrackIndex = targetIndex;
            player.skipTo(targetIndex);
          }
        }
      }

      notifyPlaybackChange();
    }),
  ];
}

function resolveLockScreenArtwork(player: AudioPlaylist, song: Song): void {
  artworkUnsubscribe?.();
  artworkUnsubscribe = null;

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
    if (artworkUnsubscribe === unsubscribe) {
      artworkUnsubscribe = null;
    }
    if (!artworkUri || playlist !== player) {
      return;
    }

    const currentSong = queue[player.currentIndex];
    if (currentSong?.albumId === albumId) {
      player.updateLockScreenMetadata(getLockScreenMetadata({ ...currentSong, artworkUri }));
    }
  });
  artworkUnsubscribe = unsubscribe;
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

function releasePlaylist(): void {
  if (!playlist) {
    return;
  }

  const previousPlaylist = playlist;
  playlist = null;
  expectedTrackIndex = null;
  playbackIntent = false;
  artworkUnsubscribe?.();
  artworkUnsubscribe = null;
  playlistSubscriptions.forEach((subscription) => subscription.remove());
  playlistSubscriptions = [];

  try {
    previousPlaylist.pause();
    previousPlaylist.clearLockScreenControls();
    previousPlaylist.destroy();
  } finally {
    // `destroy()` only detaches the playlist from the module registry; release
    // is what actually tears down the native ExoPlayer instance.
    previousPlaylist.release();
  }
}

function resetOrderState(options: PlayQueueOptions | undefined, selectedIndex: number): void {
  isShuffled = options?.shuffled === true;
  shuffleOrder = null;
  baseOrder = null;

  if (!isShuffled) {
    rebuildOrderPositions();
    return;
  }

  const originalOrder = options?.unshuffledSongs;
  if (originalOrder && originalOrder.length === queue.length) {
    // The incoming queue is already randomized; keep its order and remember
    // how to restore the original library order later.
    shuffleOrder = queue.map((_, index) => index);
    baseOrder = orderFromSongs(originalOrder, queue);
  } else if (options?.shuffleOrder?.length === queue.length) {
    shuffleOrder = options.shuffleOrder;
    baseOrder = queue.map((_, index) => index);
  } else {
    shuffleOrder = buildShuffleOrder(queue.length, selectedIndex);
  }
  rebuildOrderPositions();
}

function applyOrderOptions(options: PlayQueueOptions | undefined): void {
  if (!options || options.shuffled === undefined || queue.length === 0) {
    return;
  }

  if (options.shuffled && options.shuffleOrder?.length === queue.length) {
    isShuffled = true;
    if (shuffleOrder !== options.shuffleOrder || baseOrder === null) {
      shuffleOrder = options.shuffleOrder;
      baseOrder = queue.map((_, index) => index);
      rebuildOrderPositions();
    }
  } else if (options.shuffled && !isShuffled) {
    isShuffled = true;
    shuffleOrder = buildShuffleOrder(queue.length, playlist?.currentIndex ?? 0);
    const originalOrder = options.unshuffledSongs;
    if (originalOrder && originalOrder.length === queue.length) {
      baseOrder = orderFromSongs(originalOrder, queue);
    }
    rebuildOrderPositions();
  } else if (!options.shuffled && isShuffled) {
    isShuffled = false;
    shuffleOrder = null;
    rebuildOrderPositions();
  }
}

export async function getPlaybackSnapshot(): Promise<PlaybackSnapshot> {
  await initializePlayer();
  if (!playlist) {
    return {
      queue: [],
      queueOrder: activeOrder(),
      queueIndex: null,
      currentSong: null,
      playbackState: null,
      position: 0,
      duration: 0,
      buffered: 0,
      isShuffled,
      repeatMode,
      canSkipNext: false,
    };
  }

  const status = playlist.currentStatus;
  const queueIndex =
    queue.length > 0 && status.currentIndex >= 0 && status.currentIndex < queue.length
      ? status.currentIndex
      : null;
  const state =
    queueIndex === null ? null : playbackIntent ? (status.isBuffering ? 'buffering' : 'playing') : 'paused';

  return {
    queue,
    queueOrder: activeOrder(),
    queueIndex,
    currentSong: queueIndex === null ? null : queue[queueIndex],
    playbackState: state,
    position: status.currentTime,
    duration: status.duration || (queueIndex === null ? 0 : (queue[queueIndex].duration ?? 0)),
    buffered: 0,
    isShuffled,
    repeatMode,
    canSkipNext: canSkipNext(),
  };
}

export interface PlayQueueOptions {
  /**
   * The incoming order is already randomized. Keeping this flag in sync lets
   * the player's shuffle control show the real state and restore the original
   * order when the user turns shuffle off.
   */
  shuffled?: boolean;
  /** Shuffled order as indices into the canonical queue. */
  shuffleOrder?: number[];
  /** Original (unshuffled) order used to restore the queue. */
  unshuffledSongs?: Song[];
}

export async function playQueue(
  songs: Song[],
  selectedIndex: number,
  options?: PlayQueueOptions,
): Promise<void> {
  const requestId = ++loadRequestId;
  await initializePlayer();

  await enqueue(async () => {
    // A newer tap superseded this request while it was waiting to run.
    if (requestId !== loadRequestId) {
      return;
    }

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

    if (!queueMatchesCurrent) {
      // Stop and unload the previous sound before loading the new queue so two
      // native players never run at the same time.
      releasePlaylist();
      queue = uniqueSongs;
      resetOrderState(options, queueIndex);
      playlist = createPlaylist(uniqueSongs);
    } else {
      queue = uniqueSongs;
      applyOrderOptions(options);
    }

    const player = playlist;
    if (!player) {
      throw new Error('The audio playlist is unavailable.');
    }

    playbackIntent = true;
    expectedTrackIndex = queueIndex !== player.currentIndex ? queueIndex : null;
    player.skipTo(queueIndex);
    activateLockScreen(player, queueIndex);
    player.play();
    notifyPlaybackChange();
  });
}

function activateLockScreen(player: AudioPlaylist, index = player.currentIndex): void {
  const currentSong = queue[index];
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
  await enqueue(() => {
    if (queue.length === 0) {
      throw new Error('Choose a song from your library before starting playback.');
    }
    const player = playlist;
    if (!player) {
      throw new Error('The audio playlist is unavailable.');
    }
    playbackIntent = true;
    activateLockScreen(player);
    player.play();
    notifyPlaybackChange();
  });
}

export async function pause(): Promise<void> {
  await initializePlayer();
  await enqueue(() => {
    playbackIntent = false;
    playlist?.pause();
    notifyPlaybackChange();
  });
}

export async function togglePlayback(): Promise<void> {
  await initializePlayer();
  await enqueue(() => {
    const player = playlist;
    if (!player) {
      throw new Error('Choose a song from your library before starting playback.');
    }

    if (playbackIntent) {
      playbackIntent = false;
      player.pause();
    } else {
      playbackIntent = true;
      activateLockScreen(player);
      player.play();
    }
    notifyPlaybackChange();
  });
}

export async function stop(): Promise<void> {
  await initializePlayer();
  await enqueue(async () => {
    const player = playlist;
    if (!player) {
      return;
    }
    playbackIntent = false;
    player.pause();
    await player.seekTo(0);
    player.clearLockScreenControls();
    notifyPlaybackChange();
  });
}

export async function skipToNext(): Promise<void> {
  await initializePlayer();
  await enqueue(async () => {
    const player = playlist;
    if (!player) {
      return;
    }

    const targetIndex = nextQueueIndex(player.currentIndex);
    if (targetIndex === null) {
      return;
    }
    if (targetIndex === player.currentIndex) {
      await player.seekTo(0);
      return;
    }

    expectedTrackIndex = targetIndex;
    player.skipTo(targetIndex);
    notifyPlaybackChange();
  });
}

export async function skipToPrevious(): Promise<void> {
  await initializePlayer();
  await enqueue(async () => {
    const player = playlist;
    if (!player) {
      return;
    }

    if (player.currentTime > 3) {
      await player.seekTo(0);
      return;
    }

    const targetIndex = previousQueueIndex(player.currentIndex);
    if (targetIndex === null || targetIndex === player.currentIndex) {
      await player.seekTo(0);
      return;
    }

    expectedTrackIndex = targetIndex;
    player.skipTo(targetIndex);
    notifyPlaybackChange();
  });
}

export async function toggleShuffle(): Promise<void> {
  await initializePlayer();
  await enqueue(() => {
    if (!playlist || queue.length < 2) {
      return;
    }

    if (isShuffled) {
      isShuffled = false;
      shuffleOrder = null;
    } else {
      isShuffled = true;
      // Randomized indices keep the native queue untouched, so no 910-track
      // reorder or playlist rebuild is needed.
      shuffleOrder = buildShuffleOrder(queue.length, playlist.currentIndex);
    }
    rebuildOrderPositions();
    notifyPlaybackChange();
  });
}

export async function toggleRepeatMode(): Promise<void> {
  await initializePlayer();
  await enqueue(() => {
    const modes: AudioPlaylistLoopMode[] = ['none', 'all', 'single'];
    // Expo Audio 58 reads playlist.loop off the main thread on Android.
    repeatMode = modes[(modes.indexOf(repeatMode) + 1) % modes.length];
    if (playlist) {
      playlist.loop = repeatMode;
    }
    notifyPlaybackChange();
  });
}

export async function seekTo(position: number): Promise<void> {
  await initializePlayer();
  if (!Number.isFinite(position) || position < 0) {
    throw new RangeError('Seek position must be a non-negative number of seconds.');
  }
  await enqueue(async () => {
    if (!playlist) {
      throw new Error('There is no song to seek.');
    }
    await playlist.seekTo(position);
  });
}

/**
 * Stops the song and fully releases the native player. Used when the playback
 * provider unmounts so no sound or listeners survive the app session.
 */
export async function releasePlayback(): Promise<void> {
  loadRequestId += 1;
  await enqueue(() => {
    releasePlaylist();
    queue = [];
    isShuffled = false;
    shuffleOrder = null;
    baseOrder = null;
    orderPositions = [];
    notifyPlaybackChange();
  });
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
