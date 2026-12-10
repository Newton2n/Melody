import type { Song } from '@/types/music';

export type SongSortMode = 'shuffle' | 'nameAsc' | 'nameDesc' | 'newest' | 'oldest';

export const SongSortOptions: { label: string; value: SongSortMode }[] = [
  { label: 'Shuffle', value: 'shuffle' },
  { label: 'Name: A to Z', value: 'nameAsc' },
  { label: 'Name: Z to A', value: 'nameDesc' },
  { label: 'Date added: Newest first', value: 'newest' },
  { label: 'Date added: Oldest first', value: 'oldest' },
];

const titleCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function sortSongs(
  songs: Song[],
  mode: SongSortMode,
  shuffleOrder: string[] = [],
): Song[] {
  const indexedSongs = songs.map((song, index) => ({ song, index }));

  if (mode === 'shuffle') {
    const positions = new Map(shuffleOrder.map((id, index) => [id, index]));
    return indexedSongs
      .sort(
        (first, second) =>
          (positions.get(first.song.id) ?? Number.MAX_SAFE_INTEGER) -
            (positions.get(second.song.id) ?? Number.MAX_SAFE_INTEGER) ||
          first.index - second.index,
      )
      .map(({ song }) => song);
  }

  if (mode === 'nameAsc' || mode === 'nameDesc') {
    const direction = mode === 'nameAsc' ? 1 : -1;
    return indexedSongs
      .sort(
        (first, second) =>
          direction * titleCollator.compare(first.song.title, second.song.title) ||
          first.index - second.index,
      )
      .map(({ song }) => song);
  }

  const direction = mode === 'newest' ? -1 : 1;
  return indexedSongs
    .sort((first, second) => {
      const firstAdded = first.song.dateAdded;
      const secondAdded = second.song.dateAdded;
      if (firstAdded === null && secondAdded !== null) {
        return 1;
      }
      if (firstAdded !== null && secondAdded === null) {
        return -1;
      }
      if (firstAdded === null || secondAdded === null) {
        return first.index - second.index;
      }
      return direction * (firstAdded - secondAdded) || first.index - second.index;
    })
    .map(({ song }) => song);
}
