import { setAudioModeAsync } from 'expo-audio';

type PauseHandler = () => void | Promise<void>;

let pauseMainPlayerHandler: PauseHandler | null = null;
let pauseDjDecksHandler: PauseHandler | null = null;
let djModeActive = false;

export function registerMainPlayerPauseHandler(handler: PauseHandler): () => void {
  pauseMainPlayerHandler = handler;
  return () => {
    if (pauseMainPlayerHandler === handler) {
      pauseMainPlayerHandler = null;
    }
  };
}

export function registerDjDecksPauseHandler(handler: PauseHandler): () => void {
  pauseDjDecksHandler = handler;
  return () => {
    if (pauseDjDecksHandler === handler) {
      pauseDjDecksHandler = null;
    }
  };
}

/**
 * Enters DJ audio mode (`mixWithOthers`) so both decks can play simultaneously
 * without pausing each other, and pauses the main player if active.
 */
export async function activateDjMode(): Promise<void> {
  if (djModeActive) {
    return;
  }
  djModeActive = true;
  await pauseMainPlayerHandler?.();
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'mixWithOthers',
  });
}

/**
 * Restores the main player's `doNotMix` interruption mode when leaving DJ mode.
 */
export async function deactivateDjMode(): Promise<void> {
  if (!djModeActive) {
    return;
  }
  djModeActive = false;
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'doNotMix',
  });
}

/** Called when a DJ deck starts playback so the main player pauses. */
export async function notifyDjDeckStarted(): Promise<void> {
  await pauseMainPlayerHandler?.();
}

/**
 * Called when the main player starts or resumes playback so both DJ decks pause
 * and normal `doNotMix` mode is restored if needed. No-op outside DJ mode.
 */
export async function notifyMainPlaybackStarted(): Promise<void> {
  if (!djModeActive) {
    return;
  }
  await pauseDjDecksHandler?.();
  await deactivateDjMode();
}
