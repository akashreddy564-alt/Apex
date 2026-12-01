import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { ShareBar } from '@/components/daily/ShareBar';
import { SAGE } from '@/components/daily/theme';
import { useColors } from '@/hooks/useColors';
import type { useSwitchback } from '@/hooks/useSwitchback';
import { dayLabel, puzzleNumber } from '@/lib/daily/date';
import { lay, shareSwitchback } from '@/lib/switchback/puzzle';
import { fonts, numericStyle } from '@/theme/tokens';

type Game = ReturnType<typeof useSwitchback>;

function Spark({ deltas, color }: { deltas: readonly number[]; color: string }) {
  const width = 76;
  const height = 36;
  const points = [{ x: 0, y: 0 }];
  for (const step of deltas) points.push({ x: points.length, y: points[points.length - 1]!.y + step });
  const min = Math.min(...points.map((point) => point.y));
  const max = Math.max(...points.map((point) => point.y));
  const span = Math.max(1, max - min);
  const d = points
    .map((point, index) => {
      const x = 4 + (point.x / (points.length - 1)) * (width - 8);
      const y = 4 + (1 - (point.y - min) / span) * (height - 8);
      return `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <Svg width={width} height={height}>
      <Path d={d} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function Chart({ game, width }: { game: Game; width: number }) {
  const c = useColors();
  const height = 168;
  const padX = 10;
  const padY = 16;
  const { profile, gaps } = game.puzzle;
  const min = Math.min(...profile) - 1;
  const max = Math.max(...profile) + 1;
  const xAt = (index: number) => padX + (index / (profile.length - 1)) * (width - padX * 2);
  const yAt = (elev: number) => padY + (1 - (elev - min) / (max - min)) * (height - padY * 2);
  const showAll = game.done && Object.keys(game.placed).length === 0;
  const hidden = new Set<number>();
  if (!showAll) {
    for (const gap of gaps) {
      if (game.placed[gap.id]) continue;
      for (let index = gap.from + 1; index < gap.to; index++) hidden.add(index);
    }
  }
  const solids: string[] = [];
  let run: number[] = [];
  const flush = () => {
    if (run.length > 1) {
      solids.push(run.map((index, order) => `${order ? 'L' : 'M'}${xAt(index).toFixed(1)} ${yAt(profile[index]!).toFixed(1)}`).join(' '));
    }
    run = [];
  };
  for (let index = 0; index < profile.length; index++) {
    if (hidden.has(index)) flush();
    else run.push(index);
  }
  flush();

  return (
    <Svg width={width} height={height}>
      {gaps.map((gap) => {
        if (game.placed[gap.id] || showAll) return null;
        const selected = game.selected === gap.id;
        return (
          <Line
            key={gap.id}
            x1={xAt(gap.from)}
            y1={yAt(profile[gap.from]!)}
            x2={xAt(gap.to)}
            y2={yAt(profile[gap.to]!)}
            stroke={selected ? SAGE : c.fgFaint}
            strokeWidth={selected ? 2 : 1}
            strokeDasharray="4 5"
          />
        );
      })}
      {solids.map((d) => (
        <Path key={d} d={d} stroke={c.fg} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {gaps.map((gap) => {
        const segmentId = game.placed[gap.id];
        if (!segmentId) return null;
        const segment = game.puzzle.tray.find((item) => item.id === segmentId);
        if (!segment) return null;
        const points = lay(profile[gap.from]!, segment.deltas);
        const d = points
          .map((elev, index) => `${index ? 'L' : 'M'}${xAt(gap.from + index).toFixed(1)} ${yAt(elev).toFixed(1)}`)
          .join(' ');
        return <Path key={gap.id} d={d} stroke={SAGE} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />;
      })}
    </Svg>
  );
}

export function SwitchbackPlay({ game }: { game: Game }) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const score = game.best ?? game.moves;
  const eyebrow = `${dayLabel(game.today)} · #${puzzleNumber(game.today)} · streak ${game.streak}`;

  return (
    <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 12, gap: 12 }} onLayout={(event) => setWidth(Math.max(0, event.nativeEvent.layout.width - 32))}>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>{eyebrow}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <Text style={{ color: c.fg, fontSize: 32, ...numericStyle('semibold') }}>{game.done ? score : game.moves}</Text>
        <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13, marginBottom: 6 }}>{game.done ? 'moves' : 'moves so far'}</Text>
      </View>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 13 }}>
        {game.done ? 'Profile rebuilt. Next one at midnight.' : 'Pick a span, then the piece that passes through its mark.'}
      </Text>
      <View style={{ borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, overflow: 'hidden' }}>
        {width > 0 ? <Chart game={game} width={width} /> : <View style={{ height: 168 }} />}
      </View>
      {game.done ? (
        <ShareBar message={shareSwitchback(game.today, score, game.streak)} again="Rebuild again" onAgain={game.replay} />
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {game.puzzle.gaps.map((gap) => {
              const set = Boolean(game.placed[gap.id]);
              const on = game.selected === gap.id;
              return (
                <Pressable
                  key={gap.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Span ${gap.id + 1}, passes ${gap.hintElev}`}
                  accessibilityState={{ selected: on }}
                  onPress={() => game.setSelected(gap.id)}
                  style={{
                    flex: 1,
                    minHeight: 52,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: on ? SAGE : c.border,
                    backgroundColor: c.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: set ? 0.45 : 1,
                  }}
                >
                  <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 13 }}>{set ? 'Set' : `Span ${gap.id + 1}`}</Text>
                  <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 12, marginTop: 2 }}>through {gap.hintElev}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {game.puzzle.tray.map((segment) => {
              const used = Object.values(game.placed).includes(segment.id);
              return (
                <Pressable
                  key={segment.id}
                  accessibilityRole="button"
                  accessibilityLabel={used ? 'Piece placed' : 'Place this piece'}
                  disabled={used || game.selected == null}
                  onPress={() => game.place(segment.id)}
                  style={{
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: c.border,
                    backgroundColor: c.surface,
                    paddingHorizontal: 6,
                    paddingVertical: 4,
                    opacity: used ? 0.35 : game.selected == null ? 0.7 : 1,
                  }}
                >
                  <Spark deltas={segment.deltas} color={used ? c.fgFaint : SAGE} />
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </View>
  );
}
