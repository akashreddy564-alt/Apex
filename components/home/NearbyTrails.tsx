import { useFocusEffect, useRouter } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';

import { useColors } from '@/hooks/useColors';
import { useYourStatsByTrail } from '@/hooks/useYourTrailStats';
import { CATALOG_TRAILS } from '@/lib/catalog';
import { catalogNear, knownPosition, popularNear } from '@/lib/catalogRemote';
import { formatOptionalDistance } from '@/lib/format';
import { mapCoverUrl } from '@/lib/trailCover';
import { withAlpha } from '@/theme/color';
import { useOnboarding } from '@/stores/onboardingStore';
import { fonts } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

const COUNT = 8;
/** catalog_near caps its radius at 5 km (migration 023). */
const RADIUS_M = 5000;
const CARD_W = 168;
const MAP_H = 112;
const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;

/** A label-free satellite shot of the trail with its line drawn on (Mapbox static). */
function satellite(trail: Trail): string | null {
  if (!trail.path || (trail.path.coordinates?.length ?? 0) < 2) return null;
  return mapCoverUrl(trail.path, MAPBOX_TOKEN, { width: CARD_W, height: MAP_H }, 16);
}

function metres(a: [number, number], b: [number, number]): number {
  const kx = 111_320 * Math.cos((a[1] * Math.PI) / 180);
  return Math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 110_540);
}

/** The trail's line scaled into a small box, as SVG path data. */
function miniRoute(trail: Trail, width: number, height: number, pad = 10): string | null {
  const pts = trail.path?.coordinates ?? [];
  if (pts.length < 2) return null;
  const lons = pts.map((p) => p[0]);
  const lats = pts.map((p) => p[1]);
  const minX = Math.min(...lons);
  const maxY = Math.max(...lats);
  const kx = Math.cos((lats[0] * Math.PI) / 180);
  const spanX = (Math.max(...lons) - minX) * kx || 1e-9;
  const spanY = maxY - Math.min(...lats) || 1e-9;
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;
  return pts
    .map((p, i) => `${i ? 'L' : 'M'}${(offX + (p[0] - minX) * kx * scale).toFixed(1)} ${(offY + (maxY - p[1]) * scale).toFixed(1)}`)
    .join(' ');
}

/**
 * "Popular trails near you": a swipeable row of small route cards. With
 * location allowed: catalog trails within about 25 miles, most hiked by Apex
 * hikers first; else trails within 5 km, else the bundled trails nearest the
 * hiker. Without location it's honest about it: "Popular on Apex", the
 * bundled trails, and a "Near me" button that asks.
 */
