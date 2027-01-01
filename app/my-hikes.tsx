import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { ClubScreen, GoRow, openOnWeb, Part, Title, Words, Wrong } from '@/components/clubs/bits';
import { PressScale } from '@/components/motion';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { useClubAction, useClubData } from '@/hooks/useClubs';
import { useColors } from '@/hooks/useColors';
import type { ClubRef, Route } from '@/lib/clubs/club';
import { factsLine } from '@/lib/clubs/words';
import { ensureTrail } from '@/lib/catalogRemote';
import { importAsLog } from '@/lib/importAsLog';
import { useTrailCache } from '@/stores/trailCache';
import { clubCall, dayLine, sourceLine, type HistoryRow } from '@/lib/clubsApi';
import { formatDistance, formatElevation } from '@/lib/format';
import { fonts } from '@/theme/tokens';

const PAGE = 50;

function Saved() {
  const got = useClubData<(Route & { club: ClubRef })[]>('my_saved_routes');
  if (!got.data?.length) return null;
  return (
    <Part title="Saved club routes">
      {got.data.map((r, i) => <GoRow key={r.id} first={i === 0} title={r.name} detail={`${r.club.name}, ${factsLine(r, 'mi')}`} to={{ pathname: '/clubs/[slug]/routes/[id]', params: { slug: r.club.slug, id: r.id } }} />)}
    </Part>
  );
}

function Hikes({ rows, from, onMove }: { rows: HistoryRow[]; from: number; onMove: (from: number) => void }) {
  const c = useColors();
  const { run, busy, error, setError } = useClubAction();
  const router = useRouter();
  const [ranking, setRanking] = useState(false);
  const rank = (h: HistoryRow) =>
    Alert.alert(`Rank ${h.title}?`, 'It joins your logged hikes with its day, distance and climb, and its trail goes in your ranking, which your followers can see. It isn’t posted to the feed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Rank it',
        onPress: () => {
          if (ranking) return;
          setRanking(true);
          setError(null);
          void (async () => {
            try {
              const trail = await ensureTrail(h.trail_id!);
              const log = importAsLog(h);
              if (!trail || !log) throw new Error('Couldn’t get that trail. Check your connection and try again.');
              const id = await clubCall<string>('rank_import', { p_import: h.id, p_log: log.id, p_at: log.created_at });
              useTrailCache.getState().upsertLog({ ...log, id });
              router.push({ pathname: '/log', params: { view: 'rankings', rank: id } });
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
            } finally {
              setRanking(false);
            }
          })();
        },
      },
    ]);
  const remove = (h: HistoryRow) =>
    Alert.alert(`Delete ${h.title}?`, 'It’s removed from Apex. The file or app it came from isn’t touched.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void run('delete_imports', { p_import: h.id }, h.id) },
    ]);
  return (
    <View>
      <Title>All my hikes</Title>
      <Words muted>Logged here, imported on the web, and the ones you said you went on with a club. Only you see this list. Each hike shows once.</Words>
      <View style={{ marginTop: 14 }}>
        {rows.length === 0 ? <Words>{from ? 'That’s all of them.' : 'Nothing yet.'}</Words> : null}
        {rows.map((h, i) => (
          <View key={h.source + h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: c.raised }}>
            <View style={{ flex: 1 }}>
              <Words strong>{h.title}</Words>
              <Words small>{[h.hiked_on ? dayLine(h.hiked_on) : 'Day not known', h.distance_m ? formatDistance(h.distance_m / 1000) : null, h.gain_m !== null ? `↑ ${formatElevation(h.gain_m)}` : null].filter(Boolean).join(', ')}</Words>
              <Words muted small>{sourceLine(h)}</Words>
            </View>
            {h.source === 'import' && h.trail_id ? (
              <PressScale accessibilityRole="button" accessibilityLabel={`Rank ${h.title}`} disabled={ranking || busy !== null} onPress={() => rank(h)} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}>
                <Text style={{ color: c.accent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Rank</Text>
              </PressScale>
            ) : null}
            {h.source === 'import' ? (
              <PressScale accessibilityRole="button" accessibilityLabel={`Delete ${h.title}`} disabled={busy !== null} onPress={() => remove(h)} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}>
                <Text style={{ color: c.fgMuted, fontFamily: fonts.uiSemibold, fontSize: 14 }}>Delete</Text>
              </PressScale>
            ) : null}
          </View>
        ))}
        <Wrong>{error}</Wrong>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          {from > 0 ? <SecondaryButton compact label="Newer" onPress={() => onMove(Math.max(0, from - PAGE))} /> : null}
          {rows.length === PAGE ? <SecondaryButton compact label="Older" onPress={() => onMove(from + PAGE)} /> : null}
        </View>
      </View>
      <Saved />
      <Part title="Hikes from another app">
        <Words muted>Download them from the other app as GPX or TCX, then choose them on the website. They’re read in your browser, and only the name, day, distance and climb are saved.</Words>
        <PrimaryButton tone="ink" label="Import on the web" onPress={() => openOnWeb('import')} />
      </Part>
    </View>
  );
}

/** Your own history in one list, whatever it came from. */
export default function MyHikesScreen() {
  const [from, setFrom] = useState(0);
  const got = useClubData<HistoryRow[]>('my_history', { p_limit: PAGE, p_offset: from });
  return <ClubScreen got={got}>{(rows) => <Hikes rows={rows} from={from} onMove={setFrom} />}</ClubScreen>;
}
