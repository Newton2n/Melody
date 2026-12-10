import TrackPlayer from 'react-native-track-player';

import { playbackService } from '@/services/playback-service';

export function registerPlaybackService(): void {
  TrackPlayer.registerPlaybackService(() => playbackService);
}
