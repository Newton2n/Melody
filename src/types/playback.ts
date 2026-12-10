import type { Song } from '@/types/music';

export type PlaybackState = 'playing' | 'paused' | 'buffering';

export interface PlaybackSnapshot {
  queue: Song[];
  queueIndex: number | null;
  currentSong: Song | null;
  playbackState: PlaybackState | null;
  position: number;
  duration: number;
  buffered: number;
}

export type PlaybackStatus = 'initializing' | 'ready' | 'error' | 'unsupported';
