import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import {
  AudioLibraryPermissionError,
  getAudioLibraryPermission,
  getMusicLibrary,
  requestAudioLibraryPermission,
} from '@/services/music-library';
import type { Song } from '@/types/music';

export type LibraryStatus = 'loading' | 'ready' | 'denied' | 'error' | 'unsupported';

interface MusicLibraryState {
  songs: Song[];
  status: LibraryStatus;
  error: string | null;
  canAskAgain: boolean;
}

export function useMusicLibrary() {
  const [library, setLibrary] = useState<MusicLibraryState>({
    songs: [],
    status: 'loading',
    error: null,
    canAskAgain: true,
  });

  const loadLibrary = useCallback(async (requestPermission = false) => {
    if (Platform.OS !== 'android') {
      setLibrary((current) => ({ ...current, status: 'unsupported', error: null }));
      return;
    }

    setLibrary((current) => ({ ...current, status: 'loading', error: null }));
    try {
      let permission = await getAudioLibraryPermission();
      if (!permission.granted && requestPermission) {
        permission = await requestAudioLibraryPermission();
      }

      if (!permission.granted) {
        setLibrary((current) => ({
          ...current,
          status: 'denied',
          canAskAgain: permission.canAskAgain,
        }));
        return;
      }

      const songs = await getMusicLibrary();
      setLibrary({
        songs,
        status: 'ready',
        error: null,
        canAskAgain: permission.canAskAgain,
      });
    } catch (error) {
      if (error instanceof AudioLibraryPermissionError) {
        setLibrary((current) => ({
          ...current,
          status: 'denied',
          canAskAgain: error.canAskAgain,
        }));
        return;
      }

      setLibrary((current) => ({
        ...current,
        status: 'error',
        error: error instanceof Error ? error.message : 'The music library could not be loaded.',
      }));
    }
  }, []);

  useEffect(() => {
    void loadLibrary(true);
  }, [loadLibrary]);

  return {
    ...library,
    refresh: () => loadLibrary(false),
    requestPermission: () => loadLibrary(true),
  };
}
