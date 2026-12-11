import type { Song } from '@/types/music';

export type DeckId = 'A' | 'B';

export interface DeckStatus {
  isLoaded: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  didJustFinish: boolean;
  position: number;
  duration: number;
  error: string | null;
}

export interface DeckEngine {
  load(song: Song): Promise<void>;
  play(): void;
  pause(): void;
  seek(seconds: number): Promise<void>;
  setVolume(volume: number): void;
  setRate(rate: number, shouldCorrectPitch?: boolean): void;
  getPosition(): number;
  getDuration(): number;
  subscribe(listener: (status: DeckStatus) => void): () => void;
  release(): void;
}

export interface AutoDjQueueItem {
  queueId: string;
  song: Song;
}
