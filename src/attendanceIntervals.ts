export function coveredAttendanceMinutes(windows: readonly { start: number; end: number }[]) {
  const sorted = [...windows].sort((left, right) => left.start - right.start);
  let total = 0;
  let coveredThrough = -Infinity;
  for (const { start, end } of sorted) {
    if (end <= coveredThrough) continue;
    total += end - Math.max(start, coveredThrough);
    coveredThrough = end;
  }
  return total;
}
