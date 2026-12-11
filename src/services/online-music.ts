import { OnlineMusicConfig } from '@/constants/config';
import type { Song } from '@/types/music';

interface AudiusArtwork {
  '150x150'?: string;
  '480x480'?: string;
  '1000x1000'?: string;
}

interface AudiusUser {
  id?: string | null;
  name?: string | null;
  handle?: string | null;
  is_verified?: boolean | null;
}

interface AudiusRemixOf {
  tracks?: unknown[] | null;
}

interface AudiusTrack {
  id?: string | null;
  title?: string | null;
  description?: string | null;
  duration?: number | null;
  genre?: string | null;
  release_date?: string | null;
  created_at?: string | null;
  is_streamable?: boolean | null;
  is_delete?: boolean | null;
  is_unlisted?: boolean | null;
  is_available?: boolean | null;
  is_stream_gated?: boolean | null;
  stream_conditions?: unknown;
  access_authorities?: unknown;
  remix_of?: AudiusRemixOf | null;
  artwork?: AudiusArtwork | null;
  user?: AudiusUser | null;
}

interface AudiusTracksResponse {
  data?: AudiusTrack[];
}

interface AudiusUsersResponse {
  data?: AudiusUser[];
}

export type OnlineFeedMode = 'trending' | 'new';

export interface OnlineTracksPage {
  tracks: Song[];
  hasMore: boolean;
  nextOffset: number;
}

export interface FetchFeedOptions {
  mode: OnlineFeedMode;
  verifiedOnly: boolean;
  offset?: number;
  limit?: number;
  signal?: AbortSignal;
  forceRefresh?: boolean;
}

export interface SearchOnlineOptions {
  query: string;
  verifiedOnly: boolean;
  offset?: number;
  limit?: number;
  signal?: AbortSignal;
}

const REQUEST_TIMEOUT_MS = 12000;
const TARGET_FILTERED_RESULTS = 20;
const MIN_DURATION_SEC = 90;
const MAX_DURATION_SEC = 15 * 60;

const BLOCKED_TITLE_REGEX =
  /\b(remix|edit|sped\s+up|slowed|reverb|nightcore|cover|bootleg|mashup|snippet|preview|teaser|type\s+beat|8d|bass\s+boosted)\b/i;

const feedCache = new Map<string, OnlineTracksPage>();

function buildStreamUrl(trackId: string): string {
  const encodedId = encodeURIComponent(trackId);
  const encodedApp = encodeURIComponent(OnlineMusicConfig.appName);
  return `${OnlineMusicConfig.apiBaseUrl}/tracks/${encodedId}/stream?app_name=${encodedApp}`;
}

