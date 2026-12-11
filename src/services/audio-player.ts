import {
  createAudioPlayer,
  createAudioPlaylist,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioMetadata,
  type AudioPlayer,
  type AudioPlaylist,
  type AudioPlaylistLoopMode,
  type AudioPlaylistStatus,
  type AudioStatus,
} from 'expo-audio';
import { PermissionsAndroid, Platform } from 'react-native';

import {
  getCachedAlbumArtwork,
  hasResolvedAlbumArtwork,
  requestAlbumArtwork,
  subscribeToAlbumArtwork,
} from '@/services/album-artwork';
import {
  readLastPlayed,
  saveLastPlayed,
  type LastPlayedData,
  type PlaybackResumePoint,
} from '@/services/last-played';
import type { PlaybackSnapshot } from '@/types/playback';
import type { Song } from '@/types/music';

const lockScreenOptions = {
  showNextTrack: true,
  showPreviousTrack: true,
};

let playlist: AudioPlaylist | null = null;
let restoredPlayer: AudioPlayer | null = null;
let restoredPlayerSubscription: { remove: () => void } | null = null;
let restoredLoadTimeout: ReturnType<typeof setTimeout> | null = null;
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
// A warmed-up playlist exists before the first play; the store stays empty
// until playback actually starts so no song appears selected on launch.
let playbackStarted = false;
interface RestoredSession {
  queue: Song[];
  queueIndex: number;
  position: number;
}

// The last session restored from storage. It is preloaded into the single
// native player after the first render, paused, so the first Play is instant.
let restored: RestoredSession | null = null;
// A play press that arrived while the preloaded player was still loading. It is
// cleared as soon as playback starts (or the start fails).
let pendingPlay = false;
// True once the paused restored player has loaded and seeked to its saved spot.
let restoredReady = false;
let restoreAttempted = false;
let lastPersistAt = 0;
const POSITION_PERSIST_INTERVAL_MS = 5000;
const PRELOAD_TIMEOUT_MS = 5000;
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

function releaseRestoredPlayer(): void {
  const player = restoredPlayer;
  restoredPlayer = null;
  restoredReady = false;
  pendingPlay = false;
  restoredPlayerSubscription?.remove();
  restoredPlayerSubscription = null;
  if (restoredLoadTimeout) {
    clearTimeout(restoredLoadTimeout);
    restoredLoadTimeout = null;
  }
  if (player) {
    player.pause();
    player.clearLockScreenControls();
    player.remove();
  }
}

function reportRestoredLoadFailure(player: AudioPlayer, requestId: number): void {
  if (restoredPlayer !== player || requestId !== loadRequestId) {
    return;
  }
  releaseRestoredPlayer();
  pendingPlay = false;
  playbackIntent = false;
  notifyPlaybackChange();
}

function listenForRestoredLoad(player: AudioPlayer, requestId: number): void {
  let seekStarted = false;
  const handleStatus = (status: AudioStatus) => {
    if (restoredPlayer !== player || requestId !== loadRequestId) {
      return;
    }

    if (status.didJustFinish && playbackStarted) {
      if (repeatMode === 'single') {
        playbackIntent = true;
        player.seekTo(0).then(() => {
          if (restoredPlayer === player && playbackIntent) {
            player.play();
          }
        });
      } else {
        const nextIndex = restoredNextIndex();
        if (nextIndex === null) {
          void stopAndRelease();
        } else {
          pendingPlay = true;
          playbackIntent = true;
          void skipToNext();
        }
      }
    }

    if (status.isLoaded && !seekStarted) {
      seekStarted = true;
      if (restoredLoadTimeout) {
        clearTimeout(restoredLoadTimeout);
        restoredLoadTimeout = null;
      }
      const position = restored?.position ?? 0;
      void player.seekTo(position).then(() => {
        if (restoredPlayer !== player || requestId !== loadRequestId) {
          return;
        }
        restoredReady = true;
        if (pendingPlay) {
          beginRestoredPlayback(player);
        } else {
          notifyPlaybackChange();
        }
      });
    } else if (!status.isLoaded) {
      seekStarted = false;
    }

    if (playbackStarted) {
      playbackIntent = status.playing || status.isBuffering;
    }
    playbackListeners.forEach((listener) => listener.onChange());
  };
  restoredPlayerSubscription = player.addListener('playbackStatusUpdate', handleStatus);
  if (player.isLoaded) {
    handleStatus(player.currentStatus);
  }
}

