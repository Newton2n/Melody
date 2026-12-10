import {
  AssetField,
  MediaType,
  Query,
  getPermissionsAsync,
  requestPermissionsAsync,
  type PermissionResponse,
} from 'expo-media-library';

import type { Song } from '@/types/music';

const pageSize = 100;

export class AudioLibraryPermissionError extends Error {
  constructor(readonly canAskAgain: boolean) {
    super('Audio library permission has not been granted.');
    this.name = 'AudioLibraryPermissionError';
  }
}

export async function getAudioLibraryPermission(): Promise<PermissionResponse> {
  return getPermissionsAsync(false, ['audio']);
}

export async function requestAudioLibraryPermission(): Promise<PermissionResponse> {
  return requestPermissionsAsync(false, ['audio']);
}

export async function getMusicLibrary(): Promise<Song[]> {
  const permission = await getAudioLibraryPermission();
  if (!permission.granted) {
    throw new AudioLibraryPermissionError(permission.canAskAgain);
  }

  const songsById = new Map<string, Song>();
  const seenUris = new Set<string>();
  let offset = 0;
  let skippedAssets = 0;

  while (true) {
    const assets = await new Query()
      .eq(AssetField.MEDIA_TYPE, MediaType.AUDIO)
      .orderBy({ key: AssetField.CREATION_TIME, ascending: false })
      .limit(pageSize)
      .offset(offset)
      .exe();

    const normalized = await Promise.all(
      assets.map(async (asset): Promise<Song | null> => {
        try {
          const info = await asset.getInfo();
          const filename = info.filename.trim();
          if (!filename || !info.uri) {
            return null;
          }

          const title = filename.replace(/\.[^.]+$/, '').trim() || filename;
          return {
            id: info.id,
            uri: info.uri,
            filename,
            title,
            artist: null,
            album: null,
            duration: info.duration,
            artworkUri: null,
            dateAdded: info.creationTime,
          };
        } catch {
          skippedAssets += 1;
          return null;
        }
      }),
    );

    for (const song of normalized) {
      if (song && !songsById.has(song.id) && !seenUris.has(song.uri)) {
        songsById.set(song.id, song);
        seenUris.add(song.uri);
      }
    }

    if (assets.length < pageSize) {
      break;
    }
    offset += assets.length;
  }

  if (skippedAssets > 0) {
    console.warn(`Skipped ${skippedAssets} audio file(s) that became inaccessible during scanning.`);
  }

  return [...songsById.values()].sort(
    (first, second) => (second.dateAdded ?? 0) - (first.dateAdded ?? 0),
  );
}
