import TrackPlayer, {
  AndroidAudioContentType,
  AppKilledPlaybackBehavior,
  Capability,
  Event,
  State,
  type PlaybackErrorEvent,
  type Progress,
  type Track,
} from 'react-native-track-player';

import type { PlaybackSnapshot } from '@/types/playback';
import type { Song } from '@/types/music';

let initialization: Promise<void> | null = null;

export function initializePlayer(): Promise<void> {
  if (!initialization) {
    initialization = (async () => {
      await TrackPlayer.setupPlayer({
        androidAudioContentType: AndroidAudioContentType.Music,
        autoHandleInterruptions: true,
      });
      await TrackPlayer.updateOptions({
        android: {
          appKilledPlaybackBehavior: AppKilledPlaybackBehavior.ContinuePlayback,
        },
        capabilities: [
          Capability.Play,
          Capability.Pause,
          Capability.Stop,
          Capability.SeekTo,
          Capability.SkipToNext,
          Capability.SkipToPrevious,
        ],
        compactCapabilities: [
          Capability.Play,
          Capability.Pause,
          Capability.SkipToNext,
        ],
        progressUpdateEventInterval: 1,
      });
    })();
  }

  return initialization;
}

function songToTrack(song: Song): Track {
  return {
    id: song.id,
    url: song.uri,
    title: song.title,
    artist: song.artist ?? undefined,
    album: song.album ?? undefined,
    duration: song.duration ?? undefined,
    artwork: song.artworkUri ?? undefined,
    filename: song.filename,
    dateAdded: song.dateAdded ?? undefined,
  };
}

function trackToSong(track: Track | undefined): Song | null {
  if (!track) {
    return null;
  }

  const id = typeof track.id === 'string' ? track.id : track.url;
  const filename = typeof track.filename === 'string' ? track.filename : track.title ?? id;
  return {
    id,
    uri: track.url,
    filename,
    title: track.title ?? filename.replace(/\.[^.]+$/, ''),
    artist: track.artist ?? null,
    album: track.album ?? null,
    duration: typeof track.duration === 'number' ? track.duration : null,
    artworkUri: track.artwork ?? null,
    dateAdded: typeof track.dateAdded === 'number' ? track.dateAdded : null,
  };
}

export async function getPlaybackSnapshot(): Promise<PlaybackSnapshot> {
  await initializePlayer();

  const [tracks, queueIndex, activeTrack, playback] = await Promise.all([
    TrackPlayer.getQueue(),
    TrackPlayer.getActiveTrackIndex(),
    TrackPlayer.getActiveTrack(),
    TrackPlayer.getPlaybackState(),
  ]);
  const progress: Progress | null = activeTrack ? await TrackPlayer.getProgress() : null;

  return {
    queue: tracks.map((track) => trackToSong(track)).filter((song): song is Song => song !== null),
    queueIndex: queueIndex ?? null,
    currentSong: trackToSong(activeTrack),
    playbackState: playback.state,
    position: progress?.position ?? 0,
    duration: progress?.duration ?? activeTrack?.duration ?? 0,
    buffered: progress?.buffered ?? 0,
  };
}

export async function playQueue(songs: Song[], selectedIndex: number): Promise<void> {
  await initializePlayer();
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= songs.length) {
    throw new RangeError('Select a song from the current library before starting playback.');
  }

  const selectedId = songs[selectedIndex].id;
  const uniqueSongs = [...new Map(songs.map((song) => [song.id, song])).values()];
  const queueIndex = uniqueSongs.findIndex((song) => song.id === selectedId);
  if (queueIndex < 0) {
    throw new Error('The selected song is no longer available in the playback queue.');
  }

  await TrackPlayer.setQueue(uniqueSongs.map(songToTrack));
  if (queueIndex > 0) {
    await TrackPlayer.skip(queueIndex);
  }
  await TrackPlayer.play();
}

export async function play(): Promise<void> {
  await initializePlayer();
  await TrackPlayer.play();
}

export async function pause(): Promise<void> {
  await initializePlayer();
  await TrackPlayer.pause();
}

export async function togglePlayback(): Promise<void> {
  await initializePlayer();
  const { state } = await TrackPlayer.getPlaybackState();
  if (state === State.Playing || state === State.Buffering) {
    await TrackPlayer.pause();
  } else {
    await TrackPlayer.play();
  }
}

export async function stop(): Promise<void> {
  await initializePlayer();
  await TrackPlayer.stop();
}

export async function skipToNext(): Promise<void> {
  await initializePlayer();
  const [index, queue] = await Promise.all([
    TrackPlayer.getActiveTrackIndex(),
    TrackPlayer.getQueue(),
  ]);
  if (index !== undefined && index < queue.length - 1) {
    await TrackPlayer.skipToNext();
  }
}

export async function skipToPrevious(): Promise<void> {
  await initializePlayer();
  const [index, progress] = await Promise.all([
    TrackPlayer.getActiveTrackIndex(),
    TrackPlayer.getProgress(),
  ]);
  if (progress.position > 3 || index === 0) {
    await TrackPlayer.seekTo(0);
  } else if (index !== undefined && index > 0) {
    await TrackPlayer.skipToPrevious();
  }
}

export async function seekTo(position: number): Promise<void> {
  await initializePlayer();
  if (!Number.isFinite(position) || position < 0) {
    throw new RangeError('Seek position must be a non-negative number of seconds.');
  }
  await TrackPlayer.seekTo(position);
}

export function subscribeToPlayback(
  onChange: () => void,
  onProgress: (progress: Progress) => void,
  onError: (event: PlaybackErrorEvent) => void,
): () => void {
  const subscriptions = [
    TrackPlayer.addEventListener(Event.PlaybackState, onChange),
    TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, onChange),
    TrackPlayer.addEventListener(Event.PlaybackQueueEnded, onChange),
    TrackPlayer.addEventListener(Event.PlaybackProgressUpdated, onProgress),
    TrackPlayer.addEventListener(Event.PlaybackError, onError),
  ];

  return () => subscriptions.forEach((subscription) => subscription.remove());
}