function loadRestoredTrack(): AudioPlayer | null {
  const entry = restored;
  if (playlist || !entry || !entry.queue[entry.queueIndex]) {
    return null;
  }

  if (!restoredPlayer) {
    restoredPlayer = createAudioPlayer(null, { updateInterval: 500 });
  }

  const player = restoredPlayer;
  const requestId = ++loadRequestId;
  if (restoredLoadTimeout) {
    clearTimeout(restoredLoadTimeout);
    restoredLoadTimeout = null;
  }
  restoredReady = false;
  listenForRestoredLoad(player, requestId);
  player.replace({
    uri: entry.queue[entry.queueIndex].uri,
    name: entry.queue[entry.queueIndex].title,
  });
  restoredLoadTimeout = setTimeout(
    () => reportRestoredLoadFailure(player, requestId),
    PRELOAD_TIMEOUT_MS,
  );
  return player;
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
  persistLastPlayed();
  playbackListeners.forEach((listener) => listener.onChange());
}

function resumePointFromPlaylist(): PlaybackResumePoint | null {
  const player = playlist;
  if (!player || !playbackStarted || queue.length === 0) {
    return null;
  }

  const index = player.currentIndex;
  if (index < 0 || index >= queue.length) {
    return null;
  }

  const position = player.currentStatus.currentTime;
  return {
    songId: queue[index].id,
    position: Number.isFinite(position) && position > 0 ? position : 0,
    queueIds: queue.map((song) => song.id),
    queueIndex: index,
    shuffled: isShuffled,
    repeatMode,
  };
}

function resumePointFromRestored(): PlaybackResumePoint | null {
  if (!restored || restored.queue.length === 0) {
    return null;
  }
  const song = restored.queue[restored.queueIndex];
  if (!song) {
    return null;
  }

  return {
    songId: song.id,
    position:
      playbackStarted && restoredReady && restoredPlayer
        ? restoredPlayer.currentTime
        : restored.position,
    queueIds: restored.queue.map((queuedSong) => queuedSong.id),
    queueIndex: restored.queueIndex,
    shuffled: isShuffled,
    repeatMode,
  };
}

function persistLastPlayed(force = false, positionOverride?: number): void {
  if (!force) {
    // Position-only updates are checkpointed at most once every five seconds.
    const now = Date.now();
    if (now - lastPersistAt < POSITION_PERSIST_INTERVAL_MS) {
      return;
    }
    lastPersistAt = now;
  } else {
    lastPersistAt = Date.now();
  }

  const point = resumePointFromPlaylist() ?? resumePointFromRestored();
  if (point) {
    if (positionOverride !== undefined) {
      point.position = positionOverride;
    }
    saveLastPlayed(point, force);
  }
}

/** Saves immediately; used when the app leaves the foreground. */
export function saveLastPlayedNow(): void {
  persistLastPlayed(true);
}

/** True when a restored (paused) session has not been materialized yet. */
function hasRestoredSession(): boolean {
  return restored !== null && (!playlist || !playbackStarted);
}

/**
 * A restored session is UI-only (no native player), so the idle auto-release
 * timer does not apply to it.
 */
export function isRestoredSession(): boolean {
  return hasRestoredSession();
}

