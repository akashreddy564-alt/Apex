import { Check, MapPin, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { ContourLoader, Eyebrow, haptics } from '@/components/motion';
import { SearchBox } from '@/components/search/SearchField';
import { useCatalogSearch } from '@/hooks/useCatalogSearch';
import { useColors } from '@/hooks/useColors';
import { useYourStatsByTrail } from '@/hooks/useYourTrailStats';
import { ensureTrail } from '@/lib/catalogRemote';
import { formatOptionalDistance } from '@/lib/format';
import { byNameFirst, pickerSuggestions } from '@/lib/pickerSuggestions';
import { searchTrails } from '@/lib/trailMatch';
import { useTrailCache } from '@/stores/trailCache';
import { withAlpha } from '@/theme/color';
import { fonts } from '@/theme/tokens';

/** Start without a trail; it's named at Finish. */
export const NAME_LATER = '';

function Option({ title, detail, selected, busy, onPress }: { title: string; detail: string; selected: boolean; busy?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected, busy }} accessibilityLabel={title} accessibilityHint={detail} onPress={onPress}>
      <View
        style={{
          minHeight: 60,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 10,
          paddingHorizontal: 16,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: selected ? c.accent : c.raised,
          backgroundColor: selected ? withAlpha(c.accent, 0.1) : c.surface,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16 }} numberOfLines={1}>{title}</Text>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginTop: 2 }} numberOfLines={1}>{detail}</Text>
        </View>
        {busy ? <ContourLoader size="sm" color={c.fgMuted} /> : selected ? <Check size={18} strokeWidth={2.4} color={c.accent} /> : null}
      </View>
    </Pressable>
  );
}

/**
 * Which trail you're about to hike: search every trail, or tap one you've
 * hiked lately. Leaving it for the end is always the first choice.
 */
export function TrailPicker({
  selectedId,
  onSelect,
  onOpening,
}: {
  selectedId: string;
  onSelect: (trailId: string) => void;
  /** Whether a tapped trail is still loading: it isn't picked until it has. */
  onOpening?: (opening: boolean) => void;
}) {
  const c = useColors();
  const field = useRef<TextInput>(null);
  const trails = useTrailCache((s) => s.trails);
  const logs = useTrailCache((s) => s.logs);
  const yours = useYourStatsByTrail();
  const [text, setText] = useState('');
  const [opening, setOpening] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const wanted = useRef<string | null>(null);
  const busy = opening !== null;
  useEffect(() => {
    onOpening?.(busy);
  }, [busy, onOpening]);
  useEffect(
    () => () => {
      // Closed: a trail still loading is no longer wanted.
      wanted.current = null;
      onOpening?.(false);
    },
    [onOpening],
  );
  const query = text.trim();
  const remote = useCatalogSearch(text);

  const chosen = trails.find((trail) => trail.id === selectedId) ?? null;
  const recent = useMemo(() => pickerSuggestions(logs, trails), [logs, trails]);
  // Trails on this phone first, then the server's (nearest first), no repeats.
  const results = useMemo(() => {
    const local = byNameFirst(searchTrails(trails, query, Infinity), query).slice(0, 6);
    const seen = new Set(local.map((trail) => trail.id));
    return [...local, ...remote.hits.filter((hit) => !seen.has(hit.id))].slice(0, 12);
  }, [trails, query, remote.hits]);

  const choose = (id: string) => {
    haptics.select();
    setProblem(null);
    wanted.current = id;
    if (id === NAME_LATER || trails.some((trail) => trail.id === id)) {
      setOpening(null);
      field.current?.blur();
      setText('');
      onSelect(id);
      return;
    }
    // A search hit is only a name until its route is here.
    setOpening(id);
    void ensureTrail(id)
      .catch(() => null)
      .then((trail) => {
        if (wanted.current !== id) return;
        setOpening(null);
        if (!trail) {
          setProblem('Couldn’t open that trail. Check your signal, or name it at the end.');
          return;
        }
        field.current?.blur();
        setText('');
        onSelect(trail.id);
      });
  };

  const detail = (trail: { id: string; region: string }) => {
    const mine = yours.get(trail.id);
    return [trail.region, mine?.distanceKm != null ? `${formatOptionalDistance(mine.distanceKm)} last time` : null].filter(Boolean).join(' · ');
  };

  return (
    <View style={{ gap: 10 }}>
      <SearchBox>
        <TextInput
          ref={field}
          value={text}
          onChangeText={(next) => {
            setText(next);
            setProblem(null);
          }}
          placeholder="Search every trail"
          placeholderTextColor={c.fgMuted}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search trails"
          maxLength={80}
          style={{ flex: 1, height: 46, color: c.fg, fontFamily: fonts.ui, fontSize: 16 }}
        />
        {text ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => { setText(''); field.current?.focus(); }}>
            <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <X size={18} strokeWidth={2} color={c.fgMuted} />
            </View>
          </Pressable>
        ) : null}
      </SearchBox>
      {problem ? <Text accessibilityLiveRegion="polite" style={{ color: c.disliked, fontFamily: fonts.uiMedium, fontSize: 13 }}>{problem}</Text> : null}

      {query ? (
        <>
          {results.map((trail) => (
            <Option key={trail.id} title={trail.name} detail={detail(trail)} selected={trail.id === selectedId} busy={opening === trail.id} onPress={() => choose(trail.id)} />
          ))}
          {results.length === 0 ? (
            <View style={{ paddingVertical: 18, paddingHorizontal: 4, gap: 4 }}>
              <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>
                {remote.loading ? 'Searching trails' : query.length < 3 ? 'Keep typing' : `No trail called “${query}”`}
              </Text>
              {!remote.loading && query.length >= 3 ? (
                <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 }}>Start anyway and name it at the end. It becomes your trail.</Text>
              ) : null}
            </View>
          ) : null}
        </>
      ) : (
        <>
          <Option title="Name it at the end" detail="We’ll suggest a trail from where you start" selected={selectedId === NAME_LATER} onPress={() => choose(NAME_LATER)} />
          {chosen && !recent.some((trail) => trail.id === chosen.id) ? (
            <Option title={chosen.name} detail={detail(chosen)} selected onPress={() => choose(chosen.id)} />
          ) : null}
          {recent.length > 0 ? (
            <View style={{ marginTop: 10, marginBottom: 2, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MapPin size={13} strokeWidth={2} color={c.fgMuted} />
              <Eyebrow>Hiked lately</Eyebrow>
            </View>
          ) : null}
          {recent.map((trail) => (
            <Option key={trail.id} title={trail.name} detail={detail(trail)} selected={trail.id === selectedId} onPress={() => choose(trail.id)} />
          ))}
        </>
      )}
    </View>
  );
}
