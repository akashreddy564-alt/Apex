import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { FlyoverView } from '@/components/flyover/FlyoverView';
import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import { mapPins, readMapMessage, resultsMapHtml } from '@/lib/resultsMap';
import type { TrailHit } from '@/lib/trailSearchRules';
import { fonts } from '@/theme/tokens';

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
const HEIGHT = 340;

/** True when this build can draw the map at all. */
export const canShowMap = Boolean(MAPBOX_TOKEN);

interface ResultsMapProps {
  trails: TrailHit[];
  /** The place searched, or the hiker. */
  center: [number, number] | null;
  onOpen: (id: string) => void;
}

/**
 * The results as pins on a map, well-known trails larger and in the accent
 * color. The list stays under it, so a screen reader loses nothing: the map
 * itself is hidden from it.
 */
export function ResultsMap({ trails, center, onOpen }: ResultsMapProps) {
  const c = useColors();
  const dark = useResolvedAppearance() === 'dark';
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const pins = useMemo(() => mapPins(trails), [trails]);
  const html = useMemo(
    () =>
      resultsMapHtml(
        MAPBOX_TOKEN ?? '',
        pins,
        center,
        { known: c.climb, other: c.distance, center: c.distance, bg: c.surface, card: c.surface, text: c.fg, muted: c.fgMuted },
        dark,
      ),
    // A new list redraws the map; colors only change with the appearance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pins, center?.[0], center?.[1], dark],
  );

  // A new list loads a new page.
  useEffect(() => setReady(false), [html]);

  if (!MAPBOX_TOKEN) return null;
  return (
    <View
      style={{ height: HEIGHT, marginTop: 12, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface }}
    >
      {failed ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, textAlign: 'center' }}>
            Couldn’t load the map. The list below has every trail.
          </Text>
        </View>
      ) : (
        <>
          <FlyoverView
            html={html}
            background={c.surface}
            onMessage={(data) => {
              const msg = readMapMessage(data);
              if (msg?.type === 'open') onOpen(msg.id);
              if (msg?.type === 'ready') setReady(true);
              if (msg?.type === 'error') setFailed(true);
            }}
          />
          {ready ? null : (
            // The map's code and tiles can take a few seconds on a slow connection.
            <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>Loading map…</Text>
            </View>
          )}
        </>
      )}
    </View>
  );
}
