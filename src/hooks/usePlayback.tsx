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
import { AppState, Platform } from 'react-native';

import {
  checkMediaNotificationPermission,
  getPlaybackSnapshot,
  initializePlayer,
  pause,
  play,
  playQueue,
  releasePlayback,
  requestMediaNotificationPermission,
  seekTo,
  skipToNext,
  skipToPrevious,
  stop,
  subscribeToPlayback,
  toggleRepeatMode,
  toggleShuffle,
  togglePlayback,
  type PlayQueueOptions,
} from '@/services/audio-player';
import type { PlaybackSnapshot, PlaybackStatus } from '@/types/playback';
import type { Song } from '@/types/music';

interface PlaybackActions {
  playQueue: (songs: Song[], selectedIndex: number, options?: PlayQueueOptions) => Promise<void>;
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

interface PlaybackLibraryState {
  canSkipNext: boolean;
  currentSong: Song | null;
  error: string | null;
  isPlaying: boolean;
  notificationWarning: string | null;
  repeatMode: PlaybackSnapshot['repeatMode'];
  status: PlaybackStatus;
}

interface PlaybackQueueState {
  queue: Song[];
  queueOrder: number[] | null;
  queueIndex: number | null;
  isShuffled: boolean;
}

interface PlaybackProgressState {
  duration: number;
  isPlaying: boolean;
  position: number;
}

const emptySnapshot: PlaybackSnapshot = {
  queue: [],
  queueOrder: null,
  queueIndex: null,
  currentSong: null,
  playbackState: null,
  position: 0,
  duration: 0,
  buffered: 0,
  isShuffled: false,
  repeatMode: 'none',
  canSkipNext: false,
};

const PlaybackActionsContext = createContext<PlaybackActions | null>(null);
const PlaybackLibraryContext = createContext<PlaybackLibraryState | null>(null);
const PlaybackQueueContext = createContext<PlaybackQueueState | null>(null);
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

  // Release the native playlist and its listeners when the provider unmounts
  // so no sound or player instances outlive the playback session.
  useEffect(() => {
    return () => {
      void releasePlayback();
    };
  }, []);

  // The native playlist keeps playing while Android suspends the JS thread, so
  // notification/lock-screen controls can change the current track without the
  // app receiving a live event. Resynchronize whenever the app is foregrounded
  // so the screens never show a stale track or state.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        return;
      }

      void synchronize().catch(() => {
        // A failed resync leaves the last known snapshot in place; the next
        // player event reports the real error.
      });

      if (Platform.OS !== 'android') {
        return;
      }

      void checkMediaNotificationPermission()
        .then((granted) => {
          if (granted) {
            setNotificationWarning(null);
          }
        })
        .catch(() => {
          // The next playback attempt will report a real permission failure.
        });
    });

    return () => subscription.remove();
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
      playQueue: async (songs: Song[], selectedIndex: number, options?: PlayQueueOptions) => {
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
        await runPlayerAction(() => playQueue(songs, selectedIndex, options));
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
      canSkipNext: snapshot.canSkipNext,
      currentSong: snapshot.currentSong,
      error,
      isPlaying: snapshot.playbackState === 'playing' || snapshot.playbackState === 'buffering',
      notificationWarning,
      repeatMode: snapshot.repeatMode,
      status,
    }),
    [
      error,
      notificationWarning,
      snapshot.canSkipNext,
      snapshot.currentSong,
      snapshot.playbackState,
      snapshot.repeatMode,
      status,
    ],
  );

  const queueState = useMemo<PlaybackQueueState>(
    () => ({
      queue: snapshot.queue,
      queueOrder: snapshot.queueOrder,
      queueIndex: snapshot.queueIndex,
      isShuffled: snapshot.isShuffled,
    }),
    [snapshot.isShuffled, snapshot.queue, snapshot.queueIndex, snapshot.queueOrder],
  );

  const progressState = useMemo<PlaybackProgressState>(
    () => ({
      duration: snapshot.duration,
      isPlaying: snapshot.playbackState === 'playing' || snapshot.playbackState === 'buffering',
      position: snapshot.position,
    }),
    [snapshot.duration, snapshot.playbackState, snapshot.position],
  );

  return (
    <PlaybackActionsContext.Provider value={actions}>
      <PlaybackLibraryContext.Provider value={libraryState}>
        <PlaybackQueueContext.Provider value={queueState}>
          <PlaybackProgressContext.Provider value={progressState}>
            {children}
          </PlaybackProgressContext.Provider>
        </PlaybackQueueContext.Provider>
      </PlaybackLibraryContext.Provider>
    </PlaybackActionsContext.Provider>
  );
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

export function usePlaybackQueue(): PlaybackQueueState {
  const context = useContext(PlaybackQueueContext);
  if (!context) {
    throw new Error('usePlaybackQueue must be used inside PlaybackProvider.');
  }
  return context;
}
