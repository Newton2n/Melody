import TrackPlayer, { Event } from 'react-native-track-player';

import { pause, play, seekTo, skipToNext, skipToPrevious, stop } from './audio-player';

async function handleRemoteAction(action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch (error) {
    console.error('Remote playback command failed.', error);
  }
}

export async function playbackService(): Promise<void> {
  TrackPlayer.addEventListener(Event.RemotePlay, () => handleRemoteAction(play));
  TrackPlayer.addEventListener(Event.RemotePause, () => handleRemoteAction(pause));
  TrackPlayer.addEventListener(Event.RemoteStop, () => handleRemoteAction(stop));
  TrackPlayer.addEventListener(Event.RemoteNext, () => handleRemoteAction(skipToNext));
  TrackPlayer.addEventListener(Event.RemotePrevious, () => handleRemoteAction(skipToPrevious));
  TrackPlayer.addEventListener(Event.RemoteSeek, ({ position }) =>
    handleRemoteAction(() => seekTo(position)),
  );
}
