import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SharePlanSheet } from '@/components/trail/SharePlanSheet';
import { useColors } from '@/hooks/useColors';
import { useTrailSights } from '@/hooks/useTrailSights';
import { isCatalogTrail } from '@/lib/catalog';
import { saveGpx } from '@/lib/saveGpx';
import { gpxFileName, trailGpx } from '@/lib/trailGpx';
import { isParkNetwork } from '@/lib/trailPlan';
import { cardStyle, fonts } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

const KIND = { summit: 'Summit', waterfall: 'Waterfall', lake: 'Lake' } as const;

/** The trail as a file for a watch or another map app, and your plan for someone at home. */
export function TakeItWithYou({
  trail,
  distanceKm,
  gainM,
  seconds,
}: {
  trail: Trail;
  distanceKm: number | null;
  gainM: number | null;
  seconds: number | null;
}) {
  const c = useColors();
  const [planning, setPlanning] = useState(false);
  const [failed, setFailed] = useState(false);
  const park = isParkNetwork(trail);
  const sights = useTrailSights(trail.id, isCatalogTrail(trail) && !park).data ?? [];
  // A park entry maps one path of many: as a file it would send you down the wrong one.
  const canSave = !park && (trail.path?.coordinates?.length ?? 0) >= 2;

  const save = async () => {
    setFailed(false);
    try {
      const gpx = trailGpx(trail, sights.map((s) => ({ name: s.name, kind: KIND[s.kind], atM: s.atM })));
      if (gpx) await saveGpx(gpxFileName(trail.name), gpx);
    } catch {
      setFailed(true);
    }
  };

  const button = (label: string, a11yLabel: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      onPress={onPress}
      style={({ pressed }) => ({ flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, borderWidth: 1, borderColor: c.border, opacity: pressed ? 0.7 : 1 })}
    >
      <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[cardStyle(c), { gap: 12 }]}>
      <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 17 }}>
        Take it with you
      </Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {canSave ? button('GPX file', 'Save this trail as a GPX file', () => void save()) : null}
        {button('Share plan', 'Share your plan with someone', () => setPlanning(true))}
      </View>
      <Text style={{ color: failed ? c.climb : c.fgMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 }}>
        {failed
          ? 'Couldn’t save the file. Try again.'
          : canSave
            ? 'GPX opens on a watch or in another map app, and works there with no signal.'
            : 'Tell someone when you start and when you’ll be back.'}
      </Text>
      <SharePlanSheet trail={trail} distanceKm={distanceKm} gainM={gainM} seconds={seconds} open={planning} onClose={() => setPlanning(false)} />
    </View>
  );
}
