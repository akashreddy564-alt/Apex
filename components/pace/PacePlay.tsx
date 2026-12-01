import { Pressable, ScrollView, Text, View } from 'react-native';

import { ShareBar } from '@/components/daily/ShareBar';
import { INK, SAGE } from '@/components/daily/theme';
import { PressScale } from '@/components/motion';
import { useColors } from '@/hooks/useColors';
import type { usePace } from '@/hooks/usePace';
import { dayLabel, puzzleNumber } from '@/lib/daily/date';
import { sharePace, type Offer } from '@/lib/pace/puzzle';
import { fonts, numericStyle } from '@/theme/tokens';

type Game = ReturnType<typeof usePace>;

function offerLabel(offer: Offer): string {
  if (offer.kind === 'water') return `Water · ${offer.minutes} min`;
  if (offer.kind === 'shelter') return `Shelter · ${offer.minutes} min`;
  return `View · ${offer.minutes} min`;
}

function outcome(game: Game): string {
  if (game.done) return `Clean plan. ${game.best ?? game.plan?.light} min of light.`;
  const last = game.last;
  if (!last) return 'Stop where it pays. Then set out.';
  if (last.reason === 'bonk') return `Out of energy on ${game.puzzle.legs[last.failedAt ?? 0]?.name}.`;
  if (last.reason === 'dark') return `Out of light at ${game.puzzle.legs[last.failedAt ?? 0]?.name}.`;
  return `Summit, ${last.light} min of light. A quicker plan exists.`;
}

export function PacePlay({ game }: { game: Game }) {
  const c = useColors();
  const eyebrow = `${dayLabel(game.today)} · #${puzzleNumber(game.today)} · streak ${game.streak}`;
  const light = game.best ?? game.plan?.light ?? 0;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28, gap: 12 }}>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.2 }}>{eyebrow}</Text>
      <Text style={{ color: c.fgMuted, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21 }}>
        Stop where it pays. Then set out.
      </Text>
      <View style={{ borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
        {game.puzzle.legs.map((leg, index) => {
          const on = game.take[index] && leg.offer != null;
          return (
            <View
              key={`${leg.name}-${index}`}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderTopWidth: index ? 1 : 0,
                borderTopColor: c.border,
                gap: 6,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 15 }}>{leg.name}</Text>
                <Text style={{ color: c.fgMuted, fontSize: 13, ...numericStyle('medium') }}>
                  {leg.minutes} min · {leg.energy} energy
                </Text>
              </View>
              {leg.offer ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: Boolean(on) }}
                  accessibilityLabel={`${leg.name}, ${offerLabel(leg.offer)}, ${on ? 'stopping' : 'pushing on'}`}
                  disabled={game.done}
                  onPress={() => game.toggle(index)}
                  style={{
                    alignSelf: 'flex-start',
                    minHeight: 36,
                    paddingHorizontal: 10,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: on ? SAGE : c.border,
                    backgroundColor: on ? SAGE : 'transparent',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: on ? INK : c.fg, fontFamily: fonts.uiMedium, fontSize: 13 }}>
                    {on ? 'Stopping' : 'Push on'} · {offerLabel(leg.offer)}
                  </Text>
                </Pressable>
              ) : (
                <Text style={{ color: c.fgFaint, fontFamily: fonts.ui, fontSize: 13 }}>No stop</Text>
              )}
            </View>
          );
        })}
      </View>
      {game.last || game.done ? (
        <Text style={{ color: game.done ? SAGE : c.fg, fontFamily: fonts.uiMedium, fontSize: 15, lineHeight: 21 }}>{outcome(game)}</Text>
      ) : null}
      {game.done ? (
        <ShareBar message={sharePace(game.today, light, game.streak)} again="Plan again" onAgain={game.replay} />
      ) : (
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Set out"
          onPress={game.setOut}
          style={{ alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: SAGE, minHeight: 48 }}
        >
          <Text style={{ color: INK, fontFamily: fonts.uiSemibold, fontSize: 15 }}>Set out</Text>
        </PressScale>
      )}
    </ScrollView>
  );
}
