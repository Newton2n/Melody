export interface Song {
  id: string;
  uri: string;
  filename: string;
  title: string;
  artist: string | null;
  album: string | null;
  duration: number | null;
  artworkUri: string | null;
  dateAdded: number | null;
}
