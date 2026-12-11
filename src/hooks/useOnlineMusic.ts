import { useCallback, useEffect, useRef, useState } from 'react';

import { OnlineMusicConfig } from '@/constants/config';
import {
  fetchOnlineFeed,
  searchOnlineTracks,
  type OnlineFeedMode,
} from '@/services/online-music';
import type { Song } from '@/types/music';

export type OnlineLibraryStatus = 'idle' | 'loading' | 'loadingMore' | 'ready' | 'error';

interface OnlineMusicState {
  tracks: Song[];
  status: OnlineLibraryStatus;
  error: string | null;
  hasMore: boolean;
}

const SEARCH_DEBOUNCE_MS = 350;

export function useOnlineMusic(enabled: boolean, query: string) {
  const [feedMode, setFeedMode] = useState<OnlineFeedMode>('trending');
  const [verifiedOnly, setVerifiedOnly] = useState(true);
  const [state, setState] = useState<OnlineMusicState>({
    tracks: [],
    status: 'idle',
    error: null,
    hasMore: true,
  });
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const offsetRef = useRef(0);
  const activeQueryRef = useRef('');
  const hasLoadedOnceRef = useRef(false);

  const loadPage = useCallback(
    async (
      targetQuery: string,
      targetFeedMode: OnlineFeedMode,
      targetVerifiedOnly: boolean,
      offset: number,
      append: boolean,
      forceRefresh = false,
    ) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const requestId = ++requestIdRef.current;

      setState((current) => ({
        ...current,
        status: append ? 'loadingMore' : 'loading',
        error: null,
      }));

      try {
        const trimmed = targetQuery.trim();
        const page = trimmed
          ? await searchOnlineTracks({
              query: trimmed,
              verifiedOnly: targetVerifiedOnly,
              offset,
              limit: OnlineMusicConfig.pageSize,
              signal: controller.signal,
            })
          : await fetchOnlineFeed({
              mode: targetFeedMode,
              verifiedOnly: targetVerifiedOnly,
              offset,
              limit: OnlineMusicConfig.pageSize,
              signal: controller.signal,
              forceRefresh,
            });

        if (requestId !== requestIdRef.current) {
          return;
        }

        offsetRef.current = page.nextOffset;
        activeQueryRef.current = trimmed;
        hasLoadedOnceRef.current = true;

        setState((current) => {
          if (!append) {
            return {
              tracks: page.tracks,
              status: 'ready',
              error: null,
              hasMore: page.hasMore,
            };
          }

          const existingIds = new Set(current.tracks.map((track) => track.id));
          const merged = [...current.tracks];
          for (const track of page.tracks) {
            if (!existingIds.has(track.id)) {
              existingIds.add(track.id);
              merged.push(track);
            }
          }

          return {
            tracks: merged,
            status: 'ready',
            error: null,
            hasMore: page.hasMore,
          };
        });
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
          return;
        }
        if (requestId !== requestIdRef.current) {
          return;
        }

        const message =
          error instanceof Error ? error.message : 'Could not load online tracks.';
        setState((current) => ({
          ...current,
          tracks: append ? current.tracks : [],
          status: append ? 'ready' : 'error',
          error: message,
        }));
      }
    },
    [],
  );

  useEffect(() => {
    if (!enabled) {
      abortControllerRef.current?.abort();
      requestIdRef.current += 1;
      return;
    }

    abortControllerRef.current?.abort();
    requestIdRef.current += 1;
    const trimmed = query.trim();
    const delay = trimmed === '' && !hasLoadedOnceRef.current ? 0 : SEARCH_DEBOUNCE_MS;
    const handle = setTimeout(() => {
      offsetRef.current = 0;
      void loadPage(trimmed, feedMode, verifiedOnly, 0, false, false);
    }, delay);

    return () => {
      clearTimeout(handle);
    };
  }, [enabled, feedMode, loadPage, query, verifiedOnly]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const refresh = useCallback(() => {
    if (!enabled) {
      return;
    }
    offsetRef.current = 0;
    void loadPage(query, feedMode, verifiedOnly, 0, false, true);
  }, [enabled, feedMode, loadPage, query, verifiedOnly]);

  const loadMore = useCallback(() => {
    if (
      !enabled ||
      !state.hasMore ||
      state.status === 'loading' ||
      state.status === 'loadingMore' ||
      state.status === 'error'
    ) {
      return;
    }
    void loadPage(activeQueryRef.current, feedMode, verifiedOnly, offsetRef.current, true, false);
  }, [enabled, feedMode, loadPage, state.hasMore, state.status, verifiedOnly]);

  return {
    ...state,
    feedMode,
    setFeedMode,
    verifiedOnly,
    setVerifiedOnly,
    refresh,
    loadMore,
  };
}
