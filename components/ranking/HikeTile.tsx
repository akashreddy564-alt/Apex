import { Image } from 'expo-image';
import { Mountain } from 'lucide-react-native';
import { Text, View } from 'react-native';
import { Ellipse, Svg } from 'react-native-svg';

import { RouteThumb } from '@/components/ranking/RouteFigure';
import { useColors } from '@/hooks/useColors';
import { usePhotoUri } from '@/hooks/usePhotoUri';
import type { RouteShape } from '@/lib/routeSource';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

/** A small, steady number from a string, so each trail keeps its own contours. */
function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

function Photo({ stored, size }: { stored: string; size: number }) {
  const c = useColors();
  const uri = usePhotoUri(stored);
  return (
    <View style={{ width: size, height: size, borderRadius: 16, overflow: 'hidden', backgroundColor: c.raised }}>
      {uri ? (
        <Image source={{ uri }} accessibilityLabel="Hike photo" contentFit="cover" transition={150} recyclingKey={stored} style={{ width: size, height: size }} />
      ) : null}
    </View>
  );
}

/** No photo and no route: a little topo card with the mountain and the town. */
export function PlaceCard({ seed, place, size }: { seed: string; place: string | null; size: number }) {
  const c = useColors();
  const s = seedOf(seed);
  const cx = size * (0.38 + s * 0.24);
  const cy = size * (0.3 + ((s * 7) % 1) * 0.16);
  const tilt = Math.round(((s * 13) % 1) * 50 - 25);
  const rings = [0.16, 0.27, 0.38, 0.5, 0.63, 0.77];
  const town = place?.split(',')[0]?.trim() || null;
  const state = place?.split(',')[1]?.trim() || null;
  return (
    <View style={{ width: size, height: size, borderRadius: 16, overflow: 'hidden', backgroundColor: withAlpha(c.accent, 0.08) }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        {rings.map((r, i) => (
          <Ellipse
            key={r}
            cx={cx}
            cy={cy}
            rx={size * r * 1.15}
            ry={size * r * 0.8}
            rotation={tilt}
            origin={`${cx}, ${cy}`}
            fill="none"
            stroke={withAlpha(c.accent, 0.38 - i * 0.04)}
            strokeWidth={1}
          />
        ))}
      </Svg>
      <View style={{ position: 'absolute', left: cx - 13, top: cy - 13, width: 26, height: 26, borderRadius: 13, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Mountain size={15} strokeWidth={2} color={c.accent} />
      </View>
      {town ? (
        <View style={{ position: 'absolute', left: 10, right: 10, bottom: 9 }}>
          <Text numberOfLines={1} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 13 }}>{town}</Text>
          {state ? <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 11, letterSpacing: 0.8 }}>{state}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * The square on a ranking card: your photo when you added one, else the
 * route, else a topo card with the town. Never an empty box.
 */
export function HikeTile({
  photo,
  shape,
  seed,
  place,
  size = 124,
}: {
  photo: string | null;
  shape: RouteShape;
  seed: string;
  place: string | null;
  size?: number;
}) {
  if (photo) return <Photo stored={photo} size={size} />;
  if (shape.origin !== 'none' && shape.coordinates.length >= 2) return <RouteThumb shape={shape} size={size} />;
  return <PlaceCard seed={seed} place={place} size={size} />;
}
