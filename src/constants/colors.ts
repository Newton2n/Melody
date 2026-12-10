/**
 * Melody color palette.
 *
 * Black is the dominant color. Red is reserved for active playback,
 * selection, progress, and primary actions. Supporting grays handle the
 * rest of the hierarchy.
 */
export const Colors = {
  // Base
  background: '#000000',
  surface: '#111111',
  surfaceRaised: '#181818',
  border: '#292929',
  borderSubtle: '#1A1A1A',

  // Typography
  text: '#FFFFFF',
  secondary: '#A1A1A1',
  muted: '#777777',
  disabled: '#525252',

  // Brand reds
  accent: '#BC0202',
  accentDeep: '#830000',
  accentSoft: 'rgba(188, 2, 2, 0.12)',
  accentBorder: 'rgba(188, 2, 2, 0.38)',

  // Text and controls on deep-red surfaces
  onAccent: '#FFFFFF',
  onAccentMuted: 'rgba(255, 255, 255, 0.72)',
  onAccentBorder: 'rgba(255, 255, 255, 0.16)',
  onAccentFill: 'rgba(255, 255, 255, 0.16)',
  onAccentTrack: 'rgba(255, 255, 255, 0.26)',

  // Utility
  overlay: 'rgba(0, 0, 0, 0.72)',
  ripple: 'rgba(255, 255, 255, 0.06)',
  mediaBorder: 'rgba(255, 255, 255, 0.08)',
} as const;
