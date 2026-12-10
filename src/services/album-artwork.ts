import { getMediaStoreAlbumArtwork } from '../../modules/media-store-audio';

type AlbumArtworkListener = (albumId: string, artworkUri: string | null) => void;

const ARTWORK_BATCH_SIZE = 6;
const ARTWORK_BATCH_DELAY_MS = 32;

const artworkByAlbumId = new Map<string, string | null>();
const pendingAlbumIds = new Set<string>();
const listeners = new Set<AlbumArtworkListener>();

let flushHandle: ReturnType<typeof setTimeout> | null = null;
let flushInFlight = false;

export function getCachedAlbumArtwork(albumId: string | null | undefined): string | null {
  return albumId ? (artworkByAlbumId.get(albumId) ?? null) : null;
}

export function rememberAlbumArtwork(
  albumId: string | null | undefined,
  artworkUri: string | null | undefined,
): void {
  if (albumId && artworkUri) {
    // A real artwork URI always wins over a previous "no artwork" result, so a
    // later scan that finds a cover can recover without an app restart.
    artworkByAlbumId.set(albumId, artworkUri);
  }
}

export function hasResolvedAlbumArtwork(albumId: string): boolean {
  return artworkByAlbumId.has(albumId);
}

export function subscribeToAlbumArtwork(listener: AlbumArtworkListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function requestAlbumArtwork(albumId: string | null | undefined): void {
  if (!albumId || artworkByAlbumId.has(albumId) || pendingAlbumIds.has(albumId)) {
    return;
  }

  pendingAlbumIds.add(albumId);
  scheduleFlush();
}

function notifyAlbumArtwork(albumId: string, artworkUri: string | null): void {
  for (const listener of listeners) {
    listener(albumId, artworkUri);
  }
}

function scheduleFlush(): void {
  if (flushHandle !== null) {
    return;
  }
  flushHandle = setTimeout(() => {
    flushHandle = null;
    void flushPendingArtwork();
  }, ARTWORK_BATCH_DELAY_MS);
}

async function flushPendingArtwork(): Promise<void> {
  if (flushInFlight || pendingAlbumIds.size === 0) {
    return;
  }
  flushInFlight = true;

  try {
    while (pendingAlbumIds.size > 0) {
      const batch = Array.from(pendingAlbumIds).slice(0, ARTWORK_BATCH_SIZE);
      for (const albumId of batch) {
        pendingAlbumIds.delete(albumId);
      }

      let results: Record<string, string> = {};
      try {
        results = await getMediaStoreAlbumArtwork(batch);
      } catch (error) {
        console.warn('Could not read album artwork from the media library.', error);
      }

      for (const albumId of batch) {
        // Missing artwork is remembered too, so the media store is not queried
        // again for an album that simply has no embedded cover.
        const artworkUri = results[albumId] ?? null;
        artworkByAlbumId.set(albumId, artworkUri);
        notifyAlbumArtwork(albumId, artworkUri);
      }
    }
  } finally {
    flushInFlight = false;
    if (pendingAlbumIds.size > 0) {
      scheduleFlush();
    }
  }
}
