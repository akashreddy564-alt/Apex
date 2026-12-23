import { Text, View } from 'react-native';

import { ReasonLine } from '@/components/motion';
import { Segmented } from '@/components/social/Segmented';
import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import { formatDistance, formatElevation } from '@/lib/format';
import { difficultyReasons } from '@/lib/reasons';
import type { TrailHeadline } from '@/lib/trailHeadline';
import { timeLabel, type HikeMode } from '@/lib/trailPlan';
import { cardStyle, difficultyRamp, fonts, numericStyle } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

const STEPS = 5;
const BAR = 8;

/** Who each level suits, after the Park Service's own descriptions. */
const SUITS = [
  'Fine for anyone who enjoys a walk.',
  'A bit of a challenge if you’re new to hiking.',
  'Hard work unless you hike regularly.',
  'A challenge for most hikers.',
  'For fit hikers who come prepared.',
] as const;

const MODES = [
  { value: 'round', label: 'There and back' },
  { value: 'oneway', label: 'One way' },
] as const;

/** Five steps from green to red-brown, filled to this trail's, which is ringed. */
function RatingBar({ level, label }: { level: number; label: string }) {
  const c = useColors();
  const ramp = difficultyRamp[useResolvedAppearance()];
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Difficulty: ${label}`}
      accessibilityValue={{ min: 1, max: STEPS, now: level + 1, text: `${level + 1} of ${STEPS}` }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 3, height: BAR + 6 }}
    >
      {ramp.map((color, i) => (
        <View
          key={color}
          style={{ flex: 1, borderRadius: 4, padding: i === level ? 1 : 0, borderWidth: i === level ? 2 : 0, borderColor: c.fg }}
        >
          <View style={{ height: BAR, borderRadius: 2, backgroundColor: i <= level ? color : c.raised }} />
        </View>
      ))}
    </View>
  );
}

function Figure({ label, value, color }: { label: string; value: string; color: string }) {
  const c = useColors();
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={`${label}, ${value}`} style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12 }}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ ...numericStyle('semibold'), fontSize: 21, color }}>
        {value}
      </Text>
    </View>
  );
}

/**
 * The answer to "should I hike this?": how hard, how long, how much climbing
 * and about how much time, with why. The numbers are the trail's own when they
 * can be trusted, else what hikers recorded, and the card says which.
 */
export function TrailSummary({
  trail,
  headline,
  onMode,
}: {
  trail: Trail;
  headline: TrailHeadline;
  onMode: (mode: HikeMode) => void;
}) {
  const c = useColors();
  const { distanceKm, gainM, seconds, rating, mode, source, profile } = headline;
  const muted = { color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 } as const;

  if (source === 'none') {
    return (
      <View style={[cardStyle(c), { gap: 4 }]}>
        <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 17 }}>No rating here yet</Text>
        <Text style={{ ...muted, fontSize: 14, lineHeight: 20 }}>{headline.note}</Text>
      </View>
    );
  }

  const reasons =
    source === 'trail' && rating
      ? difficultyReasons({
          distance_km: distanceKm,
          elevation_gain_m: gainM,
          peak_elevation_m: trail.peak_elevation_m,
          elevation_profile: profile,
        }).slice(1)
      : [];

  return (
    <View style={[cardStyle(c), { gap: 14 }]}>
      {rating ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
            <Text style={{ flex: 1, color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 22, letterSpacing: -0.4 }}>{rating.label}</Text>
            <Text style={muted}>
              <Text style={{ ...numericStyle('semibold'), color: c.fg }}>{Math.round(rating.score)}</Text> NPS rating
            </Text>
          </View>
          <RatingBar level={rating.level} label={rating.label} />
          <Text style={{ ...muted, color: c.fg2, fontSize: 14 }}>
            {SUITS[rating.level]}
            {headline.steep ? ' Steep for its length, so it may feel harder.' : ''}
          </Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 12 }}>
        {distanceKm != null ? <Figure label="Length" value={formatDistance(distanceKm)} color={c.distance} /> : null}
        {gainM != null ? <Figure label="Climb" value={formatElevation(gainM)} color={c.climb} /> : null}
        {seconds != null ? <Figure label={source === 'trail' ? 'Walking time' : 'Time'} value={timeLabel(seconds)} color={c.fg} /> : null}
      </View>

      {mode ? <Segmented options={MODES} value={mode} onChange={onMode} /> : null}
      {headline.note ? <Text style={muted}>{headline.note}</Text> : null}

      {reasons.length > 0 ? (
        <View>
          {reasons.map((r, i) => (
            <ReasonLine key={r.value + r.text} value={r.value} text={r.text} first={i === 0} tone={c.climb} />
          ))}
        </View>
      ) : null}

      {rating ? (
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12, lineHeight: 17 }}>
          Worked out with a National Park Service formula from length and climb. It doesn’t count rough or exposed ground
          {source === 'trail' ? ', and the time leaves out breaks.' : '.'}
        </Text>
      ) : null}
    </View>
  );
}
