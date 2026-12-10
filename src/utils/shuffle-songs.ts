import type { Song } from '@/types/music';

export function shuffleSongs(songs: Song[], currentSongId: string | null): Song[] {
  const shuffled = [...songs];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }

  if (shuffled.length > 1 && shuffled[0].id === currentSongId) {
    const nextIndex = 1 + Math.floor(Math.random() * (shuffled.length - 1));
    [shuffled[0], shuffled[nextIndex]] = [shuffled[nextIndex], shuffled[0]];
  }

  return shuffled;
}