function parseReleaseTimestamp(track: AudiusTrack): number {
  const raw = track.release_date ?? track.created_at;
  if (!raw) {
    return 0;
  }
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

function hasStreamGate(track: AudiusTrack): boolean {
  if (track.is_stream_gated === true || track.stream_conditions != null) {
    return true;
  }

  const authorities = track.access_authorities;
  if (Array.isArray(authorities)) {
    return authorities.length > 0;
  }
  if (authorities && typeof authorities === 'object') {
    return Object.keys(authorities).length > 0;
  }
  return Boolean(authorities);
}

function passesQualityFilters(track: AudiusTrack, verifiedOnly: boolean): boolean {
  if (!track.id || !track.title) {
    return false;
  }
  if (track.is_streamable !== true || hasStreamGate(track)) {
    return false;
  }
  if (track.is_delete === true || track.is_unlisted === true || track.is_available === false) {
    return false;
  }

  if (!verifiedOnly) {
    return true;
  }

  if (track.user?.is_verified !== true) {
    return false;
  }
  const remix = track.remix_of;
  if (
    remix &&
    (Array.isArray(remix.tracks) ? remix.tracks.length > 0 : Object.keys(remix).length > 0)
  ) {
    return false;
  }

  const duration = track.duration;
  if (typeof duration !== 'number' || !Number.isFinite(duration)) {
    return false;
  }
  if (duration < MIN_DURATION_SEC || duration > MAX_DURATION_SEC) {
    return false;
  }

  if (BLOCKED_TITLE_REGEX.test(track.title)) {
    return false;
  }
  if (track.description && BLOCKED_TITLE_REGEX.test(track.description)) {
    return false;
  }

  return true;
}

function normalizeTrack(track: AudiusTrack): Song | null {
  if (!track.id || !track.title) {
    return null;
  }

  const title = track.title.trim();
  if (!title) {
    return null;
  }

  const artist = track.user?.name?.trim() || track.user?.handle?.trim() || null;
  const genre = track.genre?.trim() || null;
  const artworkUri =
    track.artwork?.['480x480'] ??
    track.artwork?.['1000x1000'] ??
    track.artwork?.['150x150'] ??
    null;
  const duration =
    typeof track.duration === 'number' && Number.isFinite(track.duration) && track.duration > 0
      ? track.duration
      : null;

  return {
    id: `audius:${track.id}`,
    uri: buildStreamUrl(track.id),
    filename: null,
    title,
    artist,
    album: genre,
    albumId: null,
    duration,
    artworkUri,
    dateAdded: parseReleaseTimestamp(track) || null,
    source: 'online',
  };
}

async function fetchJsonWithRetry<T>(
  path: string,
  params: Record<string, string | number>,
  signal?: AbortSignal,
  attempt = 0,
): Promise<T> {
  const searchParams = new URLSearchParams();
  searchParams.set('app_name', OnlineMusicConfig.appName);
  for (const [key, value] of Object.entries(params)) {
    searchParams.set(key, String(value));
  }

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  }

  const timeoutHandle = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(
      `${OnlineMusicConfig.apiBaseUrl}${path}?${searchParams.toString()}`,
      {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      if (response.status === 429) {
        throw new Error('Online music rate limit reached. Please try again in a moment.');
      }
      if (response.status >= 500 && attempt === 0 && !signal?.aborted) {
        return await fetchJsonWithRetry<T>(path, params, signal, 1);
      }
      throw new Error(`Could not load online music (HTTP ${response.status}).`);
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      if (signal?.aborted) {
        throw error;
      }
      if (attempt === 0) {
        return await fetchJsonWithRetry<T>(path, params, signal, 1);
      }
      throw new Error('Request timed out. Check your internet connection and try again.');
    }
    if (error instanceof TypeError) {
      if (attempt === 0 && !signal?.aborted) {
        return await fetchJsonWithRetry<T>(path, params, signal, 1);
      }
      throw new Error('Unable to connect. Check your internet connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeoutHandle);
    signal?.removeEventListener('abort', onAbort);
  }
}

async function fetchRawTracks(
  path: string,
  params: Record<string, string | number>,
  signal?: AbortSignal,
): Promise<AudiusTrack[]> {
  const payload = await fetchJsonWithRetry<AudiusTracksResponse>(path, params, signal);
  return Array.isArray(payload.data) ? payload.data : [];
}

function collectFilteredTracks(
  rawTracks: AudiusTrack[],
  verifiedOnly: boolean,
  seenIds: Set<string>,
  target: Song[],
): void {
  for (const rawTrack of rawTracks) {
    if (!passesQualityFilters(rawTrack, verifiedOnly)) {
      continue;
    }
    const song = normalizeTrack(rawTrack);
    if (song && !seenIds.has(song.id)) {
      seenIds.add(song.id);
      target.push(song);
    }
  }
}

/**
 * Fetches Trending or recent releases, paging until ~20 filtered tracks are
 * gathered or the API has no more results.
 */
export async function fetchOnlineFeed({
  mode,
  verifiedOnly,
  offset = 0,
  limit = OnlineMusicConfig.pageSize,
  signal,
  forceRefresh = false,
}: FetchFeedOptions): Promise<OnlineTracksPage> {
  const cacheKey = `${mode}:${verifiedOnly ? 'verified' : 'all'}`;
  if (offset === 0 && !forceRefresh) {
    const cached = feedCache.get(cacheKey);
    if (cached) {
      return cached;
    }
  }

  const collected: Song[] = [];
  const seenIds = new Set<string>();
  let currentOffset = offset;
  let hasMore = true;

  while (hasMore && collected.length < TARGET_FILTERED_RESULTS) {
    const params: Record<string, string | number> = {
      offset: currentOffset,
      limit,
    };
    const path = mode === 'new' ? '/tracks/search' : '/tracks/trending';
    if (mode === 'new') {
      params.sort_method = 'recent';
    } else {
      params.time = 'week';
    }

    const rawTracks = await fetchRawTracks(path, params, signal);
    currentOffset += rawTracks.length;
    hasMore = rawTracks.length >= limit;

    collectFilteredTracks(rawTracks, verifiedOnly, seenIds, collected);
    if (collected.length >= TARGET_FILTERED_RESULTS) {
      break;
    }
  }

  if (mode === 'new') {
    collected.sort((a, b) => (b.dateAdded ?? 0) - (a.dateAdded ?? 0));
  }

  const result: OnlineTracksPage = {
    tracks: collected,
    hasMore,
    nextOffset: currentOffset,
  };

  if (offset === 0) {
    feedCache.set(cacheKey, result);
  }

  return result;
}

function scoreSearchMatch(track: AudiusTrack, queryLower: string): number {
  const title = (track.title ?? '').toLocaleLowerCase();
  const artist = (track.user?.name ?? track.user?.handle ?? '').toLocaleLowerCase();
  let score = 0;
  if (track.user?.is_verified) {
    score += 40;
  }
  if (title === queryLower || artist === queryLower) {
    score += 50;
  } else if (title.startsWith(queryLower) || artist.startsWith(queryLower)) {
    score += 25;
  } else if (title.includes(queryLower) || artist.includes(queryLower)) {
    score += 10;
  }
  const releaseMs = parseReleaseTimestamp(track);
  if (releaseMs > 0) {
    const ageDays = Math.max(0, (Date.now() - releaseMs) / (1000 * 60 * 60 * 24));
    score += Math.max(0, 15 - Math.min(15, ageDays / 30));
  }
  return score;
}

/**
 * Searches Audius tracks and matching artists (verified first), merges and
 * deduplicates by track id, and pages forward if filters remove too many items.
 */
export async function searchOnlineTracks({
  query,
  verifiedOnly,
  offset = 0,
  limit = OnlineMusicConfig.pageSize,
  signal,
}: SearchOnlineOptions): Promise<OnlineTracksPage> {
  const trimmed = query.trim();
  if (!trimmed) {
    return fetchOnlineFeed({ mode: 'trending', verifiedOnly, offset, limit, signal });
  }

  const queryLower = trimmed.toLocaleLowerCase();
  const rawPool: AudiusTrack[] = [];

  if (offset === 0) {
    const [trackResults, usersResponse] = await Promise.all([
      fetchRawTracks(
        '/tracks/search',
        { query: trimmed, offset: 0, limit, sort_method: 'recent' },
        signal,
      ),
      fetchJsonWithRetry<AudiusUsersResponse>(
        '/users/search',
        { query: trimmed, limit: 5 },
        signal,
      ),
    ]);

    const users = Array.isArray(usersResponse.data) ? usersResponse.data : [];
    const sortedUsers = [...users]
      .filter((user): user is AudiusUser & { id: string } => Boolean(user.id))
      .sort((a, b) => Number(Boolean(b.is_verified)) - Number(Boolean(a.is_verified)))
      .slice(0, 3);

    const artistTrackBatches = await Promise.all(
      sortedUsers.map((user) =>
        fetchRawTracks(
          `/users/${encodeURIComponent(user.id)}/tracks`,
          { limit: 15 },
          signal,
        ),
      ),
    );

    for (const batch of artistTrackBatches) {
      rawPool.push(...batch);
    }
    rawPool.push(...trackResults);

    rawPool.sort((a, b) => scoreSearchMatch(b, queryLower) - scoreSearchMatch(a, queryLower));

    const collected: Song[] = [];
    const seenIds = new Set<string>();
    collectFilteredTracks(rawPool, verifiedOnly, seenIds, collected);

    let currentOffset = trackResults.length;
    let hasMore = trackResults.length >= limit;

    while (hasMore && collected.length < TARGET_FILTERED_RESULTS) {
      const nextRaw = await fetchRawTracks(
        '/tracks/search',
        { query: trimmed, offset: currentOffset, limit, sort_method: 'recent' },
        signal,
      );
      currentOffset += nextRaw.length;
      hasMore = nextRaw.length >= limit;
      nextRaw.sort((a, b) => scoreSearchMatch(b, queryLower) - scoreSearchMatch(a, queryLower));
      collectFilteredTracks(nextRaw, verifiedOnly, seenIds, collected);
    }

    return {
      tracks: collected,
      hasMore,
      nextOffset: currentOffset,
    };
  }

  const collected: Song[] = [];
  const seenIds = new Set<string>();
  let currentOffset = offset;
  let hasMore = true;

  while (hasMore && collected.length < TARGET_FILTERED_RESULTS) {
    const nextRaw = await fetchRawTracks(
      '/tracks/search',
      { query: trimmed, offset: currentOffset, limit, sort_method: 'recent' },
      signal,
    );
    currentOffset += nextRaw.length;
    hasMore = nextRaw.length >= limit;
    nextRaw.sort((a, b) => scoreSearchMatch(b, queryLower) - scoreSearchMatch(a, queryLower));
    collectFilteredTracks(nextRaw, verifiedOnly, seenIds, collected);
    if (collected.length >= TARGET_FILTERED_RESULTS) {
      break;
    }
  }

  return {
    tracks: collected,
    hasMore,
    nextOffset: currentOffset,
  };
}
