import { useCallback, useEffect, useRef, useState } from 'react';

import {
  activateDjMode,
  deactivateDjMode,
  notifyDjDeckStarted,
  registerDjDecksPauseHandler,
} from '@/services/audio-mode-coordinator';
import { createDeckEngine } from '@/services/dj-deck-engine';
import type { AutoDjQueueItem, DeckEngine, DeckId, DeckStatus } from '@/types/dj';
import type { Song } from '@/types/music';
import { computeDeckOutputVolume, computeEqualPowerGains } from '@/utils/dj-mix';

const INITIAL_STATUS: DeckStatus = {
  isLoaded: false,
  isPlaying: false,
  isBuffering: false,
  didJustFinish: false,
  position: 0,
  duration: 0,
  error: null,
};

const CROSSFADE_TICK_MS = 50;
const MAX_CONSECUTIVE_AUTO_DJ_ERRORS = 5;

let queueCounter = 0;
function nextQueueId(): string {
  queueCounter += 1;
  return `djq-${Date.now()}-${queueCounter}`;
}

function hasDiscreteStatusChanged(prev: DeckStatus, next: DeckStatus): boolean {
  return (
    prev.isLoaded !== next.isLoaded ||
    prev.isPlaying !== next.isPlaying ||
    prev.isBuffering !== next.isBuffering ||
    prev.didJustFinish !== next.didJustFinish ||
    prev.error !== next.error
  );
}

export type DeckProgressListener = (position: number, duration: number) => void;

