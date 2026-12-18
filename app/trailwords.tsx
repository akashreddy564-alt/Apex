import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/components/motion';
import { SecondaryButton } from '@/components/social/Buttons';
import { Celebration } from '@/components/trailwords/Celebration';
import { ResultsCard, type ResultsCardProps } from '@/components/trailwords/ResultsCard';
import { useColors } from '@/hooks/useColors';
import { useDailyGame } from '@/hooks/useDaily';
import { useInviteProgress } from '@/hooks/useInviteProgress';
import { useSwitchbackAverage } from '@/hooks/useSwitchbackAverage';
import { useTrailWordsToday } from '@/hooks/useTrailWordsToday';
import { switchbackNumber } from '@/lib/daily/date';
import { isArchiveDay, isUnlocked } from '@/lib/invites';
import { buildPuzzle, formatTime, lineCells, SIZE, wordAt, type Cell } from '@/lib/trailwords/puzzle';
import { withAlpha } from '@/theme/color';
import { fonts, numericStyle, tabletColumn } from '@/theme/tokens';

/** Long enough to see the last word light up before the results cover the board. */
const CELEBRATE_AFTER_MS = 500;

type Draft = { found: string[]; seconds: number };

function parseDraft(raw: unknown): Draft | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  if (!Array.isArray(d.found) || typeof d.seconds !== 'number') return null;
  return { found: d.found.filter((w): w is string => typeof w === 'string'), seconds: d.seconds };
}

/**
 * Trail Words: today's word search. Drag across a word (or tap its first and
 * last letters). `?date=` plays a past grid from the archive (an invite
 * reward): no streak, no saved draft, nothing recorded.
 */
