import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { RepeatMode } from '@/types/playback';
import type { SongSortMode } from '@/utils/sort-songs';

/** The minimal playback state needed to resume a session. */
export interface PlaybackResumePoint {
  /** Id of the song that was playing or paused. */
  songId: string;
  /** Playback position in seconds. */
  position: number;
  /** Queue stored as song ids only. */
  queueIds: string[];
  /** Index of the song inside `queueIds`. */
  queueIndex: number;
  shuffled: boolean;
  repeatMode: RepeatMode;
}

export interface LastPlayedData extends PlaybackResumePoint {
  /** The Home sort/filter that was active. */
  filter: SongSortMode;
}

const FILE_NAME = 'melody-last-played.json';
/** Position-only writes are limited to one every five seconds. */
const POSITION_SAVE_INTERVAL_MS = 5000;
const SORT_MODES: SongSortMode[] = ['shuffle', 'nameAsc', 'nameDesc', 'newest', 'oldest'];
const REPEAT_MODES: RepeatMode[] = ['none', 'single', 'all'];

let resumeFile: File | null = null;
let homeFilter: SongSortMode = 'newest';
let lastData: LastPlayedData | null = null;
let lastWriteAt = 0;
// Incremented on every save so a slow startup read cannot overwrite newer state.
let saveVersion = 0;
let writeChain: Promise<void> = Promise.resolve();

function getResumeFile(): File | null {
  if (Platform.OS === 'web') {
    return null;
  }
  if (!resumeFile) {
    try {
      resumeFile = new File(Paths.document, FILE_NAME);
    } catch (error) {
      // Storage problems must never break playback.
      console.warn('Could not open the last played storage file.', error);
      return null;
    }
  }
  return resumeFile;
}

function isSortMode(value: unknown): value is SongSortMode {
  return SORT_MODES.includes(value as SongSortMode);
}

function isRepeatMode(value: unknown): value is RepeatMode {
  return REPEAT_MODES.includes(value as RepeatMode);
}

function normalize(value: unknown): LastPlayedData | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const raw = value as Record<string, unknown>;
  if (typeof raw.songId !== 'string' || raw.songId.length === 0) {
    return null;
  }
  if (typeof raw.position !== 'number' || !Number.isFinite(raw.position) || raw.position < 0) {
    return null;
  }
  if (!Array.isArray(raw.queueIds) || raw.queueIds.length === 0) {
    return null;
  }
  const queueIds = raw.queueIds.filter(
    (id): id is string => typeof id === 'string' && id.length > 0,
  );
  if (queueIds.length === 0) {
    return null;
  }
  if (
    typeof raw.queueIndex !== 'number' ||
    !Number.isInteger(raw.queueIndex) ||
    raw.queueIndex < 0 ||
    raw.queueIndex >= queueIds.length
  ) {
    return null;
  }
  if (queueIds[raw.queueIndex] !== raw.songId) {
    // Inconsistent data: the index must point at the saved song.
    return null;
  }

  return {
    songId: raw.songId,
    position: raw.position,
    queueIds,
    queueIndex: raw.queueIndex,
    shuffled: raw.shuffled === true,
    repeatMode: isRepeatMode(raw.repeatMode) ? raw.repeatMode : 'none',
    filter: isSortMode(raw.filter) ? raw.filter : 'newest',
  };
}

/** Reads the saved resume point. Corrupt or legacy data resolves to null. */
export async function readLastPlayed(): Promise<LastPlayedData | null> {
  const file = getResumeFile();
  if (!file) {
    return null;
  }

  const version = saveVersion;
  try {
    if (!file.exists) {
      return null;
    }
    const data = normalize(JSON.parse(await file.text()));
    if (version !== saveVersion) {
      // Playback started while the file was being read; that newer state wins.
      return null;
    }
    if (data) {
      homeFilter = data.filter;
      lastData = data;
    }
    return data;
  } catch {
    return null;
  }
}

/** The Home filter used by the next save. */
export function setHomeFilter(filter: SongSortMode): void {
  if (homeFilter === filter) {
    return;
  }
  homeFilter = filter;
  saveVersion += 1;

  if (lastData) {
    const updated = { ...lastData, filter };
    lastData = updated;
    enqueueWrite(updated);
  }
}

/**
 * Saves the resume point with a fire-and-forget write. Position-only updates
 * are throttled; structural changes pass `force`. Never blocks the caller.
 */
export function saveLastPlayed(point: PlaybackResumePoint, force = false): void {
  const now = Date.now();
  if (!force && now - lastWriteAt < POSITION_SAVE_INTERVAL_MS) {
    return;
  }
  lastWriteAt = now;
  saveVersion += 1;
  const data: LastPlayedData = { ...point, filter: homeFilter };
  lastData = data;
  enqueueWrite(data);
}

function enqueueWrite(data: LastPlayedData): void {
  const file = getResumeFile();
  if (!file) {
    return;
  }

  const json = JSON.stringify(data);
  writeChain = writeChain
    .then(() => file.write(json))
    .catch((error: unknown) => {
      console.warn('Could not save the last played song.', error);
    });
}
