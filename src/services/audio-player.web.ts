import type { PlaybackErrorEvent, Progress } from 'react-native-track-player';

import type { PlaybackSnapshot } from '@/types/playback';
import type { Song } from '@/types/music';

const unavailable = (): never => {
  throw new Error('Audio playback is only available in the Android development build.');
};

export async function initializePlayer(): Promise<void> {
  unavailable();
}

export async function getPlaybackSnapshot(): Promise<PlaybackSnapshot> {
  return unavailable();
}

export async function playQueue(_songs: Song[], _selectedIndex: number): Promise<void> {
  unavailable();
}

export async function play(): Promise<void> {
  unavailable();
}

export async function pause(): Promise<void> {
  unavailable();
}

export async function togglePlayback(): Promise<void> {
  unavailable();
}

export async function stop(): Promise<void> {
  unavailable();
}

export async function skipToNext(): Promise<void> {
  unavailable();
}

export async function skipToPrevious(): Promise<void> {
  unavailable();
}

export async function seekTo(_position: number): Promise<void> {
  unavailable();
}

export function subscribeToPlayback(
  _onChange: () => void,
  _onProgress: (progress: Progress) => void,
  _onError: (event: PlaybackErrorEvent) => void,
): () => void {
  return () => undefined;
}
