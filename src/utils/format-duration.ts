export function formatDuration(duration: number | null): string {
  if (duration === null || !Number.isFinite(duration) || duration < 0) {
    return '--:--';
  }

  const totalSeconds = Math.floor(duration);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  const minutes = Math.floor(totalSeconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}:${String(minutes % 60).padStart(2, '0')}:${seconds}`;
  }

  return `${minutes}:${seconds}`;
}
