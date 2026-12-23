import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polyline, Rect, Stop } from 'react-native-svg';
import type { SharedValue } from 'react-native-reanimated';

import { MapPill } from '@/components/trail/MapPill';
import { RouteDot } from '@/components/trail/TrailHero';
import { TrailMap } from '@/components/trail/TrailMap';
import { useColors } from '@/hooks/useColors';
import { TOPO_ROUTE, coverFrame, framedMapUrl, projectOnCover } from '@/lib/trailCover';
import type { MapLook } from '@/lib/topoMap';
import type { GeoJSONLineString } from '@/types/trail';

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;

/**
 * The trail on a topo or satellite map. A still picture, so the page scrolls
 * freely over it; a tap opens the map you can move. The elevation chart's
 * position shows on it.
 */
export function TrailMapTop({
  path,
  along,
  width,
  height,
  top = 12,
  onOpen,
}: {
  path: GeoJSONLineString;
  along: SharedValue<number>;
  width: number;
  height: number;
  /** Where the buttons start: below the status bar at the top of a screen. */
  top?: number;
  onOpen: (look: MapLook) => void;
}) {
  const c = useColors();
  const [look, setLook] = useState<MapLook>('topo');
  const [failed, setFailed] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const size = useMemo(() => ({ width: Math.min(640, Math.round(width)), height: Math.min(640, Math.round(height)) }), [width, height]);
  const frame = useMemo(() => coverFrame(path, size, 56), [path, size]);
  const uri = useMemo(() => (frame ? framedMapUrl(path, MAPBOX_TOKEN, frame, look) : null), [path, frame, look]);

  const outline = useMemo(
    () => (frame ? projectOnCover(path.coordinates, frame).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') : ''),
    [path, frame],
  );

  // No signal and no saved copy: the plain line still shows the shape of the walk.
  if (!frame || !uri || failed === uri) {
    return (
      <View style={{ height, justifyContent: 'center', paddingHorizontal: 16, paddingTop: top, backgroundColor: c.bg }}>
        <TrailMap canonical={path} />
      </View>
    );
  }
  return (
    <View style={{ height, backgroundColor: c.surface, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Map of the trail. Opens the full map" onPress={() => onOpen(look)} style={StyleSheet.absoluteFill}>
        {/* The first map of a trail takes Mapbox a few seconds: the route is there meanwhile, where the map will put it. */}
        {shown ? null : (
          <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${frame.width} ${frame.height}`} preserveAspectRatio="xMidYMid slice">
            <Polyline points={outline} fill="none" stroke={TOPO_ROUTE} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
          </Svg>
        )}
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          priority="high"
          accessible={false}
          onLoad={() => setShown(true)}
          onError={() => setFailed(uri)}
        />
        <RouteDot path={path} frame={frame} along={along} />
        {/* At the top of a screen the back arrow sits on the map: a fade in the page's own color keeps it readable. */}
        {top > 12 ? (
          <Svg style={{ position: 'absolute', left: 0, right: 0, top: 0 }} width="100%" height={top + 70}>
            <Defs>
              <LinearGradient id="mapTop" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.bg} stopOpacity={0.85} />
                <Stop offset="0.5" stopColor={c.bg} stopOpacity={0.6} />
                <Stop offset="1" stopColor={c.bg} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#mapTop)" />
          </Svg>
        ) : null}
      </Pressable>
      <MapPill
        label={look === 'topo' ? 'Satellite' : 'Topo'}
        a11yLabel={look === 'topo' ? 'Show satellite' : 'Show topo'}
        onPress={() => setLook(look === 'topo' ? 'satellite' : 'topo')}
        style={{ position: 'absolute', right: 14, top }}
      />
      {/* Above Mapbox's credit line, which has to stay readable. */}
      <MapPill label="Open full map" onPress={() => onOpen(look)} style={{ position: 'absolute', right: 14, bottom: 30 }} />
    </View>
  );
}
