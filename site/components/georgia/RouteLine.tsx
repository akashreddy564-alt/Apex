/** The trail's real line from the Apex map. Hikes without one get their height rings instead. */
export function RouteLine({ route, draw = false, className }: { route: string | null; draw?: boolean; className?: string }) {
  return (
    <svg aria-hidden className={className} fill="none" viewBox="0 0 160 100">
      {route ? (
        <path
          className={draw ? "route-draw" : undefined}
          d={route}
          pathLength={1}
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.6}
        />
      ) : (
        [12, 22, 33, 45].map((r) => (
          <path
            d={`M${80 - r * 1.35} ${52}C${80 - r * 1.2} ${52 - r * 1.05} ${80 + r * 0.7} ${50 - r * 1.15} ${80 + r * 1.3} ${50 - r * 0.2}S${80 - r * 1.5} ${54 + r * 1.1} ${80 - r * 1.35} 52Z`}
            key={r}
            opacity={0.55}
            stroke="currentColor"
            strokeWidth={1.6}
          />
        ))
      )}
    </svg>
  );
}
