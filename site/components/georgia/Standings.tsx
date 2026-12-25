import { GEORGIA } from "@/lib/georgia";
import { NEEDED, type Results } from "@/lib/georgiaApi";

const BY_ID = new Map(GEORGIA.map((hike) => [hike.id, hike]));

/** Your biggest disagreement with everyone else, in one line. Null when there isn't one worth saying. */
export function disagreement(mine: readonly string[], results: Results | null): string | null {
  if (!results || results.standings.length === 0 || mine.length < 3) return null;
  // Everyone's order, cut down to the hikes you've done, so the places compare.
  const theirs = results.standings.flatMap((row) => {
    const slug = BY_ID.get(row.id)?.slug;
    return slug && mine.includes(slug) ? [slug] : [];
  });
  let best: { slug: string; gap: number } | null = null;
  mine.forEach((slug, i) => {
    const at = theirs.indexOf(slug);
    if (at >= 0 && Math.abs(at - i) > Math.abs(best?.gap ?? 1)) best = { slug, gap: at - i };
  });
  if (!best) return null;
  const { slug, gap } = best as { slug: string; gap: number };
  const name = GEORGIA.find((hike) => hike.slug === slug)!.name;
  return gap > 0 ? `You rate ${name} higher than most of Georgia does.` : `Most of Georgia rates ${name} higher than you do.`;
}

/** Everyone's lists added up, or how many more it takes. Never made-up numbers. */
export function Standings({ results, mine }: { results: Results | null; mine: readonly string[] }) {
  if (!results) return <p className="mt-3 text-[1rem] text-muted-ink">Couldn’t load Georgia’s ranking. Try again in a minute.</p>;
  if (results.standings.length === 0) {
    const left = Math.max(1, NEEDED - results.ballots);
    return (
      <p className="mt-3 max-w-[38ch] text-[1rem] text-muted-ink leading-relaxed">
        It opens at {NEEDED} lists. {results.ballots > 0 ? `${results.ballots} in, ${left} to go.` : "Yours could be the first."}
      </p>
    );
  }
  return (
    <div>
      <p className="mt-2 text-[15px] text-muted-ink tabular-nums">
        From {results.ballots.toLocaleString("en-US")} hikers’ lists
      </p>
      <ol className="mt-3">
        {results.standings.slice(0, 10).map((row) => {
          const hike = BY_ID.get(row.id);
          if (!hike) return null;
          return (
            <li className="flex items-center gap-4 border-line border-t py-3" key={row.id}>
              <span className="w-6 font-display font-extrabold text-[1.15rem] text-climb tabular-nums">{row.place}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-display font-bold text-[1.08rem] leading-tight tracking-[-0.015em]">{hike.name}</span>
                <span className="text-[13px] text-muted-ink">{mine.includes(hike.slug) ? `${hike.place} · your no. ${mine.indexOf(hike.slug) + 1}` : hike.place}</span>
              </span>
              <span className="text-right text-[13px] text-muted-ink tabular-nums">wins {row.score}%</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
