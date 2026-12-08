import { useRouter } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Eyebrow } from '@/components/motion';
import { ScoreBadge } from '@/components/score/ScoreBadge';
import { useColors } from '@/hooks/useColors';
import { useMyRank } from '@/hooks/useMyListOrder';
import { formatRankScore, type Bucket } from '@/lib/ranking';
import { lacksPlace } from '@/lib/placeLabel';
import { possessive, type RankedRow } from '@/lib/rankListRules';
import { cardStyle, fonts } from '@/theme/tokens';

/** "You: #5" when you've ranked it too, "Not hiked yet" when you haven't. Nothing on your own list. */
function useMarker(self: boolean) {
  const rankOf = useMyRank();
  return (row: RankedRow): string | null => {
    if (self || !row.trailId) return null;
    const rank = rankOf(row.trailId);
    return rank == null ? 'Not hiked yet' : `You: #${rank}`;
  };
}

function useOpen() {
  const router = useRouter();
  return (row: RankedRow) => {
    if (row.trailId) router.push({ pathname: '/trail/[id]', params: { id: row.trailId } });
  };
}

/** Big enough to read at a glance, quiet enough to stay clean. */
const MEDAL_SIZE = [40, 34, 34];

/**
 * Someone's top three: big numerals, the trail and where it is, and the score.
 * Only three, and called that, so it never reads as their whole log.
 */
export function RankedList({
  rows,
  firstName,
  self,
}: {
  rows: RankedRow[];
  firstName: string;
  self: boolean;
}) {
  const c = useColors();
  const open = useOpen();
  const marker = useMarker(self);
  const top = rows.slice(0, 3);
  const bucketSizes = useMemo(() => {
    const sizes: Record<Bucket, number> = { loved: 0, fine: 0, disliked: 0 };
    for (const row of rows) sizes[row.bucket] += 1;
    return sizes;
  }, [rows]);
  const owner = self ? 'Your' : possessive(firstName);

  return (
    <View className="self-stretch">
      <View style={cardStyle(c)} accessibilityLabel={`${owner} top ${top.length}`}>
        <Eyebrow>Top 3</Eyebrow>
        <Text style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 22, marginTop: 4 }}>
          {owner} favorite trails
        </Text>
        {top.map((row, index) => {
          const note = marker(row);
          const place = row.region && !lacksPlace({ region: row.region }) ? row.region : null;
          return (
            <Pressable
              key={`${row.rank}`}
              accessibilityRole={row.trailId ? 'button' : undefined}
              accessibilityLabel={`Number ${row.rank}, ${row.name}, ${formatRankScore(row.score)}${note ? `, ${note}` : ''}`}
              disabled={!row.trailId}
              onPress={() => open(row)}
              className={`flex-row items-center gap-4 active:opacity-70 ${index === 0 ? 'mt-4' : 'mt-3 border-t border-raised pt-3'}`}
            >
              <Text
                style={{
                  fontFamily: fonts.displayExtraBold,
                  fontSize: MEDAL_SIZE[index] ?? 34,
                  lineHeight: (MEDAL_SIZE[index] ?? 34) + 6,
                  color: c.accent,
                  width: 34,
                  textAlign: 'center',
                  fontVariant: ['tabular-nums'],
                }}
              >
                {index + 1}
              </Text>
              <View className="flex-1">
                <Text numberOfLines={2} style={{ color: row.trailId ? c.fg : c.fgMuted, fontFamily: fonts.uiSemibold, fontSize: 17 }}>
                  {row.name}
                </Text>
                {place ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                    <MapPin size={12} strokeWidth={1.8} color={c.fgMuted} />
                    <Text numberOfLines={1} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>
                      {place}
                    </Text>
                  </View>
                ) : null}
                {note ? (
                  <Text style={{ color: note.startsWith('You') ? c.accent : c.fg2, fontFamily: fonts.uiMedium, fontSize: 12, marginTop: 3 }}>
                    {note}
                  </Text>
                ) : null}
              </View>
              <ScoreBadge bucket={row.bucket} count={bucketSizes[row.bucket]} score={row.score} size="sm" />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
