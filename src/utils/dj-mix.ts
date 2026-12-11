/**
 * Computes equal-power crossfade gains for a normalized crossfader position
 * in [0, 1] (0 = full Deck A, 0.5 = center, 1 = full Deck B).
 */
export function computeEqualPowerGains(crossfader: number): {
  gainA: number;
  gainB: number;
} {
  const clamped = Math.max(0, Math.min(1, crossfader));
  const angle = clamped * Math.PI * 0.5;
  return {
    gainA: Math.cos(angle),
    gainB: Math.sin(angle),
  };
}

export function computeDeckOutputVolume(
  deckVolume: number,
  masterVolume: number,
  crossfadeGain: number,
): number {
  const output = deckVolume * masterVolume * crossfadeGain;
  return Math.max(0, Math.min(1, Number.isFinite(output) ? output : 0));
}
