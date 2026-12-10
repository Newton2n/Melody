import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  requestMediaNotificationPermission,
  seekTo,
  skipToNext,
  skipToPrevious,
  stop,
  subscribeToPlayback,
  toggleRepeatMode,
  toggleShuffle,
  togglePlayback,
} from '@/services/audio-player';
import type { PlaybackSnapshot, PlaybackStatus } from '@/types/playback';
import type { Song } from '@/types/music';

interface PlaybackContextValue extends PlaybackSnapshot {
  status: PlaybackStatus;
  error: string | null;
  notificationWarning: string | null;
  isPlaying: boolean;
  playQueue: (songs: Song[], selectedIndex: number) => Promise<void>;
  play: () => Promise<void>;
  pause: () => Promise<void>;
  togglePlayback: () => Promise<void>;
  stop: () => Promise<void>;
  skipToNext: () => Promise<void>;
  skipToPrevious: () => Promise<void>;
  seekTo: (position: number) => Promise<void>;
  toggleShuffle: () => Promise<void>;
  toggleRepeatMode: () => Promise<void>;
}

type PlaybackActions = Pick<
  PlaybackContextValue,
  | 'playQueue'
  | 'play'
  | 'pause'
  | 'togglePlayback'
  | 'stop'
  | 'skipToNext'
  | 'skipToPrevious'
  | 'seekTo'
  | 'toggleShuffle'
  | 'toggleRepeatMode'
>;

interface PlaybackLibraryState {
  currentSong: Song | null;
  isPlaying: boolean;
  repeatMode: PlaybackSnapshot['repeatMode'];
  status: PlaybackStatus;
}

interface PlaybackProgressState {
  duration: number;
  isPlaying: boolean;
  position: number;
}

const emptySnapshot: PlaybackSnapshot = {
  queue: [],
  queueIndex: null,
  currentSong: null,
  playbackState: null,
  position: 0,
  duration: 0,
  buffered: 0,
  isShuffled: false,
  repeatMode: 'none',
};

const PlaybackContext = createContext<PlaybackContextValue | null>(null);
const PlaybackActionsContext = createContext<PlaybackActions | null>(null);
const PlaybackLibraryContext = createContext<PlaybackLibraryState | null>(null);
const PlaybackProgressContext = createContext<PlaybackProgressState | null>(null);

interface PlaybackProviderProps {
  children: ReactNode;
}

export function PlaybackProvider({ children }: PlaybackProviderProps) {
  const [snapshot, setSnapshot] = useState(emptySnapshot);
  const [status, setStatus] = useState<PlaybackStatus>(
    Platform.OS === 'web' ? 'unsupported' : 'initializing',
  );
  const [error, setError] = useState<string | null>(null);
  const [notificationWarning, setNotificationWarning] = useState<string | null>(null);
  const synchronizationRequest = useRef(0);

  const synchronize = useCallback(async () => {
    const requestId = ++synchronizationRequest.current;
    const nextSnapshot = await getPlaybackSnapshot();
    if (requestId === synchronizationRequest.current) {
      setSnapshot(nextSnapshot);
      setStatus('ready');
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    let active = true;
    let unsubscribe = () => {};
    const syncIfActive = () => {
      void synchronize().catch((syncError: unknown) => {
        if (active) {
          setError(syncError instanceof Error ? syncError.message : 'Playback state is unavailable.');
        }
      });
    };

    void initializePlayer()
      .then(() => {
        if (!active) {
          return;
        }
        unsubscribe = subscribeToPlayback(syncIfActive, (message) => {
          setError(message);
          syncIfActive();
        });
        return synchronize();
      })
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
      playQueue: async (songs: Song[], selectedIndex: number) => {
        let warning: string | null = null;
        try {
          if (!(await requestMediaNotificationPermission())) {
            warning =
              'Android notification permission is off. Enable it in system settings to show media controls.';
          }
        } catch (permissionError) {
          console.error('Could not request Android media notification permission.', permissionError);
          warning = 'Could not verify notification permission; Android media controls may be hidden.';
        }
        setNotificationWarning(warning);
        await runPlayerAction(() => playQueue(songs, selectedIndex));
      },
      play: () => runPlayerAction(play),
      pause: () => runPlayerAction(pause),
      togglePlayback: () => runPlayerAction(togglePlayback),
      stop: () => runPlayerAction(stop),
      skipToNext: () => runPlayerAction(skipToNext),
      skipToPrevious: () => runPlayerAction(skipToPrevious),
      seekTo: (position: number) => runPlayerAction(() => seekTo(position)),
      toggleShuffle: () => runPlayerAction(toggleShuffle),
      toggleRepeatMode: () => runPlayerAction(toggleRepeatMode),
    }),
    [runPlayerAction],
  );

  const libraryState = useMemo<PlaybackLibraryState>(
    () => ({
      currentSong: snapshot.currentSong,
      isPlaying: snapshot.playbackState === 'playing' || snapshot.playbackState === 'buffering',
      repeatMode: snapshot.repeatMode,
      status,
    }),
    [snapshot.currentSong, snapshot.playbackState, snapshot.repeatMode, status],
  );

  const progressState = useMemo<PlaybackProgressState>(
    () => ({
      duration: snapshot.duration,
      isPlaying: snapshot.playbackState === 'playing' || snapshot.playbackState === 'buffering',
      position: snapshot.position,
    }),
    [snapshot.duration, snapshot.playbackState, snapshot.position],
  );

  const value = useMemo<PlaybackContextValue>(
    () => ({
      ...snapshot,
      ...actions,
      status,
      error,
      notificationWarning,
      isPlaying: snapshot.playbackState === 'playing' || snapshot.playbackState === 'buffering',
    }),
    [actions, error, notificationWarning, snapshot, status],
  );

  return (
    <PlaybackActionsContext.Provider value={actions}>
      <PlaybackLibraryContext.Provider value={libraryState}>
        <PlaybackProgressContext.Provider value={progressState}>
          <PlaybackContext.Provider value={value}>{children}</PlaybackContext.Provider>
        </PlaybackProgressContext.Provider>
      </PlaybackLibraryContext.Provider>
    </PlaybackActionsContext.Provider>
  );
}

export function usePlayback(): PlaybackContextValue {
  const context = useContext(PlaybackContext);
  if (!context) {
    throw new Error('usePlayback must be used inside PlaybackProvider.');
  }
  return context;
}

export function usePlaybackActions(): PlaybackActions {
  const context = useContext(PlaybackActionsContext);
  if (!context) {
    throw new Error('usePlaybackActions must be used inside PlaybackProvider.');
  }
  return context;
}

export function usePlaybackLibrary(): PlaybackLibraryState {
  const context = useContext(PlaybackLibraryContext);
  if (!context) {
    throw new Error('usePlaybackLibrary must be used inside PlaybackProvider.');
  }
  return context;
}

export function usePlaybackProgress(): PlaybackProgressState {
  const context = useContext(PlaybackProgressContext);
  if (!context) {
    throw new Error('usePlaybackProgress must be used inside PlaybackProvider.');
  }
  return context;
}
