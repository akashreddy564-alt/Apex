import { Image } from 'expo-image';
import { Bookmark } from 'lucide-react-native';
import { memo, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { haptics, PressScale } from '@/components/motion';
import { RatingTag } from '@/components/trail/RatingTag';
import { useColors } from '@/hooks/useColors';
import { formatOptionalDistance } from '@/lib/format';
import { mapCoverUrl } from '@/lib/trailCover';
import { planTrail } from '@/lib/trailPlan';
import { withAlpha } from '@/theme/color';
import { cardStyle, fonts } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

const PICTURE = 92;
const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;

const Picture = memo(function Picture({ trail }: { trail: Trail | undefined }) {
  const c = useColors();
  const uri = useMemo(
    () => (trail && (trail.path?.coordinates.length ?? 0) > 1 ? mapCoverUrl(trail.path, MAPBOX_TOKEN, { width: PICTURE, height: PICTURE }, 12) : null),
    [trail],
  );
  return (
    <View style={{ width: PICTURE, alignSelf: 'stretch', minHeight: PICTURE, backgroundColor: withAlpha(c.climb, 0.12) }}>
      {uri ? (
        <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" transition={200} cachePolicy="disk" accessibilityIgnoresInvertColors />
      ) : null}
    </View>
  );
});

/** One trail to save for later: its map, name, rating and whole length, and a bookmark. */
export function SaveTrailRow({
  name,
  place,
  trail,
  saved,
  onSave,
  onOpen,
  problem,
}: {
  name: string;
  /** The line under the name: town, distance away. */
  place: string;
  /** Undefined while the trail isn't on the phone: name and place still show. */
  trail: Trail | undefined;
  saved: boolean;
  onSave: () => void;
  onOpen?: () => void;
  problem?: string | null;
}) {
  const c = useColors();
  const plan = trail ? planTrail(trail) : null;
  const length = plan ? formatOptionalDistance(plan.distanceKm) : null;
  const words = (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <Picture trail={trail} />
      <View style={{ flex: 1, paddingLeft: 14, paddingVertical: 12, justifyContent: 'center', gap: 3 }}>
        <Text numberOfLines={2} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 20 }}>{name}</Text>
        <Text numberOfLines={problem ? 2 : 1} style={{ color: problem ? c.disliked : c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>{problem ?? place}</Text>
        {plan ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 2, marginTop: 2 }}>
            <Text style={{ color: c.distance, fontFamily: fonts.uiSemibold, fontSize: 13 }}>{length}</Text>
            {plan.rating ? <RatingTag rating={plan.rating} /> : null}
          </View>
        ) : null}
      </View>
    </View>
  );
  const label = [name, place, length, plan?.rating?.label.toLowerCase()].filter(Boolean).join(', ');
  return (
    <View style={[cardStyle(c), { padding: 0, overflow: 'hidden', flexDirection: 'row', alignItems: 'stretch' }]}>
      {onOpen ? (
        <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onOpen} style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.8 : 1 })}>
          {words}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={label} style={{ flex: 1 }}>{words}</View>
      )}
      <PressScale
        to={0.85}
        haptic={false}
        accessibilityRole="button"
        accessibilityState={{ selected: saved }}
        accessibilityLabel={saved ? `Remove ${name} from saved` : `Save ${name}`}
        onPress={() => {
          if (saved) haptics.select();
          else haptics.success();
          onSave();
        }}
        style={{ width: 54, minHeight: 54, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}
      >
        <Bookmark size={23} strokeWidth={1.8} color={saved ? c.accent : c.fg2} fill={saved ? c.accent : 'transparent'} />
      </PressScale>
    </View>
  );
}
