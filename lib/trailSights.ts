/** Named places along a trail (migration 059), cleaned up for a short list. Pure. */
export interface TrailSight {
  name: string;
  kind: 'summit' | 'waterfall' | 'lake';
  /** Along the mapped line, from its start. */
  atM: number;
}

const KINDS = new Set(['summit', 'waterfall', 'lake']);
const MAX = 4;
/** What people hike for, first. */
const WEIGHT = { waterfall: 0, summit: 1, lake: 2 } as const;

/** "Bridal Veil Falls-Lower Cascade" and "Bridal Veil Falls" are one stop. */
const stem = (name: string) => name.split(/\s*[-–(,]/)[0].trim().toLowerCase();

export function trailSights(rows: unknown): TrailSight[] {
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  const found: TrailSight[] = [];
  const clean = rows.flatMap((row: Record<string, unknown> | null) => {
    const atM = Number(row?.at_m);
    if (typeof row?.name !== 'string' || !row.name.trim() || !KINDS.has(String(row.kind)) || row.at_m == null || !Number.isFinite(atM)) return [];
    return [{ name: row.name.trim(), kind: row.kind as TrailSight['kind'], atM }];
  });
  // Shortest name first, so the plain one stands for its variants.
  for (const sight of [...clean].sort((a, b) => a.name.length - b.name.length)) {
    const key = `${sight.kind}:${stem(sight.name)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ ...sight, name: sight.name.split(/\s*[-–]/)[0].trim() || sight.name });
  }
  return found
    .sort((a, b) => WEIGHT[a.kind] - WEIGHT[b.kind] || a.atM - b.atM)
    .slice(0, MAX)
    .sort((a, b) => a.atM - b.atM);
}