function applyPlaybackStatus(status: AudioPlaylistStatus): void {
  // While buffering the native status keeps reporting the intended play state,
  // so only settle the intent when the player is clearly playing or paused.
  if (status.playing && !status.isBuffering) {
    playbackIntent = true;
  } else if (!status.playing && !status.isBuffering) {
    if (playbackIntent) {
      // A pause (including one from the notification) is a checkpoint.
      persistLastPlayed(true);
    }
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
      // The queue ended naturally with repeat off: fully stop and release so
      // the media notification and native player do not linger.
      if (
        status.didJustFinish &&
        repeatMode === 'none' &&
        nextQueueIndex(status.currentIndex) === null
      ) {
        void stopAndRelease();
        return;
      }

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

      // Preloading a restored track also moves the native index; that is not a
      // playback checkpoint and must not overwrite the saved resume position.
      if (playbackStarted) {
        persistLastPlayed(true, 0);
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
  releaseRestoredPlayer();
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
  restoredReady = false;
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

  if (restored) {
    const restoredSong = restored.queue[restored.queueIndex] ?? null;
    const status = restoredPlayer?.currentStatus;
    return {
      queue: restored.queue,
      queueOrder: null,
      queueIndex: restoredSong ? restored.queueIndex : null,
      currentSong: restoredSong,
      playbackState: restoredSong
        ? pendingPlay
          ? 'playing'
          : playbackStarted && status?.isBuffering
            ? 'buffering'
            : playbackStarted && status?.playing
              ? 'playing'
              : 'paused'
        : null,
      position: restoredSong
        ? playbackStarted && restoredReady && restoredPlayer
          ? restoredPlayer.currentTime
          : restored.position
        : 0,
      duration: restoredPlayer?.duration || restoredSong?.duration || 0,
      buffered: 0,
      isShuffled,
      repeatMode,
      canSkipNext:
        repeatMode === 'all' || restored.queueIndex < restored.queue.length - 1,
    };
  }

  if (!playlist || !playbackStarted) {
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
    queueIndex === null
      ? null
      : pendingPlay
        ? 'playing'
        : status.isBuffering
          ? 'buffering'
          : status.playing
            ? 'playing'
          : 'paused';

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

    // A fresh selection supersedes any restored session.
    restored = null;
    releaseRestoredPlayer();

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
    playbackStarted = true;
    expectedTrackIndex = queueIndex !== player.currentIndex ? queueIndex : null;
    player.skipTo(queueIndex);
    player.play();
    // Notification/lock-screen setup happens after the audio has been asked to
    // start so it can never delay the first sound.
    activateLockScreen(player, queueIndex);
    persistLastPlayed(true);
    notifyPlaybackChange();
  });
}

/**
 * Builds the native playlist ahead of the first tap. Creating 900+ media items
 * is the slowest part of starting playback, so it runs in the background once
 * the library is known instead of on the tap. Never starts playback.
 */
export async function warmUpPlayer(songs: Song[]): Promise<void> {
  if (songs.length === 0) {
    return;
  }

  await initializePlayer();
  await enqueue(() => {
    // Keep the single-player rule: never create a playlist beside a restored player.
    if (playlist || restoredPlayer || restored) {
      return;
    }

    queue = songs;
    validatedQueues.add(songs);
    playbackStarted = false;
    resetOrderState(undefined, 0);
    playlist = createPlaylist(songs);
    notifyPlaybackChange();
  });
}

function beginRestoredPlayback(player: AudioPlayer): void {
  if (!restored || !restoredReady || restoredPlayer !== player) {
    return;
  }

  player.play();
  pendingPlay = false;
  playbackStarted = true;
  playbackIntent = true;
  const song = restored.queue[restored.queueIndex];
  if (song) {
    const artworkUri = song.artworkUri ?? getCachedAlbumArtwork(song.albumId);
    player.setActiveForLockScreen(
      true,
      getLockScreenMetadata(artworkUri ? { ...song, artworkUri } : song),
      lockScreenOptions,
    );
  }
  persistLastPlayed(true);
  notifyPlaybackChange();
}

function requestRestoredPlayback(): void {
  if (!restored || pendingPlay) {
    return;
  }

  const player = restoredPlayer ?? loadRestoredTrack();
  if (!player) {
    return;
  }
  if (!restoredReady || !player.isLoaded) {
    playbackStarted = true;
    playbackIntent = true;
    pendingPlay = true;
    playbackListeners.forEach((listener) => listener.onChange());
    return;
  }
  beginRestoredPlayback(player);
}

function replaceRestoredTrack(index: number): void {
  if (!restored || !restored.queue[index]) {
    return;
  }
  const player = restoredPlayer;
  const shouldResume = playbackStarted && (pendingPlay || player?.playing === true);
  restored.queueIndex = index;
  restored.position = 0;
  if (player) {
    player.pause();
    pendingPlay = shouldResume;
    playbackIntent = shouldResume;
    loadRestoredTrack();
  }
  persistLastPlayed(true, 0);
  notifyPlaybackChange();
}

/**
 * Preloads the restored song into the single native player, paused, without
 * starting playback or the foreground service. Runs after the first render so
 * the first Play press only has to call `play()`.
 */
export async function preloadRestoredPlayback(): Promise<void> {
  const requestId = loadRequestId;
  await initializePlayer();
  if (
    requestId !== loadRequestId ||
    !restored ||
    restored.queue.length === 0 ||
    playbackStarted ||
    restoredReady ||
    restoredPlayer
  ) {
    return;
  }
  loadRestoredTrack();
}

/**
 * Restores the last session into the paused snapshot. Returns true when a
 * session was restored.
 */
export async function restoreLastPlayed(
  library: Song[],
  savedData?: LastPlayedData | null,
): Promise<boolean> {
  if (restoreAttempted) {
    return false;
  }
  restoreAttempted = true;

  if (library.length === 0 || playbackStarted || playlist || restoredPlayer || queue.length > 0) {
    return false;
  }

  let saved = savedData;
  if (saved === undefined) {
    try {
      saved = await readLastPlayed();
    } catch {
      saved = null;
    }
  }
  if (!saved) {
    return false;
  }
  // A tap may have started playback while the storage read was in flight.
  if (playbackStarted || playlist || restoredPlayer || queue.length > 0) {
    return false;
  }

  const songsById = new Map(library.map((song) => [song.id, song]));
  const rebuilt: Song[] = [];
  // Saved queue slots mapped to their index in the rebuilt queue, or -1.
  const rebuiltIndices: number[] = [];
  for (const id of saved.queueIds) {
    const song = songsById.get(id);
    if (!song) {
      rebuiltIndices.push(-1);
      continue;
    }
    rebuiltIndices.push(rebuilt.length);
    rebuilt.push(song);
  }
  if (rebuilt.length === 0) {
    return false;
  }

  // Locate the saved song; if its file is gone, fall back to the next valid
  // song in the saved queue order.
  let savedSlot = -1;
  for (let slot = saved.queueIndex; slot < rebuiltIndices.length; slot += 1) {
    if (rebuiltIndices[slot] >= 0) {
      savedSlot = slot;
      break;
    }
  }
  if (savedSlot < 0) {
    savedSlot = rebuiltIndices.findIndex((index) => index >= 0);
  }
  if (savedSlot < 0) {
    return false;
  }

  const queueIndex = rebuiltIndices[savedSlot];
  const song = rebuilt[queueIndex];
  isShuffled = saved.shuffled;
  repeatMode = saved.repeatMode;
  restored = {
    queue: rebuilt,
    queueIndex,
    position: savedSlot === saved.queueIndex ? clampResumePosition(saved.position, song) : 0,
  };
  queue = rebuilt;
  resetOrderState({ shuffled: isShuffled }, queueIndex);
  notifyPlaybackChange();
  return true;
}

function clampResumePosition(position: number, song: Song): number {
  if (!Number.isFinite(position) || position <= 0) {
    return 0;
  }
  const duration = song.duration ?? 0;
  if (duration > 0 && position >= duration - 1) {
    // Never resume at the very end of a track.
    return 0;
  }
  return position;
}

async function startRestoredPlayback(): Promise<boolean> {
  const entry = restored;
  if (!entry || entry.queue.length === 0) {
    return false;
  }
  restored = null;

  // Keep the single-player rule: drop any pre-warmed playlist before creating
  // the one that matches the restored queue.
  releasePlaylist();
  queue = entry.queue;
  validatedQueues.add(entry.queue);
  resetOrderState({ shuffled: isShuffled }, entry.queueIndex);
  const player = createPlaylist(entry.queue);
  playlist = player;

  playbackIntent = true;
  playbackStarted = true;
  expectedTrackIndex = entry.queueIndex !== player.currentIndex ? entry.queueIndex : null;
  player.skipTo(entry.queueIndex);
  if (entry.position > 0) {
    await player.seekTo(entry.position);
  }
  player.play();
  // Notification/lock-screen setup happens after the audio has been asked to
  // start so it can never delay the first sound.
  activateLockScreen(player, entry.queueIndex);
  persistLastPlayed(true);
  notifyPlaybackChange();
  return true;
}

function restoredNextIndex(): number | null {
  if (!restored) {
    return null;
  }
  return nextQueueIndex(restored.queueIndex);
}

function restoredPreviousIndex(): number | null {
  if (!restored) {
    return null;
  }
  return previousQueueIndex(restored.queueIndex);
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
  if (restored) {
    requestRestoredPlayback();
    return;
  }
  const activePlayer = playlist;
  if (activePlayer) {
    activePlayer.play();
    playbackIntent = true;
    activateLockScreen(activePlayer);
    persistLastPlayed(true);
    notifyPlaybackChange();
    return;
  }
  await initializePlayer();
  await enqueue(async () => {
    if (queue.length === 0) {
      throw new Error('Choose a song from your library before starting playback.');
    }
    const player = playlist;
    if (!player) {
      throw new Error('The audio playlist is unavailable.');
    }
    player.play();
    playbackIntent = true;
    activateLockScreen(player);
    persistLastPlayed(true);
    notifyPlaybackChange();
  });
}

export async function pause(): Promise<void> {
  if (restored) {
    pendingPlay = false;
    playbackIntent = false;
    restoredPlayer?.pause();
    persistLastPlayed(true);
    notifyPlaybackChange();
    return;
  }
  await initializePlayer();
  await enqueue(() => {
    playbackIntent = false;
    playlist?.pause();
    persistLastPlayed(true);
    notifyPlaybackChange();
  });
}

export async function togglePlayback(): Promise<void> {
  if (restored) {
    if (pendingPlay) {
      return;
    }
    const activeRestoredPlayer = restoredPlayer;
    if (
      playbackStarted &&
      (activeRestoredPlayer?.playing || activeRestoredPlayer?.isBuffering)
    ) {
      pendingPlay = false;
      playbackIntent = false;
      activeRestoredPlayer?.pause();
      persistLastPlayed(true);
      notifyPlaybackChange();
    } else {
      requestRestoredPlayback();
    }
    return;
  }

  const activePlayer = playlist;
  if (activePlayer) {
    if (pendingPlay) {
      return;
    }
    if (activePlayer.playing || activePlayer.isBuffering) {
      playbackIntent = false;
      activePlayer.pause();
      persistLastPlayed(true);
    } else {
      activePlayer.play();
      playbackIntent = true;
      activateLockScreen(activePlayer);
    }
    notifyPlaybackChange();
    return;
  }

  await initializePlayer();
  await enqueue(async () => {
    const player = playlist;
    if (!player) {
      throw new Error('Choose a song from your library before starting playback.');
    }

    if (playbackIntent) {
      playbackIntent = false;
      player.pause();
      persistLastPlayed(true);
    } else {
      player.play();
      playbackIntent = true;
      activateLockScreen(player);
    }
    notifyPlaybackChange();
  });
}

export async function stop(): Promise<void> {
  if (restored) {
    pendingPlay = false;
    playbackIntent = false;
    restoredPlayer?.pause();
    restored.position = 0;
    await restoredPlayer?.seekTo(0);
    restoredPlayer?.clearLockScreenControls();
    persistLastPlayed(true, 0);
    notifyPlaybackChange();
    return;
  }
  await initializePlayer();
  await enqueue(async () => {
    const player = playlist;
    if (!player) {
      return;
    }
    playbackIntent = false;
    player.pause();
    persistLastPlayed(true);
    await player.seekTo(0);
    player.clearLockScreenControls();
    notifyPlaybackChange();
  });
}

export async function skipToNext(): Promise<void> {
  await initializePlayer();
  await enqueue(async () => {
    if (restored) {
      const targetIndex = restoredNextIndex();
      if (targetIndex === null) {
        return;
      }
      replaceRestoredTrack(targetIndex);
      return;
    }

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
    persistLastPlayed(true);
    notifyPlaybackChange();
  });
}

export async function skipToPrevious(): Promise<void> {
  await initializePlayer();
  await enqueue(async () => {
    if (restored) {
      const targetIndex = restoredPreviousIndex();
      if (targetIndex === null) {
        return;
      }
      replaceRestoredTrack(targetIndex);
      return;
    }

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
    persistLastPlayed(true);
    notifyPlaybackChange();
  });
}

export async function toggleShuffle(): Promise<void> {
  await initializePlayer();
  await enqueue(() => {
    if (!playlist && restored) {
      isShuffled = !isShuffled;
      resetOrderState({ shuffled: isShuffled }, restored.queueIndex);
      persistLastPlayed(true);
      notifyPlaybackChange();
      return;
    }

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
    persistLastPlayed(true);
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
    persistLastPlayed(true);
    notifyPlaybackChange();
  });
}

export async function seekTo(position: number): Promise<void> {
  await initializePlayer();
  if (!Number.isFinite(position) || position < 0) {
    throw new RangeError('Seek position must be a non-negative number of seconds.');
  }
  await enqueue(async () => {
    if (!playlist && restored) {
      const song = restored.queue[restored.queueIndex];
      const duration = song?.duration ?? 0;
      restored.position = duration > 0 ? Math.min(position, duration) : position;
      if (restoredPlayer?.isLoaded) {
        await restoredPlayer.seekTo(restored.position);
      }
      persistLastPlayed(true, restored.position);
      notifyPlaybackChange();
      return;
    }
    if (!playlist) {
      throw new Error('There is no song to seek.');
    }
    await playlist.seekTo(position);
  });
}

/**
 * Stops the song, removes the media notification and fully releases the native
 * player so it can be freed from memory. The last song is then preloaded paused
 * so a later Play can start without loading it again. Safe to call more than once.
 */
export async function stopAndRelease(): Promise<void> {
  // Invalidate any in-flight load so a stale request cannot recreate the
  // player after it has been released.
  loadRequestId += 1;
  await enqueue(async () => {
    const player = playlist;
    const lastPlayed = resumePointFromPlaylist() ?? resumePointFromRestored();
    const lastQueue = playlist ? queue : restored?.queue;
    const lastIndex = playlist ? player?.currentIndex : restored?.queueIndex;
    const lastPosition = lastPlayed?.position ?? restored?.position ?? 0;

    persistLastPlayed(true);
    playbackIntent = false;
    playbackStarted = false;
    pendingPlay = false;

    if (player) {
      player.pause();
      player.setActiveForLockScreen(false);
      releasePlaylist();
    }
    releaseRestoredPlayer();

    restored =
      lastQueue && lastIndex !== undefined && lastIndex >= 0 && lastIndex < lastQueue.length
        ? {
            queue: lastQueue,
            queueIndex: lastIndex,
            position: clampResumePosition(lastPosition, lastQueue[lastIndex]),
          }
        : null;
    queue = restored?.queue ?? [];
    notifyPlaybackChange();
  });
  if (restored) {
    void preloadRestoredPlayback().catch((preloadError: unknown) => {
      console.warn('Could not preload the stopped track.', preloadError);
    });
  }
}

/**
 * Stops the song and fully releases the native player. Used when the playback
 * provider unmounts so no sound or listeners survive the app session.
 */
export async function releasePlayback(): Promise<void> {
  loadRequestId += 1;
  await enqueue(() => {
    releasePlaylist();
    releaseRestoredPlayer();
    restored = null;
    pendingPlay = false;
    playbackStarted = false;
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
