import type { State } from 'react-native-track-player';

import type { Song } from '@/types/music';

export interface PlaybackSnapshot {
  queue: Song[];
  queueIndex: number | null;
  currentSong: Song | null;
  playbackState: State | null;
  position: number;
  duration: number;
  buffered: number;
}

export type PlaybackStatus = 'initializing' | 'ready' | 'error' | 'unsupported';
