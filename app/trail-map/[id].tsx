import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MapPill } from '@/components/trail/MapPill';
import { OfflineMapView } from '@/components/trail/OfflineMapView';
import { TopoView, canShowTopo, type TopoStatus } from '@/components/trail/TopoView';
import { useColors } from '@/hooks/useColors';
import { useTrailSights } from '@/hooks/useTrailSights';
import { isCatalogTrail } from '@/lib/catalog';
import { ensureTrail } from '@/lib/catalogRemote';
import type { MapLook } from '@/lib/topoMap';
import { isParkNetwork, planTrail } from '@/lib/trailPlan';
import { newestLog } from '@/lib/logRegister';
import { useHasOfflineMap } from '@/stores/offlineMapsStore';
import { useTrailCache } from '@/stores/trailCache';
import { fonts } from '@/theme/tokens';

/** The trail's map, full screen: pinch, drag, topo or satellite. */
export default function TrailMapScreen() {
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string; look?: string }>();
  const id = String(params.id);
  const trail = useTrailCache((s) => s.getTrail(id));
  const logs = useTrailCache((s) => s.logs);
  // Opened from a link, the trail may not be on this phone yet.
  const [looked, setLooked] = useState(trail !== undefined);
  useEffect(() => {
    if (trail) return;
    let live = true;
    void ensureTrail(id).finally(() => live && setLooked(true));
    return () => {
      live = false;
    };
  }, [id, trail]);
  const [look, setLook] = useState<MapLook>(params.look === 'satellite' ? 'satellite' : 'topo');
  const [status, setStatus] = useState<TopoStatus>('loading');
  const [tries, setTries] = useState(0);
  const park = trail ? isParkNetwork(trail) : false;
  const sights = useTrailSights(id, trail !== undefined && isCatalogTrail(trail) && !park);
  const recorded = useMemo(
    () => newestLog(logs.filter((log) => log.trail_id === id && (log.recorded_path?.coordinates.length ?? 0) >= 2))?.recorded_path ?? null,
    [logs, id],
  );
  const input = useMemo(() => {
    const loop = trail ? planTrail(trail)?.shape === 'loop' : false;
    return {
      path: trail?.path?.coordinates ?? [],
      profile: trail?.elevation_profile ?? [],
      recorded: recorded?.coordinates ?? null,
      stops: sights.data ?? [],
      miles: !loop && !park,
      loop,
    };
  }, [trail, recorded, sights.data, park]);

  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/trail/[id]', params: { id } }));
  const hasLine = input.path.length >= 2;
  const offline = useHasOfflineMap(id) && hasLine;
  const online = canShowTopo && hasLine && !sights.isLoading && (!offline || look === 'satellite');
  const shown = offline && look === 'topo' ? 'ready' : status;
  const state = { look, me: null, track: [], recenter: 0 };

  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      {/* The stops are drawn into the page, so it waits for them (briefly) rather than loading twice. */}
      {/* A saved map is the topo map, signal or not: what you see at home is what you'll have out there. */}
      {offline && look === 'topo' ? <OfflineMapView trailId={id} input={input} state={state} /> : null}
      {online ? <TopoView key={tries} id={id} input={input} state={state} onStatus={setStatus} /> : null}
      {shown === 'ready' ? null : (
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 }]}>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, textAlign: 'center' }}>
            {!hasLine && (trail || looked)
              ? 'This trail has no mapped route.'
              : status === 'failed' || (hasLine && !canShowTopo)
                ? offline
                  ? 'Satellite needs a signal. Your saved topo map doesn’t.'
                  : 'Couldn’t load the map. It needs a signal.'
                : 'Loading map…'}
          </Text>
          {status === 'failed' ? (
            <MapPill
              label="Try again"
              onPress={() => {
                setStatus('loading');
                setTries((n) => n + 1);
              }}
            />
          ) : null}
        </View>
      )}
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 14, right: 14, top: insets.top + 8, flexDirection: 'row', justifyContent: 'space-between' }}>
        <MapPill label="Close" a11yLabel="Close the map" onPress={close} />
        <MapPill
          label={look === 'topo' ? 'Satellite' : 'Topo'}
          a11yLabel={look === 'topo' ? 'Show satellite' : 'Show topo'}
          onPress={() => setLook(look === 'topo' ? 'satellite' : 'topo')}
        />
      </View>
    </View>
  );
}
