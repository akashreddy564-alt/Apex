import { ChevronRight } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Text } from 'react-native';

import { PressScale } from '@/components/motion';
import { useAlike } from '@/hooks/useAlike';
import { useColors } from '@/hooks/useColors';
import { NO_WANTS, placeLine } from '@/lib/boardFilter';
import { fonts } from '@/theme/tokens';

/** On a ranked trail's page: its place among hikes as hard, which opens that list. */
export function AlikePlace({ trailId }: { trailId: string }) {
  const c = useColors();
  const router = useRouter();
  const alike = useAlike(trailId);
  if (!alike) return null;
  const line = placeLine(alike.place, alike.total, { ...NO_WANTS, level: String(alike.level) });
  return (
    <PressScale
      to={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${line} you’ve ranked. See the list`}
      onPress={() => router.push({ pathname: '/log', params: { view: 'rankings', effort: String(alike.level), at: String(Date.now()) } })}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48, marginTop: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.raised }}
    >
      <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15, flexShrink: 1 }}>{line}</Text>
      <ChevronRight size={18} strokeWidth={1.6} color={c.fgFaint} />
    </PressScale>
  );
}