export function useDjStudio() {
  const deckARef = useRef<DeckEngine | null>(null);
  const deckBRef = useRef<DeckEngine | null>(null);
  const deckAStatusRef = useRef<DeckStatus>(INITIAL_STATUS);
  const deckBStatusRef = useRef<DeckStatus>(INITIAL_STATUS);
  const progressListenersARef = useRef(new Set<DeckProgressListener>());
  const progressListenersBRef = useRef(new Set<DeckProgressListener>());

  const [deckASong, setDeckASong] = useState<Song | null>(null);
  const [deckBSong, setDeckBSong] = useState<Song | null>(null);
  const [deckAStatus, setDeckAStatus] = useState<DeckStatus>(INITIAL_STATUS);
  const [deckBStatus, setDeckBStatus] = useState<DeckStatus>(INITIAL_STATUS);
  const [deckAVolume, setDeckAVolumeState] = useState(1);
  const [deckBVolume, setDeckBVolumeState] = useState(1);
  const [masterVolume, setMasterVolumeState] = useState(1);
  const [crossfader, setCrossfaderState] = useState(0.5);

  // Stage B: Auto DJ state
  const [autoDjEnabled, setAutoDjEnabled] = useState(false);
  const [crossfadeDurationSec, setCrossfadeDurationSec] = useState(8);
  const [autoDjQueue, setAutoDjQueue] = useState<AutoDjQueueItem[]>([]);
  const [activeDeck, setActiveDeck] = useState<DeckId>('A');
  const [autoDjNotice, setAutoDjNotice] = useState<string | null>(null);

  const preloadedDeckRef = useRef<DeckId | null>(null);
  const isCrossfadingRef = useRef(false);
  const crossfadeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const consecutiveErrorsRef = useRef(0);
  const handledErrorKeyRef = useRef<string | null>(null);
  const autoDjEnabledRef = useRef(autoDjEnabled);
  const crossfadeDurationRef = useRef(crossfadeDurationSec);
  const queueRef = useRef(autoDjQueue);
  const activeDeckRef = useRef(activeDeck);
  const deckASongRef = useRef(deckASong);
  const deckBSongRef = useRef(deckBSong);

  useEffect(() => {
    autoDjEnabledRef.current = autoDjEnabled;
  }, [autoDjEnabled]);

  useEffect(() => {
    crossfadeDurationRef.current = crossfadeDurationSec;
  }, [crossfadeDurationSec]);

  useEffect(() => {
    deckASongRef.current = deckASong;
  }, [deckASong]);

  useEffect(() => {
    deckBSongRef.current = deckBSong;
  }, [deckBSong]);

  const stopCrossfadeTimer = useCallback(() => {
    if (crossfadeTimerRef.current !== null) {
      clearInterval(crossfadeTimerRef.current);
      crossfadeTimerRef.current = null;
    }
    isCrossfadingRef.current = false;
  }, []);

  const getEngine = useCallback((deck: DeckId): DeckEngine | null => {
    return deck === 'A' ? deckARef.current : deckBRef.current;
  }, []);

  const pauseBothDecks = useCallback(() => {
    stopCrossfadeTimer();
    deckARef.current?.pause();
    deckBRef.current?.pause();
  }, [stopCrossfadeTimer]);

  const startTimedCrossfade = useCallback(
    (fromDeck: DeckId, toDeck: DeckId, durationSec: number) => {
      stopCrossfadeTimer();
      isCrossfadingRef.current = true;
      preloadedDeckRef.current = null;

      void notifyDjDeckStarted();
      getEngine(toDeck)?.play();

      const fromValue = fromDeck === 'A' ? 0 : 1;
      const toValue = toDeck === 'A' ? 0 : 1;
      const totalMs = Math.max(250, durationSec * 1000);
      const startedAt = Date.now();

      setCrossfaderState(fromValue);

      crossfadeTimerRef.current = setInterval(() => {
        const elapsed = Date.now() - startedAt;
        const progress = Math.min(1, elapsed / totalMs);
        setCrossfaderState(fromValue + (toValue - fromValue) * progress);

        if (progress >= 1) {
          stopCrossfadeTimer();
          getEngine(fromDeck)?.pause();
          activeDeckRef.current = toDeck;
          setActiveDeck(toDeck);
        }
      }, CROSSFADE_TICK_MS);
    },
    [getEngine, stopCrossfadeTimer],
  );

  // Initialize two DeckEngines and enter DJ audio mode (`mixWithOthers`).
  // Release both players and restore `doNotMix` when DJ Studio closes.
  useEffect(() => {
    const engineA = createDeckEngine();
    const engineB = createDeckEngine();
    deckARef.current = engineA;
    deckBRef.current = engineB;

    const handleDeckUpdate = (deck: DeckId, status: DeckStatus) => {
      const prevStatus = deck === 'A' ? deckAStatusRef.current : deckBStatusRef.current;
      if (deck === 'A') {
        deckAStatusRef.current = status;
        for (const listener of progressListenersARef.current) {
          listener(status.position, status.duration);
        }
      } else {
        deckBStatusRef.current = status;
        for (const listener of progressListenersBRef.current) {
          listener(status.position, status.duration);
        }
      }

      if (hasDiscreteStatusChanged(prevStatus, status)) {
        if (deck === 'A') {
          setDeckAStatus(status);
        } else {
          setDeckBStatus(status);
        }
      }

      // Check Auto DJ crossfade trigger on position ticks without forcing React re-renders.
      if (
        autoDjEnabledRef.current &&
        deck === activeDeckRef.current &&
        !isCrossfadingRef.current
      ) {
        const idleDeck: DeckId = deck === 'A' ? 'B' : 'A';
        const idleStatus = idleDeck === 'A' ? deckAStatusRef.current : deckBStatusRef.current;
        const activeSong = deck === 'A' ? deckASongRef.current : deckBSongRef.current;
        if (activeSong && preloadedDeckRef.current === idleDeck && !idleStatus.error) {
          const remaining = status.duration - status.position;
          const fadeWindow = crossfadeDurationRef.current;
          const shouldStartFade =
            (status.isPlaying && status.duration > 0 && remaining <= fadeWindow) ||
            status.didJustFinish;
          if (shouldStartFade) {
            const fadeSec = status.didJustFinish
              ? 0.5
              : Math.max(1, Math.min(fadeWindow, remaining));
            startTimedCrossfade(deck, idleDeck, fadeSec);
          }
        }
      }
    };

    const unsubA = engineA.subscribe((status) => handleDeckUpdate('A', status));
    const unsubB = engineB.subscribe((status) => handleDeckUpdate('B', status));
    const unregPause = registerDjDecksPauseHandler(pauseBothDecks);

    void activateDjMode();

    return () => {
      stopCrossfadeTimer();
      unregPause();
      unsubA();
      unsubB();
      engineA.release();
      engineB.release();
      deckARef.current = null;
      deckBRef.current = null;
      void deactivateDjMode();
    };
  }, [pauseBothDecks, startTimedCrossfade, stopCrossfadeTimer]);

  // Apply equal-power crossfader + deck volume + master volume to both engines.
  useEffect(() => {
    const { gainA, gainB } = computeEqualPowerGains(crossfader);
    deckARef.current?.setVolume(computeDeckOutputVolume(deckAVolume, masterVolume, gainA));
    deckBRef.current?.setVolume(computeDeckOutputVolume(deckBVolume, masterVolume, gainB));
  }, [crossfader, deckAVolume, deckBVolume, masterVolume]);

  const subscribeDeckProgress = useCallback(
    (deck: DeckId, listener: DeckProgressListener): (() => void) => {
      const set = deck === 'A' ? progressListenersARef.current : progressListenersBRef.current;
      const status = deck === 'A' ? deckAStatusRef.current : deckBStatusRef.current;
      set.add(listener);
      listener(status.position, status.duration);
      return () => {
        set.delete(listener);
      };
    },
    [],
  );

  const loadDeck = useCallback(
    async (deck: DeckId, song: Song) => {
      const engine = getEngine(deck);
      if (!engine) {
        return;
      }
      if (preloadedDeckRef.current === deck) {
        preloadedDeckRef.current = null;
      }
      if (deck === 'A') {
        deckASongRef.current = song;
        setDeckASong(song);
      } else {
        deckBSongRef.current = song;
        setDeckBSong(song);
      }
      await engine.load(song);
    },
    [getEngine],
  );

  const playDeck = useCallback(
    (deck: DeckId) => {
      const engine = getEngine(deck);
      if (!engine) {
        return;
      }
      void notifyDjDeckStarted();
      engine.play();
    },
    [getEngine],
  );

  const pauseDeck = useCallback(
    (deck: DeckId) => {
      getEngine(deck)?.pause();
    },
    [getEngine],
  );

  const toggleDeck = useCallback(
    (deck: DeckId) => {
      const status = deck === 'A' ? deckAStatusRef.current : deckBStatusRef.current;
      if (status.isPlaying) {
        pauseDeck(deck);
      } else {
        playDeck(deck);
      }
    },
    [pauseDeck, playDeck],
  );

  const seekDeck = useCallback(
    async (deck: DeckId, seconds: number) => {
      await getEngine(deck)?.seek(seconds);
    },
    [getEngine],
  );

  const setDeckVolume = useCallback((deck: DeckId, volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    if (deck === 'A') {
      setDeckAVolumeState(clamped);
    } else {
      setDeckBVolumeState(clamped);
    }
  }, []);

  const setMasterVolume = useCallback((volume: number) => {
    setMasterVolumeState(Math.max(0, Math.min(1, volume)));
  }, []);

  const setCrossfader = useCallback(
    (value: number) => {
      if (isCrossfadingRef.current) {
        stopCrossfadeTimer();
      }
      setCrossfaderState(Math.max(0, Math.min(1, value)));
    },
    [stopCrossfadeTimer],
  );

  // --- Stage B: Auto DJ Queue Management ---

  const addToQueue = useCallback((song: Song) => {
    setAutoDjNotice(null);
    setAutoDjQueue((current) => {
      const next = [...current, { queueId: nextQueueId(), song }];
      queueRef.current = next;
      return next;
    });
  }, []);

  const removeFromQueue = useCallback((queueId: string) => {
    setAutoDjQueue((current) => {
      const next = current.filter((item) => item.queueId !== queueId);
      queueRef.current = next;
      return next;
    });
  }, []);

  const moveQueueItem = useCallback((queueId: string, direction: 'up' | 'down') => {
    setAutoDjQueue((current) => {
      const index = current.findIndex((item) => item.queueId === queueId);
      if (index < 0) {
        return current;
      }
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= current.length) {
        return current;
      }
      const next = [...current];
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      queueRef.current = next;
      return next;
    });
  }, []);

  const consumeNextQueueSong = useCallback((): Song | null => {
    const current = queueRef.current;
    if (current.length === 0) {
      return null;
    }
    const [first, ...rest] = current;
    queueRef.current = rest;
    setAutoDjQueue(rest);
    return first.song;
  }, []);

  const skipAutoDj = useCallback(() => {
    if (!autoDjEnabledRef.current) {
      return;
    }

    const currentDeck = activeDeckRef.current;
    const idleDeck: DeckId = currentDeck === 'A' ? 'B' : 'A';
    const fadeSec = Math.min(2, crossfadeDurationRef.current);

    if (preloadedDeckRef.current === idleDeck) {
      startTimedCrossfade(currentDeck, idleDeck, fadeSec);
      return;
    }

    const nextSong = consumeNextQueueSong();
    if (!nextSong) {
      return;
    }

    void loadDeck(idleDeck, nextSong).then(() => {
      startTimedCrossfade(currentDeck, idleDeck, fadeSec);
    });
  }, [consumeNextQueueSong, loadDeck, startTimedCrossfade]);

  const toggleAutoDj = useCallback(() => {
    setAutoDjNotice(null);
    setAutoDjEnabled((prev) => {
      if (prev) {
        stopCrossfadeTimer();
        preloadedDeckRef.current = null;
        return false;
      }
      consecutiveErrorsRef.current = 0;
      handledErrorKeyRef.current = null;
      return true;
    });
  }, [stopCrossfadeTimer]);

  // Reset consecutive error counter when either deck is actively playing.
  useEffect(() => {
    if (deckAStatus.isPlaying || deckBStatus.isPlaying) {
      consecutiveErrorsRef.current = 0;
      handledErrorKeyRef.current = null;
    }
  }, [deckAStatus.isPlaying, deckBStatus.isPlaying]);

  // Auto DJ orchestration for initial start, preloading, and stream error recovery.
  useEffect(() => {
    if (!autoDjEnabled) {
      return;
    }

    const handle = setTimeout(() => {
      const currentDeck = activeDeck;
      const idleDeck: DeckId = currentDeck === 'A' ? 'B' : 'A';
      const activeStatus = currentDeck === 'A' ? deckAStatus : deckBStatus;
      const idleStatus = idleDeck === 'A' ? deckAStatus : deckBStatus;
      const activeSong = currentDeck === 'A' ? deckASong : deckBSong;

      if (idleStatus.error && preloadedDeckRef.current === idleDeck) {
        const errorKey = `idle:${idleDeck}:${idleStatus.error}`;
        if (handledErrorKeyRef.current !== errorKey) {
          handledErrorKeyRef.current = errorKey;
          consecutiveErrorsRef.current += 1;
          preloadedDeckRef.current = null;
          if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_AUTO_DJ_ERRORS) {
            setAutoDjNotice('Auto DJ paused after repeated stream errors.');
            setAutoDjEnabled(false);
            return;
          }
          setAutoDjNotice('Skipped unavailable track in queue.');
        }
      }

      if (activeStatus.error) {
        const errorKey = `active:${currentDeck}:${activeStatus.error}`;
        if (handledErrorKeyRef.current !== errorKey) {
          handledErrorKeyRef.current = errorKey;
          consecutiveErrorsRef.current += 1;
          getEngine(currentDeck)?.pause();
          if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_AUTO_DJ_ERRORS) {
            setAutoDjNotice('Auto DJ paused after repeated stream errors.');
            setAutoDjEnabled(false);
            return;
          }
          setAutoDjNotice('Stream failed — skipping to next track.');
          if (preloadedDeckRef.current === idleDeck) {
            startTimedCrossfade(currentDeck, idleDeck, 1);
            return;
          }
          const fallback = consumeNextQueueSong();
          if (fallback) {
            void loadDeck(idleDeck, fallback).then(() => {
              startTimedCrossfade(currentDeck, idleDeck, 1);
            });
          }
          return;
        }
      }

      if (!activeSong && !isCrossfadingRef.current && queueRef.current.length > 0) {
        const firstSong = consumeNextQueueSong();
        if (firstSong) {
          setCrossfaderState(currentDeck === 'A' ? 0 : 1);
          void loadDeck(currentDeck, firstSong).then(() => {
            playDeck(currentDeck);
          });
        }
        return;
      }

      if (
        activeSong &&
        !isCrossfadingRef.current &&
        preloadedDeckRef.current !== idleDeck &&
        queueRef.current.length > 0
      ) {
        const nextSong = consumeNextQueueSong();
        if (nextSong) {
          preloadedDeckRef.current = idleDeck;
          void loadDeck(idleDeck, nextSong);
        }
      }
    }, 0);

    return () => clearTimeout(handle);
  }, [
    activeDeck,
    autoDjEnabled,
    autoDjQueue.length,
    consumeNextQueueSong,
    deckASong,
    deckAStatus,
    deckBSong,
    deckBStatus,
    getEngine,
    loadDeck,
    playDeck,
    startTimedCrossfade,
  ]);

  return {
    deckA: {
      song: deckASong,
      status: deckAStatus,
      volume: deckAVolume,
    },
    deckB: {
      song: deckBSong,
      status: deckBStatus,
      volume: deckBVolume,
    },
    masterVolume,
    crossfader,
    autoDjEnabled,
    crossfadeDurationSec,
    autoDjQueue,
    activeDeck,
    autoDjNotice,
    subscribeDeckProgress,
    loadDeck,
    playDeck,
    pauseDeck,
    toggleDeck,
    seekDeck,
    setDeckVolume,
    setMasterVolume,
    setCrossfader,
    setCrossfadeDurationSec,
    toggleAutoDj,
    addToQueue,
    removeFromQueue,
    moveQueueItem,
    skipAutoDj,
  };
}
