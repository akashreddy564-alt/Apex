import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { FlyoverView } from '@/components/flyover/FlyoverView';
import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import { mapPins, pinsMessage, pinsScript, readMapMessage, resultsMapHtml } from '@/lib/resultsMap';
import type { TrailHit } from '@/lib/trailSearchRules';
import { fonts } from '@/theme/tokens';

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
/** Opened by hand: room to look around. */
const HEIGHT = 340;
/** Open by itself above the list: enough to see where the trails are without pushing the list off the screen. */
const HEIGHT_AUTO = 230;

/** True when this build can draw the map at all. */
export const canShowMap = Boolean(MAPBOX_TOKEN);

interface ResultsMapProps {
  trails: TrailHit[];
  /** The place searched, or the hiker. */
  center: [number, number] | null;
  onOpen: (id: string) => void;
  /** It opened by itself (the hiker's saved choice), so it stays shorter. */
  compact?: boolean;
}

/**
 * The results as pins on a map, well-known trails larger and in the accent
 * color. The list stays under it, so a screen reader loses nothing: the map
 * itself is hidden from it.
 */
export function ResultsMap({ trails, center, onOpen, compact = false }: ResultsMapProps) {
  const c = useColors();
  const dark = useResolvedAppearance() === 'dark';
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const pins = useMemo(() => mapPins(trails), [trails]);
  // The page is built once (and again only for a new appearance); new results
  // are sent to it, so a chip tap moves the pins instead of reloading Mapbox.
  const latest = useRef({ pins, center });
  latest.current = { pins, center };
  /** What the page on screen was built with. */
  const first = useRef(latest.current);
  const html = useMemo(
    () =>
      resultsMapHtml(
        MAPBOX_TOKEN ?? '',
        latest.current.pins,
        latest.current.center,
        { known: c.climb, other: c.distance, center: c.distance, bg: c.surface, card: c.surface, text: c.fg, muted: c.fgMuted },
        dark,
      ),
    // Colors only change with the appearance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dark],
  );
  useEffect(() => {
    setReady(false);
    first.current = latest.current;
  }, [html]);
  // Only once the page is ready to take them; a change while it loads goes when it's ready.
  const send = useMemo(
    () => (!ready || pins === first.current.pins ? null : { script: pinsScript(pins, center), message: pinsMessage(pins, center) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, pins, center?.[0], center?.[1]],
  );

  if (!MAPBOX_TOKEN) return null;
  return (
    <View
      style={{ height: compact ? HEIGHT_AUTO : HEIGHT, marginTop: 12, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface }}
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
            send={send}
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
