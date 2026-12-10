import { requireNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export interface MediaStoreAudioAsset {
  id: string;
  uri: string;
  filename: string | null;
  title: string | null;
  artist: string | null;
  album: string | null;
  albumId: string | null;
  duration: number | null;
  artworkUri: string | null;
  dateAdded: number | null;
}

interface MediaStoreAudioNativeModule {
  getAudioAssets(): Promise<MediaStoreAudioAsset[]>;
  getAlbumArtwork(albumIds: string[]): Promise<Record<string, string>>;
}

function getNativeModule(): MediaStoreAudioNativeModule {
  try {
    return requireNativeModule<MediaStoreAudioNativeModule>('MediaStoreAudio');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('Cannot find native module') && message.includes('MediaStoreAudio')) {
      throw new Error(
        `${message}. MediaStoreAudio is compiled native code and is missing from this installed Android app. Expo Go and older app binaries cannot load it; rebuild and install with "npm run android". A JavaScript reload is not sufficient.`,
      );
    }
    throw error;
  }
}

export async function getMediaStoreAudioAssets(): Promise<MediaStoreAudioAsset[]> {
  if (Platform.OS !== 'android') {
    throw new Error('MediaStore audio discovery is available only on Android.');
  }

  return getNativeModule().getAudioAssets();
}

export async function getMediaStoreAlbumArtwork(
  albumIds: string[],
): Promise<Record<string, string>> {
  if (Platform.OS !== 'android' || albumIds.length === 0) {
    return {};
  }

  return getNativeModule().getAlbumArtwork(albumIds);
}
