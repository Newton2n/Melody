import { requireNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export interface MediaStoreAudioAsset {
  id: string;
  uri: string;
  filename: string | null;
  title: string | null;
  artist: string | null;
  album: string | null;
  duration: number | null;
  artworkUri: string | null;
  dateAdded: number | null;
}

interface MediaStoreAudioNativeModule {
  getAudioAssets(): Promise<MediaStoreAudioAsset[]>;
}

export async function getMediaStoreAudioAssets(): Promise<MediaStoreAudioAsset[]> {
  if (Platform.OS !== 'android') {
    throw new Error('MediaStore audio discovery is available only on Android.');
  }

  const module = requireNativeModule<MediaStoreAudioNativeModule>('MediaStoreAudio');
  return module.getAudioAssets();
}
