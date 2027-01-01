import type { LonLat } from "@/lib/import/measure";

/** The hike's own shape, drawn from the file while it's being looked at. It's never sent anywhere. */
export function Outline({ line, className }: { line: LonLat[]; className?: string }) {
  if (line.length < 2) return <span aria-hidden className={className} />;
  const squeeze = Math.cos((line[0]![1] * Math.PI) / 180);
  const xs = line.map((p) => p[0] * squeeze);
  const ys = line.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const size = Math.max(x1 - x0, y1 - y0) || 1;
  const at = (i: number) => `${(4 + ((xs[i]! - x0 + (size - (x1 - x0)) / 2) / size) * 40).toFixed(1)} ${(44 - ((ys[i]! - y0 + (size - (y1 - y0)) / 2) / size) * 40).toFixed(1)}`;
  return (
    <svg aria-hidden className={className} viewBox="0 0 48 48">
      <path d={`M${line.map((_, i) => at(i)).join("L")}`} fill="none" stroke="#94552a" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
    </svg>
  );
}
