import { useEffect, useReducer } from 'react';

import {
  getCachedAlbumArtwork,
  hasResolvedAlbumArtwork,
  rememberAlbumArtwork,
  requestAlbumArtwork,
  subscribeToAlbumArtwork,
} from '@/services/album-artwork';

/**
 * Resolves album artwork on demand. Songs found during a fresh scan only carry
 * artwork that is already cached, so this keeps the initial library load fast
 * while still showing real covers for the albums the user is looking at.
 */
export function useAlbumArtwork(
  albumId: string | null | undefined,
  artworkUri: string | null | undefined,
): string | null {
  const [, refresh] = useReducer((version: number) => version + 1, 0);

  useEffect(() => {
    if (!albumId) {
      return;
    }
    if (artworkUri) {
      rememberAlbumArtwork(albumId, artworkUri);
      return;
    }

    requestAlbumArtwork(albumId);
    if (hasResolvedAlbumArtwork(albumId)) {
      return;
    }

    return subscribeToAlbumArtwork((resolvedAlbumId) => {
      if (resolvedAlbumId === albumId) {
        refresh();
      }
    });
  }, [albumId, artworkUri]);

  return artworkUri ?? getCachedAlbumArtwork(albumId);
}
