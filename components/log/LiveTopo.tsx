import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MapPill } from '@/components/trail/MapPill';
import { OfflineMapView } from '@/components/trail/OfflineMapView';
import { TopoView, canShowTopo, type TopoStatus } from '@/components/trail/TopoView';
import { thinned, type MapLook } from '@/lib/topoMap';
import { useHasOfflineMap } from '@/stores/offlineMapsStore';
import type { GeoJSONLineString } from '@/types/trail';

const RETRY_MS = 60_000;
const TRACK_POINTS = 600;

interface Point {
  longitude: number;
  latitude: number;
  accuracy: number | null;
}

/**
 * The real map over the plain drawn track. It shows only once it has loaded, so
 * with no signal the drawn track is what you see, and it tries again each minute.
 * With the trail's map saved on the phone, that's the topo map instead, always.
 */
export function LiveTopo({ trailId, path, points }: { trailId: string; path: GeoJSONLineString; points: Point[] }) {
  const [look, setLook] = useState<MapLook>('topo');
  const [recenter, setRecenter] = useState(0);
  const [away, setAway] = useState(false);
  const [status, setStatus] = useState<TopoStatus>('loading');
  const input = useMemo(() => ({ path: path.coordinates, miles: false, loop: false }), [path]);
  const last = points[points.length - 1] ?? null;
  // The screen redraws every second for its clock; the track only changes with a new point.
  const track = useMemo(
    () => thinned(points.map((p) => [p.longitude, p.latitude]), TRACK_POINTS),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points.length, last?.longitude, last?.latitude],
  );
  const offline = useHasOfflineMap(trailId);
  if (!canShowTopo && !offline) return null;
  const state = { look, me: last ? { at: [last.longitude, last.latitude] as [number, number], accuracyM: last.accuracy } : null, track, recenter };
  const online = canShowTopo && (!offline || look === 'satellite');
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {offline ? (
        <View style={StyleSheet.absoluteFill}>
          <OfflineMapView trailId={trailId} input={input} state={state} onMoved={() => setAway(true)} />
        </View>
      ) : null}
      {online ? <TopoView id={trailId} input={input} state={state} onStatus={setStatus} onMoved={() => setAway(true)} retryMs={RETRY_MS} /> : null}
      {offline || status === 'ready' ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', right: 14, bottom: 30, gap: 8, alignItems: 'flex-end' }}>
          {away ? (
            <MapPill
              label="Center on me"
              onPress={() => {
                setAway(false);
                setRecenter((n) => n + 1);
              }}
            />
          ) : null}
          {canShowTopo ? (
            <MapPill
              label={look === 'topo' ? 'Satellite' : 'Topo'}
              a11yLabel={look === 'topo' ? 'Show satellite' : 'Show topo'}
              onPress={() => setLook(look === 'topo' ? 'satellite' : 'topo')}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
