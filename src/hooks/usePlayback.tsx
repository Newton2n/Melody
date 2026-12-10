import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';

import {
  getPlaybackSnapshot,
  initializePlayer,
  pause,
  play,
  playQueue,
  seekTo,
  skipToNext,
  skipToPrevious,
  stop,
  subscribeToPlayback,
  togglePlayback,
} from '@/services/audio-player';
import type { PlaybackSnapshot, PlaybackStatus } from '@/types/playback';
import type { Song } from '@/types/music';

interface PlaybackContextValue extends PlaybackSnapshot {
  status: PlaybackStatus;
  error: string | null;
  isPlaying: boolean;
  playQueue: (songs: Song[], selectedIndex: number) => Promise<void>;
  play: () => Promise<void>;
  pause: () => Promise<void>;
  togglePlayback: () => Promise<void>;
  stop: () => Promise<void>;
  skipToNext: () => Promise<void>;
  skipToPrevious: () => Promise<void>;
  seekTo: (position: number) => Promise<void>;
}

const emptySnapshot: PlaybackSnapshot = {
  queue: [],
  queueIndex: null,
  currentSong: null,
  playbackState: null,
  position: 0,
  duration: 0,
  buffered: 0,
};

const PlaybackContext = createContext<PlaybackContextValue | null>(null);

interface PlaybackProviderProps {
  children: ReactNode;
}

export function PlaybackProvider({ children }: PlaybackProviderProps) {
  const [snapshot, setSnapshot] = useState(emptySnapshot);
  const [status, setStatus] = useState<PlaybackStatus>(
    Platform.OS === 'web' ? 'unsupported' : 'initializing',
  );
  const [error, setError] = useState<string | null>(null);

  const synchronize = useCallback(async () => {
    const nextSnapshot = await getPlaybackSnapshot();
    setSnapshot(nextSnapshot);
    setStatus('ready');
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    let active = true;
    const syncIfActive = () => {
      void synchronize().catch((syncError: unknown) => {
        if (active) {
          setError(syncError instanceof Error ? syncError.message : 'Playback state is unavailable.');
        }
      });
    };
    const unsubscribe = subscribeToPlayback(
      syncIfActive,
      (progress) => {
        setSnapshot((current) => ({
          ...current,
          position: progress.position,
          duration: progress.duration || current.duration,
          buffered: progress.buffered,
        }));
      },
      (event) => {
        setError(event.message || 'This audio file could not be played.');
        syncIfActive();
      },
    );

    void initializePlayer()
      .then(() => synchronize())
      .then(() => {
        if (active) {
          setError(null);
          setStatus('ready');
        }
      })
      .catch((initializationError: unknown) => {
        if (active) {
          setStatus('error');
          setError(
            initializationError instanceof Error
              ? initializationError.message
              : 'The audio player could not be initialized.',
          );
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [synchronize]);

  const runPlayerAction = useCallback(
    async (action: () => Promise<void>) => {
      setError(null);
      try {
        await action();
        await synchronize();
      } catch (actionError) {
        setError(actionError instanceof Error ? actionError.message : 'Playback action failed.');
      }
    },
    [synchronize],
  );

  const actions = useMemo(
    () => ({
      playQueue: (songs: Song[], selectedIndex: number) =>
        runPlayerAction(() => playQueue(songs, selectedIndex)),
      play: () => runPlayerAction(play),
      pause: () => runPlayerAction(pause),
      togglePlayback: () => runPlayerAction(togglePlayback),
      stop: () => runPlayerAction(stop),
      skipToNext: () => runPlayerAction(skipToNext),
      skipToPrevious: () => runPlayerAction(skipToPrevious),
      seekTo: (position: number) => runPlayerAction(() => seekTo(position)),
    }),
    [runPlayerAction],
  );

  const value = useMemo<PlaybackContextValue>(
    () => ({
      ...snapshot,
      ...actions,
      status,
      error,
      isPlaying: snapshot.playbackState === 'playing' || snapshot.playbackState === 'buffering',
    }),
    [actions, error, snapshot, status],
  );

  return <PlaybackContext.Provider value={value}>{children}</PlaybackContext.Provider>;
}

export function usePlayback(): PlaybackContextValue {
  const context = useContext(PlaybackContext);
  if (!context) {
    throw new Error('usePlayback must be used inside PlaybackProvider.');
  }
  return context;
}
