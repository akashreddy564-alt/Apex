/** Small repeatable randomness, so a club or a hike always gets the same picture. */
export function dice(text: string) {
  let s = Array.from(text).reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619), 2166136261);
  // mulberry32
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A mountain skyline from left to right: `[x, height]`, both 0 to 1. */
export function skyline(text: string, peaks: number, low = 0.25): [number, number][] {
  const roll = dice(text);
  const points: [number, number][] = [[0, low + roll() * 0.25]];
  for (let i = 0; i < peaks; i++) {
    const at = (i + 0.5 + (roll() - 0.5) * 0.5) / peaks;
    const high = 0.55 + roll() * 0.45;
    // A shoulder on one side keeps it from looking like a saw.
    if (roll() > 0.4) points.push([at - 0.22 / peaks, high * (0.68 + roll() * 0.12)]);
    points.push([at, high]);
    if (roll() > 0.55) points.push([at + 0.2 / peaks, high * (0.7 + roll() * 0.12)]);
    points.push([(i + 1) / peaks, low + roll() * 0.25]);
  }
  return points.sort((a, b) => a[0] - b[0]);
}

export function landPath(points: [number, number][], w: number, h: number, base = h): string {
  return `${points.map(([x, y], i) => `${i ? "L" : "M"}${(x * w).toFixed(1)} ${(h - y * h).toFixed(1)}`).join("")}L${w} ${base}L0 ${base}Z`;
}
