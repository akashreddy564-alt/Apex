import { ChevronRight } from 'lucide-react-native';
import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { HikePicture, hikeRoute } from '@/components/log/HikePicture';
import { TrailPatch } from '@/components/log/TrailPatch';
import { PressScale } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import { newestHikes } from '@/lib/hikeJournal';
import { cardStyle, fonts } from '@/theme/tokens';
import type { HikeLog, Trail } from '@/types/trail';

const SHOWN = 5;
const WIDTH = 172;
const PICTURE_H = 100;
const PAD = 8;

function dayLabel(log: HikeLog): string {
  const at = new Date(log.created_at);
  if (log.date_unknown || Number.isNaN(at.getTime())) return 'Date not known';
  return at.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function PreviewCard({ log, trail, onPress }: { log: HikeLog; trail: Trail | null; onPress: () => void }) {
  const c = useColors();
  const route = useMemo(() => hikeRoute(log, trail), [log, trail]);
  const name = trail?.name ?? 'Trail';
  const day = dayLabel(log);
  return (
    <PressScale to={0.97} accessibilityRole="button" accessibilityLabel={`${name}, ${day}, details`} onPress={onPress}>
      <View style={{ ...cardStyle(c), width: WIDTH, padding: PAD }}>
        <HikePicture photo={log.photos[0] ?? null} route={route} seed={log.trail_id} width={WIDTH - PAD * 2 - 2} height={PICTURE_H} radius={12} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, paddingLeft: 2 }}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 14, lineHeight: 18 }}>{name}</Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12, lineHeight: 16, marginTop: 1 }}>{day}</Text>
          </View>
          <TrailPatch trail={trail} rank={null} size={36} />
        </View>
      </View>
    </PressScale>
  );
}

/** Your latest hikes in a row on Rankings, so the journal on the Hikes side is easy to find. */
export function JournalPreview({ logs, trails, onOpen, onSeeAll }: { logs: HikeLog[]; trails: Trail[]; onOpen: (logId: string) => void; onSeeAll: () => void }) {
  const c = useColors();
  const byId = useMemo(() => new Map(trails.map((t) => [t.id, t])), [trails]);
  const latest = useMemo(() => newestHikes(logs, SHOWN), [logs]);
  if (latest.length === 0) return null;
  return (
    <View style={{ marginTop: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 }}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.25} style={{ color: c.fg, fontFamily: fonts.display, fontSize: 20, lineHeight: 25 }}>Your journal</Text>
        <PressScale to={0.96} accessibilityRole="button" accessibilityLabel="See all your hikes" onPress={onSeeAll} hitSlop={{ left: 16, right: 16 }} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44 }}>
          <Text style={{ color: c.accent, fontFamily: fonts.uiSemibold, fontSize: 14 }}>{logs.length > 1 ? `See all ${logs.length}` : 'Open'}</Text>
          <ChevronRight size={16} strokeWidth={2.2} color={c.accent} />
        </PressScale>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 1 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {latest.map((log) => (
          <PreviewCard key={log.id} log={log} trail={byId.get(log.trail_id) ?? null} onPress={() => onOpen(log.id)} />
        ))}
      </ScrollView>
    </View>
  );
}
