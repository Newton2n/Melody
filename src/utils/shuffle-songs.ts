export function shuffleIndices(length: number, firstIndex = -1): number[] {
  const shuffled = Array.from({ length }, (_, index) => index);
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }

  if (firstIndex >= 0 && firstIndex < length) {
    const position = shuffled.indexOf(firstIndex);
    if (position > 0) {
      [shuffled[0], shuffled[position]] = [shuffled[position], shuffled[0]];
    }
  }

  return shuffled;
}
