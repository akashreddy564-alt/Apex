import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { haptics, Skeleton } from '@/components/motion';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { useColors } from '@/hooks/useColors';
import { fetchCatalogTrails } from '@/lib/catalogRemote';
import { rate, splitList, type Ratings } from '@/lib/georgiaImport';
import { parseGeorgiaList } from '@/lib/georgiaList';
import { saveImport } from '@/lib/georgiaSave';
import { BUCKETS, BUCKET_BANDS, type Bucket } from '@/lib/ranking';
import { useGeorgia } from '@/stores/georgiaStore';
import { useRankingStore } from '@/stores/rankingStore';
import { useTrailCache } from '@/stores/trailCache';
import { cardStyle, fonts, tabletColumn } from '@/theme/tokens';

function Rating({ name, value, onPick }: { name: string; value: Bucket | undefined; onPick: (bucket: Bucket) => void }) {
  const c = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={`Rate ${name}`} style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
      {BUCKETS.map((bucket) => {
        const on = value === bucket;
        return (
          <Pressable
            key={bucket}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${name}: ${BUCKET_BANDS[bucket].label}`}
            onPress={() => {
              haptics.select();
              onPick(bucket);
            }}
            style={{
              flex: 1,
              minHeight: 44,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: on ? c.fg : c.border,
              backgroundColor: on ? c.fg : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: on ? c.bg : c.fg2, fontFamily: fonts.uiSemibold, fontSize: 14 }}>{BUCKET_BANDS[bucket].label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Adds the list you made on hikeapex.com/georgia. The order is already settled,
 * so each hike only needs a rating, and most fill in from the ones next to
 * them. Nothing you've ranked before moves.
 */
export default function GeorgiaScreen() {
  const c = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ l?: string; t?: string }>();
  const saved = useGeorgia((s) => s.list);
  // From Home it's the saved list; from the link itself, the link's.
  const list = useMemo(() => parseGeorgiaList(params.l, params.t) ?? saved, [params.l, params.t, saved]);
  const trails = useTrailCache((s) => s.trails);
  const logs = useTrailCache((s) => s.logs);
  const rankings = useRankingStore((s) => s.rankings);
  const [ratings, setRatings] = useState<Ratings>({});
  const [loading, setLoading] = useState(true);

  const wanted = list ? [...list.ranked, ...list.rest].join() : '';
  const load = useCallback(async () => {
    setLoading(true);
    if (wanted) await fetchCatalogTrails(wanted.split(',')).catch(() => []);
    setLoading(false);
  }, [wanted]);
  useEffect(() => {
    void load();
  }, [load]);

  const byId = useMemo(() => new Map(trails.map((trail) => [trail.id, trail])), [trails]);
  const split = useMemo(
    () =>
      splitList(list ?? { ranked: [], rest: [] }, {
        ranked: new Set(rankings.map((row) => row.trail_id)),
        logged: new Set(logs.map((log) => log.trail_id)),
        known: new Set(byId.keys()),
      }),
    [byId, list, logs, rankings],
  );

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const missing = wanted ? wanted.split(',').filter((id) => !byId.has(id)).length : 0;
  const total = split.toRank.length + split.toLog.length;
  const unrated = split.toRank.filter((id) => !ratings[id]).length;

  const add = () => {
    saveImport(split, ratings);
    useGeorgia.getState().clearList();
    haptics.success();
    router.dismissTo('/log?view=rankings');
  };

  let body;
  if (!list) {
    body = (
      <Message title="No list here" text="Rank Georgia’s hikes at hikeapex.com/georgia, then tap Open my list in Apex.">
        <SecondaryButton label="Back" onPress={leave} />
      </Message>
    );
  } else if (loading && missing > 0) {
    body = <Skeleton shape="row" count={5} />;
  } else if (missing > 0) {
    body = (
      <Message title="Couldn’t load your hikes" text="Check your connection. Your list is safe on this phone.">
        <PrimaryButton tone="ink" label="Try again" onPress={() => void load()} />
      </Message>
    );
  } else if (total === 0) {
    body = (
      <Message title="These are already in your list" text="You’ve logged or ranked every hike on it.">
        <PrimaryButton
          tone="ink"
          label="Done"
          onPress={() => {
            useGeorgia.getState().clearList();
            leave();
          }}
        />
      </Message>
    );
  } else {
    const kept = split.kept.length;
    body = (
      <>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 16, lineHeight: 23 }}>
          {split.toRank.length > 0 ? 'Your order stays. How good was each one?' : 'These get logged. Rank them whenever you like.'}
        </Text>
        <View style={{ marginTop: 16, gap: 10 }}>
          {split.toRank.map((id, i) => {
            const trail = byId.get(id)!;
            return (
              <View key={id} style={[cardStyle(c), { padding: 14 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Text style={{ width: 22, color: c.climb, fontFamily: fonts.displayExtraBold, fontSize: 20 }}>{i + 1}</Text>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={2} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }}>
                      {trail.name}
                    </Text>
                    <Text numberOfLines={1} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 1 }}>
                      {trail.region}
                    </Text>
                  </View>
                </View>
                <Rating name={trail.name} value={ratings[id]} onPick={(bucket) => setRatings((now) => rate(split.toRank, now, id, bucket))} />
              </View>
            );
          })}
        </View>
        {split.toLog.length > 0 ? (
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, marginTop: 16 }}>
            Logged without a rank: {split.toLog.map((id) => byId.get(id)!.name).join(', ')}.
          </Text>
        ) : null}
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, marginTop: 10 }}>
          {kept > 0 ? `${kept === 1 ? 'One is' : `${kept} are`} already in your rankings and won’t move. ` : ''}
          They’re saved as past hikes with no date, and people who follow you will see them.
        </Text>
        <View style={{ marginTop: 20, gap: 10 }}>
          <PrimaryButton label={unrated > 0 ? `Rate ${unrated} more` : `Add ${total} ${total === 1 ? 'hike' : 'hikes'}`} disabled={unrated > 0} onPress={add} />
          <SecondaryButton label="Not now" onPress={leave} />
        </View>
      </>
    );
  }

  return (
    <ScrollView className="flex-1 bg-bg" contentContainerStyle={[tabletColumn, { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 48 }]}>
      <Text accessibilityRole="header" style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 30, lineHeight: 34, marginBottom: 8 }}>
        Your Georgia list
      </Text>
      {body}
    </ScrollView>
  );
}

function Message({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={[cardStyle(c), { marginTop: 8, padding: 20 }]}>
      <Text style={{ color: c.fg, fontFamily: fonts.display, fontSize: 19 }}>{title}</Text>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, marginTop: 6, marginBottom: 18 }}>{text}</Text>
      {children}
    </View>
  );
}
