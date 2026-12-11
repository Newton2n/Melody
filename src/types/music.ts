export type SongSource = 'local' | 'online';

export interface Song {
  id: string;
  uri: string;
  filename: string | null;
  title: string;
  artist: string | null;
  album: string | null;
  albumId: string | null;
  duration: number | null;
  artworkUri: string | null;
  dateAdded: number | null;
  source?: SongSource;
}
