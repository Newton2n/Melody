import { createAudioPlayer, type AudioPlayer, type AudioStatus } from 'expo-audio';

import type { DeckEngine, DeckStatus } from '@/types/dj';
import type { Song } from '@/types/music';

const EMPTY_STATUS: DeckStatus = {
  isLoaded: false,
  isPlaying: false,
  isBuffering: false,
  didJustFinish: false,
  position: 0,
  duration: 0,
  error: null,
};

function extractStatusError(status: AudioStatus): string | null {
  const raw = status as AudioStatus & { error?: unknown };
  if (typeof raw.error === 'string' && raw.error.length > 0) {
    return raw.error;
  }
  if (raw.error && typeof raw.error === 'object') {
    const message = (raw.error as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) {
      return message;
    }
  }
  return null;
}

function toDeckStatus(status: AudioStatus): DeckStatus {
  return {
    isLoaded: status.isLoaded,
    isPlaying: status.playing,
    isBuffering: status.isBuffering,
    didJustFinish: status.didJustFinish,
    position: Number.isFinite(status.currentTime) ? status.currentTime : 0,
    duration: Number.isFinite(status.duration) ? status.duration : 0,
    error: extractStatusError(status),
  };
}

class ExpoAudioDeckEngine implements DeckEngine {
  private player: AudioPlayer | null;
  private listeners = new Set<(status: DeckStatus) => void>();
  private subscription: { remove: () => void } | null = null;
  private currentStatus: DeckStatus = EMPTY_STATUS;
  private currentVolume = 1;

  constructor() {
    this.player = createAudioPlayer(null, {
      updateInterval: 350,
      keepAudioSessionActive: true,
    });
    this.subscription = this.player.addListener('playbackStatusUpdate', (status) => {
      this.currentStatus = toDeckStatus(status);
      this.emit();
    });
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.currentStatus);
    }
  }

  async load(song: Song): Promise<void> {
    if (!this.player) {
      return;
    }
    this.player.pause();
    this.currentStatus = {
      ...EMPTY_STATUS,
      isBuffering: song.source === 'online',
      duration: song.duration ?? 0,
    };
    this.emit();
    this.player.volume = this.currentVolume;
    this.player.replace({
      uri: song.uri,
      name: song.title,
    });
  }

  play(): void {
    if (!this.player) {
      return;
    }
    this.player.volume = this.currentVolume;
    this.player.play();
  }

  pause(): void {
    this.player?.pause();
  }

  async seek(seconds: number): Promise<void> {
    if (!this.player) {
      return;
    }
    const target = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    await this.player.seekTo(target);
  }

  setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
    this.currentVolume = clamped;
    if (this.player) {
      this.player.volume = clamped;
    }
  }

  setRate(rate: number, shouldCorrectPitch = true): void {
    if (!this.player) {
      return;
    }
    const clamped = Math.max(0.5, Math.min(2.0, Number.isFinite(rate) ? rate : 1));
    this.player.shouldCorrectPitch = shouldCorrectPitch;
    this.player.playbackRate = clamped;
  }

  getPosition(): number {
    return this.player?.currentTime ?? this.currentStatus.position;
  }

  getDuration(): number {
    return this.player?.duration ?? this.currentStatus.duration;
  }

  subscribe(listener: (status: DeckStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.currentStatus);
    return () => {
      this.listeners.delete(listener);
    };
  }

  release(): void {
    this.subscription?.remove();
    this.subscription = null;
    this.listeners.clear();
    if (this.player) {
      try {
        this.player.pause();
        this.player.remove();
      } catch {
        // Ignore teardown errors if player was already released.
      }
      this.player = null;
    }
  }
}

export function createDeckEngine(): DeckEngine {
  return new ExpoAudioDeckEngine();
}
