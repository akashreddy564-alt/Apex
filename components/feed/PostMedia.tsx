import { Image } from 'expo-image';
import { Heart } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Circle, Svg } from 'react-native-svg';

import { DrawIn, haptics } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { usePhotoUri } from '@/hooks/usePhotoUri';
import { projectPoints } from '@/lib/projectPath';
import { mapCoverUrl } from '@/lib/trailCover';

/** Same as the post's own: farther than this is a swipe, not a tap. */
const TAP_SLOP = 10;

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
/** Mapbox's static API caps each side at 1280. */
const MAP_MAX = 1280;

function RouteSlide({ route, width, height, tile }: { route: [number, number][]; width: number; height: number; tile: string }) {
  const c = useColors();
  const url =
    route.length >= 2
      ? mapCoverUrl({ type: 'LineString', coordinates: route }, MAPBOX_TOKEN, {
          width: Math.min(MAP_MAX, Math.round(width)),
          height: Math.min(MAP_MAX, Math.round(height)),
        })
      : null;

  if (url) {
    return (
      <Image
        source={{ uri: url }}
        accessibilityLabel="Route map"
        contentFit="cover"
        transition={150}
        style={{ width, height, backgroundColor: tile }}
      />
    );
  }

  // No map key: the line alone, drawn the way Rankings draws routes.
  const points = projectPoints(route, width, height, 28);
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  // DrawIn wants an overestimate of the path's length.
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  length = Math.ceil(length * 1.05) + 8;
  const start = points[0];
  const end = points[points.length - 1];
  return (
    <View accessible accessibilityLabel="Route" style={{ width, height, backgroundColor: tile }}>
      <Svg width={width} height={height}>
        <DrawIn d={d} stroke={c.mapLine} strokeWidth={2.6} length={length} />
        {start ? <Circle cx={start.x} cy={start.y} r={4} fill={tile} stroke={c.mapLine} strokeWidth={2} /> : null}
        {end ? <Circle cx={end.x} cy={end.y} r={3.5} fill={c.mapLine} /> : null}
      </Svg>
    </View>
  );
}

function PhotoSlide({ stored, width, height }: { stored: string; width: number; height: number }) {
  const c = useColors();
  const uri = usePhotoUri(stored);
  return (
    <View style={{ width, height, backgroundColor: c.raised }}>
      {uri ? (
        <Image
          source={{ uri }}
          accessibilityLabel="Hike photo"
          contentFit="cover"
          transition={150}
          recyclingKey={stored}
          style={{ width, height }}
        />
      ) : null}
    </View>
  );
}

/**
 * The swipeable strip on a post: the hiker's photos first, then the route
 * map. No photos means just the map; neither means no strip.
 */
export function PostMedia({
  route,
  photos,
  width,
  height,
  radius = 14,
  tile,
  onTap,
  onDoubleTap,
}: {
  route: [number, number][];
  photos: string[];
  width: number;
  height: number;
  radius?: number;
  /** Behind the route: a shade apart from whatever the strip sits on. */
  tile: string;
  onTap?: () => void;
  /** Double-tap to like, as on Instagram. Only ever likes, never unlikes. */
  onDoubleTap?: () => void;
}) {
  const c = useColors();
  const [page, setPage] = useState(0);
  const reduceMotion = useReducedMotion();
  const burst = useSharedValue(0);
  const burstStyle = useAnimatedStyle(() => ({
    opacity: burst.value,
    transform: [{ scale: 0.6 + burst.value * 0.5 }],
  }));

  // A swipe to the next photo moves the finger; only a still finger is a tap.
  const doubleTap = Gesture.Tap()
    .maxDistance(TAP_SLOP)
    .numberOfTaps(2)
    .maxDelay(260)
    .enabled(Boolean(onDoubleTap))
    .runOnJS(true)
    .onEnd((_event, success) => {
      if (!success || !onDoubleTap) return;
      onDoubleTap();
      haptics.tapLight();
      burst.value = reduceMotion
        ? withSequence(withTiming(1, { duration: 24 }), withTiming(0, { duration: 150 }))
        : // ~30% of the old spring-and-fade (about 1.3 s): a quick pop, then gone.
          withSequence(withTiming(1, { duration: 120, easing: Easing.out(Easing.back(2)) }), withTiming(0, { duration: 160 }));
    });
  const singleTap = Gesture.Tap()
    .maxDistance(TAP_SLOP)
    .enabled(Boolean(onTap))
    .runOnJS(true)
    .onEnd((_event, success) => {
      if (success) onTap?.();
    });
  // A single tap waits to be sure it isn't the first half of a double.
  const taps = Gesture.Exclusive(doubleTap, singleTap);

  const hasRoute = route.length >= 2;
  const count = (hasRoute ? 1 : 0) + photos.length;

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / Math.max(1, width));
    if (next !== page) setPage(next);
  };

  if (count === 0) return null;
  if (width <= 0) return <View style={{ height }} />;

  return (
    <GestureDetector gesture={taps}>
      <View
        // Never claim the touch here (onStartShouldSetResponder and the like): on iOS a
        // scroll view inside the view that claimed it refuses to scroll, so photos stick.
        collapsable={false}
        style={{ width, height, borderRadius: radius, overflow: 'hidden', backgroundColor: tile }}
      >
        <ScrollView
          horizontal
          scrollsToTop={false}
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEnabled={count > 1}
          onScroll={onScroll}
          scrollEventThrottle={32}
          nestedScrollEnabled
        >
          {photos.map((photo, index) => (
            <PhotoSlide key={`${index}:${photo}`} stored={photo} width={width} height={height} />
          ))}
          {hasRoute ? <RouteSlide tile={tile} route={route} width={width} height={height} /> : null}
        </ScrollView>
        {count > 1 ? (
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            style={{
              position: 'absolute',
              bottom: 10,
              alignSelf: 'center',
              flexDirection: 'row',
              gap: 5,
              paddingHorizontal: 8,
              paddingVertical: 5,
              borderRadius: 10,
              backgroundColor: 'rgba(0,0,0,0.45)',
            }}
          >
            {Array.from({ length: count }, (_, index) => (
              <View
                key={index}
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: index === page ? '#FFFFFF' : 'rgba(255,255,255,0.45)',
                }}
              />
            ))}
          </View>
        ) : null}
        <Animated.View
          pointerEvents="none"
          style={[
            { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
            burstStyle,
          ]}
        >
          <Heart size={86} strokeWidth={0} color="#FFFFFF" fill="#FFFFFF" />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
