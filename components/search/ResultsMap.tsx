import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { FlyoverView } from '@/components/flyover/FlyoverView';
import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import { type MapCenter, mapPins, pinsMessage, pinsScript, readMapMessage, resultsMapHtml } from '@/lib/resultsMap';
import type { TrailHit } from '@/lib/trailSearchRules';
import { fonts } from '@/theme/tokens';

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
/** Room to look around, with the first trails of the list still on the screen. */
const HEIGHT = 270;

/** The blue every phone map uses for "you are here". Nothing else on the map is blue. */
const YOU = '#1A7CFF';

/** True when this build can draw the map at all. */
export const canShowMap = Boolean(MAPBOX_TOKEN);

interface ResultsMapProps {
  trails: TrailHit[];
  /** The place searched, or the hiker. */
  center: MapCenter | null;
  onOpen: (id: string) => void;
}

/**
 * The results as pins on a map, well-known trails larger, and the
 * hiker as the one blue dot. The list stays under it, so a screen reader loses nothing: the map
 * itself is hidden from it.
 */
export function ResultsMap({ trails, center, onOpen }: ResultsMapProps) {
  const c = useColors();
  const dark = useResolvedAppearance() === 'dark';
  const [failed, setFailed] = useState(false);
  /** The page can take pins; its map may still be loading. */
  const [booted, setBooted] = useState(false);
  const [ready, setReady] = useState(false);
  const pins = useMemo(() => mapPins(trails), [trails]);
  // The page is built once (and again only for a new appearance); new results
  // are sent to it, so a chip tap moves the pins instead of reloading Mapbox.
  const latest = useRef({ pins, center });
  latest.current = { pins, center };
  const html = useMemo(
    () =>
      resultsMapHtml(
        MAPBOX_TOKEN ?? '',
        latest.current.pins,
        latest.current.center,
        { trail: c.climb, you: YOU, bg: c.surface, card: c.surface, text: c.fg, muted: c.fgMuted },
        dark,
      ),
    // Colors only change with the appearance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dark],
  );
  useEffect(() => {
    setBooted(false);
    setReady(false);
  }, [html]);
  // As soon as the page can take them, so the map opens in the right place. With
  // nothing to show yet, it waits a moment for this instead of loading the whole country.
  const send = useMemo(
    () => (!booted || (pins.length === 0 && !center) ? null : { script: pinsScript(pins, center), message: pinsMessage(pins, center) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [booted, pins, center?.point[0], center?.point[1], center?.you],
  );

  if (!MAPBOX_TOKEN) return null;
  return (
    <View
      // Without a signal it's only a line of text, so the list isn't pushed down by an empty box.
      style={{ height: failed ? undefined : HEIGHT, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface }}
    >
      {failed ? (
        <View style={{ minHeight: 54, justifyContent: 'center', paddingVertical: 14, paddingLeft: 14, paddingRight: 110 }}>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>
            Couldn’t load the map. The trails are below.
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
              if (msg?.type === 'boot') setBooted(true);
              if (msg?.type === 'ready') setReady(true);
              if (msg?.type === 'error') setFailed(true);
            }}
          />
          {ready ? null : (
            <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14 }}>Loading map…</Text>
            </View>
          )}
        </>
      )}
    </View>
  );
}