export function NearbyTrails() {
  const c = useColors();
  const router = useRouter();
  const yours = useYourStatsByTrail();
  const [trails, setTrails] = useState<Trail[]>(() => CATALOG_TRAILS.slice(0, COUNT));
  const [hikers, setHikers] = useState<Map<string, number>>(() => new Map());

  const seen = useOnboarding((s) => s.seen);
  const [located, setLocated] = useState(false);
  const [asked, setAsked] = useState(0);

  // Checks again whenever Home comes back into view or the app returns from the
  // background, so allowing location in Settings switches this to trails near you.
  useFocusEffect(useCallback(() => setAsked((n) => n + 1), []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setAsked((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  // Runs again once onboarding (which asks for location) is done, after "Near me", and on the checks above.
  useEffect(() => {
    let live = true;
    void (async () => {
      const here = await knownPosition();
      if (!live) return;
      if (!here) {
        // Location turned off since: back to Apex-wide picks.
        if (located) {
          setLocated(false);
          setTrails(CATALOG_TRAILS.slice(0, COUNT));
          setHikers(new Map());
        }
        return;
      }
      setLocated(true);
      const popular = await popularNear(here[0], here[1]);
      if (!live) return;
      if (popular.length > 0) {
        setTrails(popular.map((p) => p.trail).slice(0, COUNT));
        setHikers(new Map(popular.map((p) => [p.trail.id, p.hikers])));
        return;
      }
      const near = await catalogNear(here[0], here[1], RADIUS_M);
      if (!live) return;
      if (near.length > 0) {
        setTrails(near.slice(0, COUNT));
        return;
      }
      const byDistance = [...CATALOG_TRAILS].sort(
        (a, b) => metres(here, a.trailhead ?? [0, 0]) - metres(here, b.trailhead ?? [0, 0]),
      );
      setTrails(byDistance.slice(0, COUNT));
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `located` is read, not a trigger.
  }, [seen, asked]);

  const nearMe = useCallback(async () => {
    const permission = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (permission?.granted) setAsked((n) => n + 1);
    // Said no before: iOS won't ask again, so Settings is the only way.
    else if (permission && !permission.canAskAgain) void Linking.openSettings();
  }, []);

  const routes = useMemo(() => new Map(trails.map((t) => [t.id, miniRoute(t, CARD_W, MAP_H)])), [trails]);

  return (
    <View style={{ marginTop: 16 }}>
      <View style={{ marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.climb }} />
        <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }} accessibilityRole="header">
          {located ? 'Popular trails near you' : 'Popular on Apex'}
        </Text>
        {located ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Show trails near me"
            onPress={() => void nearMe()}
            hitSlop={10}
            style={({ pressed }) => ({
              marginLeft: 'auto',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: withAlpha(c.climb, 0.12),
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <MapPin size={13} strokeWidth={2.2} color={c.climb} />
            <Text style={{ color: c.climb, fontFamily: fonts.uiSemibold, fontSize: 13 }}>Near me</Text>
          </Pressable>
        )}
      </View>
      <ScrollView horizontal scrollsToTop={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingTop: 8 }}>
        {trails.map((trail) => (
          <Pressable
            key={trail.id}
            accessibilityRole="button"
            accessibilityLabel={`${trail.name}, ${trail.region}`}
            onPress={() => router.push(`/trail/${trail.id}`)}
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
          >
            <View style={{ width: CARD_W, borderRadius: 16, borderWidth: 1, borderColor: withAlpha(c.climb, 0.25), backgroundColor: c.surface, overflow: 'hidden' }}>
              <View style={{ height: MAP_H, backgroundColor: withAlpha(c.climb, 0.12) }}>
                {/* Satellite, with the trail drawn on it; the plain line until it loads, or without a map key. */}
                {satellite(trail) ? (
                  <Image
                    source={{ uri: satellite(trail)! }}
                    style={{ width: CARD_W, height: MAP_H }}
                    contentFit="cover"
                    transition={200}
                    cachePolicy="disk"
                    accessibilityIgnoresInvertColors
                  />
                ) : routes.get(trail.id) ? (
                  <Svg width={CARD_W} height={MAP_H}>
                    <Path d={routes.get(trail.id)!} stroke={c.climb} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
                  </Svg>
                ) : null}
              </View>
              <View style={{ paddingHorizontal: 10, paddingVertical: 8 }}>
                <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 13 }} numberOfLines={1}>
                  {trail.name}
                </Text>
                <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 11, marginTop: 1 }} numberOfLines={1}>
                  {trail.region.split(',')[0]} ·{' '}
                  {yours.get(trail.id) ? (
                    <Text style={{ color: c.distance }}>{formatOptionalDistance(yours.get(trail.id)!.distanceKm)}</Text>
                  ) : (hikers.get(trail.id) ?? 0) > 0 ? (
                    <Text style={{ color: c.climb, fontFamily: fonts.uiSemibold }}>{`${hikers.get(trail.id)} ${hikers.get(trail.id) === 1 ? 'hiker' : 'hikers'}`}</Text>
                  ) : (
                    formatOptionalDistance(trail.distance_km)
                  )}
                </Text>
              </View>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
