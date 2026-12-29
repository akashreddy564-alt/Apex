import { Image } from 'expo-image';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { ContourTexture } from '@/components/motion/ContourTexture';
import { useColors, useResolvedAppearance } from '@/hooks/useColors';
import { usePhotoUri } from '@/hooks/usePhotoUri';
import { projectPoints } from '@/lib/projectPath';
import { mapCoverUrl } from '@/lib/trailCover';
import { withAlpha } from '@/theme/color';
import type { HikeLog, Trail } from '@/types/trail';

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
/** Map paper, and the two peaks for a hike with no route: back, front. */
const PAPER = { light: ['#F3EEE2', '#E9D6C8', '#D9BBA5'], dark: ['#1D211E', '#3A2E26', '#4F3C30'] } as const;

/** Where the hike went: what the phone recorded, else the trail's own line. */
export function hikeRoute(log: Pick<HikeLog, 'recorded_path'> | null, trail: Pick<Trail, 'path'> | null): [number, number][] {
  const recorded = log?.recorded_path?.coordinates ?? [];
  const line = recorded.length >= 2 ? recorded : (trail?.path?.coordinates ?? []);
  return line.length >= 2 ? line.map(([lng, lat]) => [lng, lat]) : [];
}

function Photo({ stored, width, height }: { stored: string; width: number; height: number }) {
  const uri = usePhotoUri(stored);
  if (!uri) return null;
  return (
    <Image
      // A signed link changes every time, so the photo is cached by its own name.
      source={{ uri, cacheKey: stored }}
      accessibilityLabel="Hike photo"
      contentFit="cover"
      transition={150}
      recyclingKey={stored}
      style={{ position: 'absolute', width, height }}
    />
  );
}

/**
 * The picture for a hike: its first photo, else the route on the satellite
 * view the flyover uses, else two drawn peaks. The route is drawn on map paper
 * underneath, so there's something to see offline and while the picture loads.
 */
export function HikePicture({
  photo,
  route,
  seed,
  width,
  height,
  radius,
}: {
  photo: string | null;
  route: [number, number][];
  /** Picks the contour lines on the map paper. */
  seed: string;
  width: number;
  height: number;
  radius: number;
}) {
  const c = useColors();
  const [paper, back, front] = PAPER[useResolvedAppearance()];
  const pad = Math.round(Math.min(width, height) * 0.2);
  const url = useMemo(
    () =>
      photo || route.length < 2
        ? null
        : mapCoverUrl({ type: 'LineString', coordinates: route }, MAPBOX_TOKEN, { width: Math.round(width), height: Math.round(height) }, pad),
    [height, pad, photo, route, width],
  );
  const line = useMemo(() => (photo ? [] : projectPoints(route, width, height, pad)), [height, pad, photo, route, width]);
  const start = line[0];
  const peakW = Math.min(width * 0.86, height * 2.2);

  return (
    <View style={{ width, height, borderRadius: radius, overflow: 'hidden', backgroundColor: photo ? c.raised : paper }}>
      {photo ? (
        <Photo stored={photo} width={width} height={height} />
      ) : (
        <>
          <ContourTexture seed={seed} width={width} height={height} color={withAlpha(c.climb, 0.26)} />
          {start ? (
            <Svg width={width} height={height} style={{ position: 'absolute' }}>
              <Path
                d={line.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')}
                fill="none"
                stroke={c.climb}
                strokeWidth={2.6}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <Circle cx={start.x} cy={start.y} r={4} fill={c.surface} stroke={c.climb} strokeWidth={2} />
            </Svg>
          ) : (
            <Svg width={peakW} height={(peakW * 32) / 104} viewBox="0 0 104 32" style={{ position: 'absolute', bottom: 0, left: (width - peakW) / 2 }}>
              <Path d="M0.5 32L38 7Q44 1.6 50 7L87.5 32Z" fill={back} />
              <Path d="M40.5 32L66 15Q72 9.6 78 15L103.5 32Z" fill={front} />
            </Svg>
          )}
          {url ? (
            <Image
              source={{ uri: url }}
              accessibilityLabel="Route on a satellite map"
              contentFit="cover"
              transition={200}
              recyclingKey={url}
              style={{ position: 'absolute', width, height }}
            />
          ) : null}
        </>
      )}
    </View>
  );
}
