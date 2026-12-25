import { useState } from 'react';
import { Text } from 'react-native';

import { BottomPanel, PanelRow } from '@/components/trail/BottomPanel';
import { useColors } from '@/hooks/useColors';
import { useTrailSights } from '@/hooks/useTrailSights';
import { isCatalogTrail } from '@/lib/catalog';
import { saveGpx } from '@/lib/saveGpx';
import { gpxFileName, trailGpx } from '@/lib/trailGpx';
import { isParkNetwork } from '@/lib/trailPlan';
import { fonts } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

const KIND = { summit: 'Summit', waterfall: 'Waterfall', lake: 'Lake' } as const;

/** A park entry maps one path of many: as a file it would send you down the wrong one. */
export const hasGpx = (trail: Trail): boolean => !isParkNetwork(trail) && (trail.path?.coordinates?.length ?? 0) >= 2;

/**
 * Sends the trail to a watch or another map app. A phone has nothing of its own
 * that opens a GPX file, so this says where it goes before the share sheet does.
 */
export function GpxPanel({ trail, open, onClose }: { trail: Trail; open: boolean; onClose: () => void }) {
  const c = useColors();
  const [failed, setFailed] = useState(false);
  const sights = useTrailSights(trail.id, isCatalogTrail(trail) && hasGpx(trail)).data ?? [];

  const send = async () => {
    setFailed(false);
    try {
      const gpx = trailGpx(trail, sights.map((s) => ({ name: s.name, kind: KIND[s.kind], atM: s.atM })));
      if (!gpx) throw new Error('no route');
      await saveGpx(gpxFileName(trail.name), gpx);
      onClose();
    } catch {
      setFailed(true);
    }
  };

  const step = (title: string, detail: string) => (
    <Text key={title} style={{ color: c.fg2, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21 }}>
      <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold }}>{title}</Text> {detail}
    </Text>
  );
  return (
    <BottomPanel title="Send to a watch or app" note="This sends the route as a GPX file. Your phone can’t open one by itself, so pick the app you hike with." open={open} onClose={onClose}>
      {step('Garmin, COROS, Suunto:', 'pick the watch’s app, then sync it to your watch.')}
      {step('Apple Watch:', 'pick a hiking app on your watch that takes GPX files, such as WorkOutDoors.')}
      {step('Another map app:', 'pick it from the list. If it isn’t there, tap More.')}
      <PanelRow accent title="Choose the app" detail="Or Save to Files to keep the file" onPress={() => void send()} />
      {failed ? <Text accessibilityLiveRegion="polite" style={{ color: c.disliked, fontFamily: fonts.ui, fontSize: 14 }}>Couldn’t make the file. Try again.</Text> : null}
    </BottomPanel>
  );
}
