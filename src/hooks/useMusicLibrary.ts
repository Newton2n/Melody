import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';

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
  const statusRef = useRef(library.status);
  statusRef.current = library.status;

  const loadLibrary = useCallback(async (requestPermission = false, forceRefresh = false) => {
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
          songs: [],
          status: 'denied',
          canAskAgain: permission.canAskAgain,
        }));
        return;
      }

      const songs = await getMusicLibrary(forceRefresh);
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
          songs: [],
          status: 'denied',
          canAskAgain: error.canAskAgain,
        }));
        return;
      }

      setLibrary((current) => ({
        ...current,
        songs: [],
        status: 'error',
        error: error instanceof Error ? error.message : 'The music library could not be loaded.',
      }));
    }
  }, []);

  useEffect(() => {
    void loadLibrary(true);
  }, [loadLibrary]);

  // After the user grants audio access in Android settings, the app must
  // re-check on return instead of staying on the "access needed" screen.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && statusRef.current === 'denied') {
        void loadLibrary(false, true);
      }
    });

    return () => subscription.remove();
  }, [loadLibrary]);

  return {
    ...library,
    refresh: () => loadLibrary(false, true),
    requestPermission: () => loadLibrary(true, true),
  };
}