export default function TrailWordsScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const game = useDailyGame('trailwords');
  const { date } = useLocalSearchParams<{ date?: string }>();
  const invites = useInviteProgress();
  const past = date && isArchiveDay(date, game.today) && isUnlocked('archive', invites.progress.counted) ? date : null;
  // Wait for the unlock check before picking the grid, so it never flips under you.
  const deciding = Boolean(date) && invites.loading;
  const day = past ?? game.today;
  const puzzle = useMemo(() => buildPuzzle(day), [day]);
  const solvedTime = past ? null : game.best;
  const today = useTrailWordsToday();
  const [feedShare, setFeedShare] = useState<'idle' | 'sending' | 'error'>('idle');

  const average = useSwitchbackAverage(day, solvedTime);
  // Set only by the winning move, so coming back later never replays the confetti.
  const [celebration, setCelebration] = useState<'none' | 'waiting' | 'open'>('none');

  const [found, setFound] = useState<string[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [started, setStarted] = useState(false);
  const [anchor, setAnchor] = useState<Cell | null>(null);
  const [drag, setDragState] = useState<{ a: Cell; b: Cell } | null>(null);
  const dragRef = useRef<{ a: Cell; b: Cell } | null>(null);
  const setDrag = (next: { a: Cell; b: Cell } | null) => {
    dragRef.current = next;
    setDragState(next);
  };
  const restored = useRef(false);
  const scroll = useRef<ScrollView>(null);

  // A new day while open (or back from the background): start the new grid fresh.
  const shownDay = useRef(day);
  useEffect(() => {
    if (shownDay.current === day) return;
    shownDay.current = day;
    setFound([]);
    setSeconds(0);
    setStarted(false);
    setAnchor(null);
    setDrag(null);
    setCelebration('none');
    setFeedShare('idle');
    restored.current = false;
  }, [day]);

  // Pick up where they left off today.
  useEffect(() => {
    if (!game.ready || deciding || restored.current) return;
    restored.current = true;
    const draft = past ? null : parseDraft(game.draft);
    if (draft) {
      setFound(draft.found.filter((w) => puzzle.words.some((p) => p.word === w)));
      setSeconds(draft.seconds);
    }
  }, [deciding, game.draft, game.ready, past, puzzle.words]);

  const done = solvedTime != null || found.length === puzzle.words.length;

  useEffect(() => {
    if (!started || done) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [done, started]);

  useEffect(() => {
    if (celebration !== 'waiting') return;
    const t = setTimeout(() => setCelebration('open'), CELEBRATE_AFTER_MS);
    return () => clearTimeout(t);
  }, [celebration]);

  const palette = [c.climb, c.distance, c.streak, c.fine, c.disliked, c.loved, c.accent, c.fg2];
  const colorOf = (word: string) => palette[puzzle.words.findIndex((w) => w.word === word) % palette.length]!;

  const gridW = Math.min(width - 32, 480);
  const cell = gridW / SIZE;
  const cellAt = (x: number, y: number): Cell => [
    Math.min(SIZE - 1, Math.max(0, Math.floor(y / cell))),
    Math.min(SIZE - 1, Math.max(0, Math.floor(x / cell))),
  ];

  const tryWord = (a: Cell, b: Cell): boolean => {
    const word = wordAt(puzzle, a, b);
    if (!word || found.includes(word)) return false;
    const next = [...found, word];
    setFound(next);
    if (next.length === puzzle.words.length) {
      haptics.success();
      setCelebration('waiting');
      if (!past) {
        game.finish(seconds, 'low');
        game.clearDraft();
      }
    } else {
      haptics.tapMedium();
      if (!past) game.saveDraft({ found: next, seconds } satisfies Draft);
    }
    return true;
  };

  const begin = () => {
    if (!started) setStarted(true);
  };

  const pan = Gesture.Pan()
    .enabled(!done)
    .runOnJS(true)
    .minDistance(4)
    .onBegin((e) => {
      begin();
      const a = cellAt(e.x, e.y);
      setDrag({ a, b: a });
    })
    .onUpdate((e) => {
      const d = dragRef.current;
      if (!d) return;
      const b = cellAt(e.x, e.y);
      if (b[0] !== d.b[0] || b[1] !== d.b[1]) setDrag({ a: d.a, b });
    })
    .onEnd(() => {
      const d = dragRef.current;
      if (d && (d.a[0] !== d.b[0] || d.a[1] !== d.b[1])) {
        if (!tryWord(d.a, d.b)) haptics.select();
        setAnchor(null);
      }
      setDrag(null);
    })
    .onFinalize(() => setDrag(null));

  // Tap the first letter, then the last: works without dragging, and for VoiceOver.
  const tap = Gesture.Tap()
    .enabled(!done)
    .runOnJS(true)
    .onEnd((e) => {
      begin();
      const here = cellAt(e.x, e.y);
      if (!anchor) {
        haptics.select();
        setAnchor(here);
        return;
      }
      if (anchor[0] === here[0] && anchor[1] === here[1]) {
        setAnchor(null);
        return;
      }
      if (!tryWord(anchor, here)) haptics.select();
      setAnchor(null);
    });

  const live = drag ? lineCells(drag.a, drag.b) : null;
  const liveSet = new Set((live ?? []).map(([r, col]) => `${r},${col}`));
  const foundAt = new Map<string, string>();
  for (const w of puzzle.words) {
    if (!found.includes(w.word) && solvedTime == null) continue;
    for (const [r, col] of w.cells) foundAt.set(`${r},${col}`, w.word);
  }

  const time = solvedTime ?? seconds;
  const shareToFeed = () => {
    setFeedShare('sending');
    today
      .share(time, game.streak)
      .then(() => {
        haptics.success();
        setFeedShare('idle');
      })
      .catch(() => setFeedShare('error'));
  };
  const result: ResultsCardProps = {
    day,
    seconds: time,
    words: puzzle.words.length,
    average,
    streak: past ? null : game.streak,
    feed:
      !past && today.signedIn && today.day === game.today
        ? { state: today.shared ? 'shared' : feedShare, onShare: shareToFeed }
        : null,
  };
  const closeCelebration = () => {
    setCelebration('none');
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  if (deciding) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  return (
    <ScrollView ref={scroll} style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={[tabletColumn, { padding: 16, paddingBottom: insets.bottom + 32 }]}>
      {done && celebration === 'none' ? (
        <View style={{ gap: 12 }}>
          <ResultsCard {...result} />
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, textAlign: 'center' }}>
            {past ? 'A past grid: your streak stays as it was.' : 'A new grid lands at midnight.'}
          </Text>
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <View>
              <Text style={{ color: c.climb, fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4 }}>{past ? 'PAST GRID' : 'DAILY'} · #{switchbackNumber(day)}</Text>
              <Text style={{ color: c.fg, fontFamily: fonts.displayExtraBold, fontSize: 26, marginTop: 4 }}>Find {puzzle.words.length} trail words</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: c.fg, fontSize: 22, ...numericStyle('semibold') }}>{formatTime(time)}</Text>
              {past ? null : <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12 }}>{game.streak} day streak</Text>}
            </View>
          </View>
          <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 14, marginTop: 6 }}>
            Drag across a word, or tap its first and last letter. Across, down, diagonal, even backwards.
          </Text>
        </>
      )}

      <GestureDetector gesture={Gesture.Exclusive(pan, tap)} touchAction="none" userSelect="none">
        <View
          accessibilityLabel={`Letter grid, ${SIZE} by ${SIZE}`}
          style={{ width: gridW, height: gridW, alignSelf: 'center', marginTop: 16, borderRadius: 18, backgroundColor: c.surface, borderWidth: 2, borderColor: c.fg, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 }}
        >
          {puzzle.grid.map((row, r) => (
            <View key={r} style={{ flexDirection: 'row' }}>
              {row.map((ch, col) => {
                const k = `${r},${col}`;
                const word = foundAt.get(k);
                const isLive = liveSet.has(k);
                const isAnchor = anchor != null && anchor[0] === r && anchor[1] === col;
                const tint = word ? colorOf(word) : null;
                return (
                  <View
                    key={col}
                    style={{
                      width: cell,
                      height: cell,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: isLive || isAnchor ? withAlpha(c.accent, 0.28) : tint ? withAlpha(tint, 0.22) : 'transparent',
                      borderRadius: cell / 2.6,
                    }}
                  >
                    <Text style={{ color: tint ?? c.fg, fontFamily: tint || isLive ? fonts.uiSemibold : fonts.uiMedium, fontSize: cell * 0.46 }}>{ch}</Text>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </GestureDetector>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18, justifyContent: 'center' }}>
        {puzzle.words.map((w) => {
          const got = found.includes(w.word) || solvedTime != null;
          const tint = colorOf(w.word);
          return (
            <View
              key={w.word}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 12,
                minHeight: 34,
                borderRadius: 999,
                backgroundColor: got ? withAlpha(tint, 0.16) : c.surface,
                borderWidth: 1,
                borderColor: got ? tint : c.raised,
              }}
            >
              {got ? (
                <Animated.View entering={reduceMotion ? undefined : ZoomIn.duration(180)}>
                  <Check size={14} strokeWidth={2.6} color={tint} />
                </Animated.View>
              ) : null}
              <Text style={{ color: got ? tint : c.fg2, fontFamily: fonts.uiSemibold, fontSize: 13, letterSpacing: 0.6, textDecorationLine: got ? 'line-through' : 'none' }}>
                {w.word}
              </Text>
            </View>
          );
        })}
      </View>

      {past ? null : (
        <View style={{ marginTop: 18 }}>
          <SecondaryButton label="Past grids" onPress={() => router.push('/trailwords-archive')} />
        </View>
      )}
      <Celebration visible={celebration === 'open'} {...result} onDone={closeCelebration} />
    </ScrollView>
  );
}
