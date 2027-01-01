import { ChevronRight } from 'lucide-react-native';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { Linking, RefreshControl, ScrollView, Text, View } from 'react-native';

import { PressScale, Skeleton } from '@/components/motion';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { SignInGate } from '@/components/social/SignInGate';
import { RatingTag } from '@/components/trail/RatingTag';
import { useColors } from '@/hooks/useColors';
import { effort, PACES, SHAPES, TERRAIN, type Route } from '@/lib/clubs/club';
import { signupHost } from '@/lib/clubsApi';
import { formatDistance, formatElevation } from '@/lib/format';
import { SITE_URL } from '@/lib/legal';
import { cardStyle, fonts, numericStyle, tabletColumn } from '@/theme/tokens';

/** The same page on the website, in the phone's browser. No session goes along: they sign in there themselves. */
export const openOnWeb = (path: string) => void Linking.openURL(`${SITE_URL}/${path}`);

export function Words({ children, muted, small, strong }: { children: ReactNode; muted?: boolean; small?: boolean; strong?: boolean }) {
  const c = useColors();
  return <Text style={{ color: muted ? c.fgMuted : c.fg, fontFamily: strong ? fonts.uiSemibold : fonts.ui, fontSize: small ? 13 : 15, lineHeight: small ? 18 : 21 }}>{children}</Text>;
}
export function Title({ children }: { children: ReactNode }) {
  const c = useColors();
  return (
    <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 30, lineHeight: 33, letterSpacing: -0.8 }}>
      {children}
    </Text>
  );
}
export function Part({ title, children }: { title?: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ marginTop: 30, gap: 10 }}>
      {title ? <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.display, fontSize: 20 }}>{title}</Text> : null}
      {children}
    </View>
  );
}
export function Card({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={[cardStyle(c), { gap: 6 }]}>{children}</View>;
}
export function Wrong({ children, retry }: { children: string | null; retry?: () => void }) {
  const c = useColors();
  if (!children) return null;
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ gap: 10, borderRadius: 14, borderWidth: 1, borderColor: c.disliked, padding: 14 }}>
      <Words>{children}</Words>
      {retry ? <SecondaryButton compact label="Try again" onPress={retry} /> : null}
    </View>
  );
}

/** A row that goes somewhere, 48 points tall at least. */
export function GoRow({ title, detail, to, first }: { title: string; detail?: string | null; to: Href | (() => void); first?: boolean }) {
  const c = useColors();
  const router = useRouter();
  return (
    <PressScale
      to={0.985}
      accessibilityRole="button"
      accessibilityLabel={[title, detail].filter(Boolean).join(', ')}
      onPress={() => (typeof to === 'function' ? to() : router.push(to))}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderColor: c.raised }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>{title}</Text>
        {detail ? <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }}>{detail}</Text> : null}
      </View>
      <ChevronRight size={18} strokeWidth={1.6} color={c.fgFaint} />
    </PressScale>
  );
}

/** Effort as the app says it everywhere, or "Not rated" when there isn't enough to go on. */
export function Effort({ level }: { level: number | null }) {
  const c = useColors();
  if (level === null) return <Text style={{ color: c.fgMuted, fontFamily: fonts.uiSemibold, fontSize: 12 }}>Not rated</Text>;
  return <RatingTag rating={{ score: 0, label: effort(level), level: level as 0 | 1 | 2 | 3 | 4 }} />;
}

export function Numbers({ of }: { of: Pick<Route, 'distance_m' | 'gain_m' | 'level'> & { pace?: Route['pace'] } }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 4 }}>
      <Text style={{ ...numericStyle('semibold'), color: c.distance, fontSize: 15 }}>{formatDistance(of.distance_m / 1000)}</Text>
      <Text style={{ ...numericStyle('semibold'), color: of.gain_m === null ? c.fgMuted : c.climb, fontSize: 15 }}>{of.gain_m === null ? 'Climb not known' : `↑ ${formatElevation(of.gain_m)}`}</Text>
      <Effort level={of.level} />
      {of.pace ? <Words muted small>{PACES[of.pace]}</Words> : null}
    </View>
  );
}

/** Pace, shape, terrain and the leader's warning, as written. */
export function Ground({ of }: { of: Pick<Route, 'pace' | 'shape' | 'terrain' | 'warnings'> }) {
  const c = useColors();
  const rows = [
    ['Pace', of.pace ? PACES[of.pace] : 'Nobody has added it yet'],
    ['Shape', SHAPES[of.shape]],
    ['Terrain', of.terrain.length ? of.terrain.map((t) => TERRAIN[t]).join(', ') : 'Nobody has added it yet'],
    ...(of.warnings ? [['Warning', of.warnings]] : []),
  ];
  return (
    <View>
      {rows.map(([name, value]) => (
        <View key={name} style={{ flexDirection: 'row', gap: 14, paddingVertical: 11, borderTopWidth: 1, borderColor: c.raised }}>
          <View style={{ width: 76 }}><Words muted>{name}</Words></View>
          <View style={{ flex: 1 }}><Words strong>{value}</Words></View>
        </View>
      ))}
    </View>
  );
}

/** What anyone gets who isn't in the club, whether or not it exists. */
export function NotHere() {
  const router = useRouter();
  return (
    <View style={{ gap: 14 }}>
      <Title>Nothing here for you</Title>
      <Words muted>It may have been removed, or it’s only for members of a club you’re not in. If you asked to join, someone there still has to let you in.</Words>
      <SecondaryButton label="Your clubs" onPress={() => router.replace('/clubs')} />
    </View>
  );
}

interface Got<T> {
  data: T | null | undefined;
  loading: boolean;
  error: string | null;
  refetch: () => unknown;
  refreshing: boolean;
}

/** Asks again if the page had already failed when it came up: the profile, which shows first, just got through. */
function Inside({ failed, retry, children }: { failed: boolean; retry: () => void; children: ReactNode }) {
  const start = useRef({ failed, retry });
  useEffect(() => {
    if (start.current.failed) start.current.retry();
  }, []);
  return <View style={{ paddingHorizontal: 16 }}>{children}</View>;
}

/** One clubs screen: sign-in first, then loading, trouble, nothing, or the page. */
export function ClubScreen<T>({ got, children }: { got: Got<T>; children: (data: T) => ReactNode }) {
  const c = useColors();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[tabletColumn, { paddingTop: 12, paddingBottom: 56 }]}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void got.refetch()} tintColor={c.fgMuted} />}
    >
      <SignInGate comeBack title="Sign in to see this" why="see your clubs and your hikes">
        {() => (
          <Inside failed={got.error !== null} retry={() => void got.refetch()}>
            {got.loading ? <Skeleton shape="row" count={4} /> : got.error ? <Wrong retry={() => void got.refetch()}>{got.error}</Wrong> : got.data == null ? <NotHere /> : children(got.data)}
          </Inside>
        )}
      </SignInGate>
    </ScrollView>
  );
}

/** The club's own page, in the phone's browser. Says where it goes. */
export function Signup({ url }: { url: string | null }) {
  const host = signupHost(url);
  if (!url || !host) return null;
  return (
    <View style={{ gap: 6, marginTop: 8 }}>
      <PrimaryButton tone="ink" label="Open official signup" a11y={`Open official signup at ${host}`} onPress={() => void Linking.openURL(url)} />
      <Words muted small>{`Goes to ${host}. Apex doesn’t sign you up.`}</Words>
    </View>
  );
}
