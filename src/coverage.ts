// A flat digital interval can also be intentional silence. It is never proof of failure.
export function flatIntervals(pcm: Float32Array, rate: number, offset: number) {
  const gaps: { start: number; end: number }[] = [];
  let first = -1;
  for (let i = 0; i <= pcm.length; i++) {
    if (i < pcm.length && pcm[i] === 0) {
      if (first < 0) first = i;
      continue;
    }
    if (first >= 0 && i - first >= rate * 4)
      gaps.push({ start: offset + first / rate, end: offset + i / rate });
    first = -1;
  }
  return gaps;
}
