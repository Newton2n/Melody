import {
  getPermissionsAsync,
  requestPermissionsAsync,
  type PermissionResponse,
} from 'expo-media-library';

import { getMediaStoreAudioAssets } from '../../modules/media-store-audio';
import type { Song } from '@/types/music';

function normalizeTag(value: string | null): string | null {
  const tag = value?.trim();
  return tag && tag.toLocaleLowerCase() !== '<unknown>' ? tag : null;
}

export class AudioLibraryPermissionError extends Error {
  constructor(readonly canAskAgain: boolean) {
    super('Audio library permission has not been granted.');
    this.name = 'AudioLibraryPermissionError';
  }
}

let cachedSongs: Song[] | null = null;
let scanPromise: Promise<Song[]> | null = null;

export async function getAudioLibraryPermission(): Promise<PermissionResponse> {
  return getPermissionsAsync(false, ['audio']);
}

export async function requestAudioLibraryPermission(): Promise<PermissionResponse> {
  return requestPermissionsAsync(false, ['audio']);
}

async function scanAudioAssets(): Promise<Song[]> {
  const songsById = new Map<string, Song>();
  const seenUris = new Set<string>();
  let skippedAssets = 0;
  const assets = await getMediaStoreAudioAssets();

  for (const asset of assets) {
    const filename = normalizeTag(asset.filename);
    if (!asset.id || !asset.uri) {
      skippedAssets += 1;
      continue;
    }

    const title =
      normalizeTag(asset.title) ?? (filename?.replace(/\.[^.]+$/, '').trim() || null);
    if (!title) {
      skippedAssets += 1;
      continue;
    }
    const song: Song = {
      id: asset.id,
      uri: asset.uri,
      filename,
      title,
      artist: normalizeTag(asset.artist),
      album: normalizeTag(asset.album),
      albumId: asset.albumId,
      duration: asset.duration,
      artworkUri: asset.artworkUri,
      dateAdded: asset.dateAdded,
    };

    if (!songsById.has(song.id) && !seenUris.has(song.uri)) {
      songsById.set(song.id, song);
      seenUris.add(song.uri);
    } else {
      skippedAssets += 1;
    }
  }

  if (skippedAssets > 0) {
    console.warn(`Skipped ${skippedAssets} invalid or duplicate audio file(s) during scanning.`);
  }

  return [...songsById.values()];
}

export async function getMusicLibrary(forceRefresh = false): Promise<Song[]> {
  const permission = await getAudioLibraryPermission();
  if (!permission.granted) {
    throw new AudioLibraryPermissionError(permission.canAskAgain);
  }

  if (scanPromise) {
    return scanPromise;
  }
  if (!forceRefresh && cachedSongs) {
    return cachedSongs;
  }

  const pendingScan = scanAudioAssets();
  scanPromise = pendingScan;
  try {
    const songs = await pendingScan;
    cachedSongs = songs;
    return songs;
  } catch (error) {
    if (forceRefresh) {
      cachedSongs = null;
    }
    throw error;
  } finally {
    if (scanPromise === pendingScan) {
      scanPromise = null;
    }
  }
}
