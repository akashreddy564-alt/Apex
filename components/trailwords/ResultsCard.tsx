import { Flame } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { shareCardImage } from '@/components/daily/shareCardImage';
import { ContourTexture, CountUp, GrowBar } from '@/components/motion';
import { PrimaryButton, SecondaryButton } from '@/components/social/Buttons';
import { useColors } from '@/hooks/useColors';
import { switchbackNumber } from '@/lib/daily/date';
import { formatTime } from '@/lib/trailwords/puzzle';
import { resultLine, timeBars } from '@/lib/trailwords/result';
import { cardStyle, fonts, numericStyle } from '@/theme/tokens';

export interface ResultsCardProps {
  day: string;
  seconds: number;
  words: number;
  /** Today's average in seconds, once there is one. */
  average: number | null;
  /** Null on a past grid, which leaves the streak alone. */
  streak: number | null;
  /** Sharing to the feed; null when it isn't offered (past grid, signed out). */
  feed: { state: 'idle' | 'sending' | 'error' | 'shared'; onShare: () => void } | null;
  /** Counts the time up from zero, for the moment you solve it. */
  arriving?: boolean;
  onDone?: () => void;
}

function TimeRow({ label, seconds, fraction, color, index }: { label: string; seconds: number; fraction: number; color: string; index: number }) {
  const c = useColors();
  return (
    <View accessible accessibilityLabel={`${label}: ${formatTime(seconds)}`} style={{ gap: 5 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: c.fg2, fontFamily: fonts.uiMedium, fontSize: 13 }}>{label}</Text>
        <Text style={{ color: c.fg, fontSize: 13, ...numericStyle('semibold') }}>{formatTime(seconds)}</Text>
      </View>
      <GrowBar fraction={fraction} color={color} track={c.raised} height={8} index={index} />
    </View>
  );
}

/** Your Switchback result: time, how it compares with today's average, streak, and sharing. */
export function ResultsCard({ day, seconds, words, average, streak, feed, arriving = false, onDone }: ResultsCardProps) {
  const c = useColors();
  const face = useRef<View>(null);
  const [send, setSend] = useState<'idle' | 'busy' | 'copied' | 'failed'>('idle');
  const number = switchbackNumber(day);
  const bars = average == null ? null : timeBars(seconds, average);
  const timeStyle = { ...numericStyle('semibold'), color: c.climb, fontFamily: fonts.displayExtraBold, fontSize: 64, lineHeight: 72, letterSpacing: -1 };

  useEffect(() => {
    if (send !== 'copied') return;
    const timer = setTimeout(() => setSend('idle'), 1600);
    return () => clearTimeout(timer);
  }, [send]);

  const onSend = () => {
    if (send === 'busy') return;
    setSend('busy');
    const message = `Switchback #${number} · all ${words} words in ${formatTime(seconds)} 🥾\nhikeapex.com`;
    void shareCardImage(face, message, 'Send your time').then((outcome) =>
      setSend(outcome === 'copied' ? 'copied' : outcome === 'failed' ? 'failed' : 'idle'),
    );
  };

  return (
    <View style={{ gap: 12 }}>
      {/* The part that gets sent as a picture: no buttons inside. */}
      <View ref={face} collapsable={false} style={[cardStyle(c), { overflow: 'hidden', padding: 20, alignItems: 'center' }]}>
        <ContourTexture seed={`switchback-${day}`} width={420} height={340} opacity={0.55} />
        <Text style={{ color: c.climb, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4 }}>SWITCHBACK #{number}</Text>
        {arriving ? (
          <CountUp value={seconds} format={formatTime} style={[timeStyle, { marginTop: 6 }]} />
        ) : (
          <Text style={[timeStyle, { marginTop: 6 }]}>{formatTime(seconds)}</Text>
        )}
        <Text style={{ color: c.fg, fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 22, textAlign: 'center' }}>
          {resultLine(seconds, average, words)}
        </Text>
        {bars && average != null ? (
          <View style={{ alignSelf: 'stretch', gap: 12, marginTop: 18 }}>
            <TimeRow label="You" seconds={seconds} fraction={bars.you} color={c.climb} index={0} />
            <TimeRow label="Today’s average" seconds={average} fraction={bars.average} color={c.fgFaint} index={1} />
          </View>
        ) : null}
        {streak != null && streak >= 1 ? (
          <View
            accessible
            accessibilityLabel={`${streak} day streak`}
            style={{ marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: c.streak }}
          >
            <Flame size={14} strokeWidth={2.2} color={c.bg} />
            <Text style={{ color: c.bg, fontSize: 14, ...numericStyle('semibold') }}>{streak} day streak</Text>
          </View>
        ) : null}
        <Text style={{ color: c.fgMuted, fontFamily: fonts.uiMedium, fontSize: 12, marginTop: 16 }}>hikeapex.com</Text>
      </View>

      {feed ? (
        <PrimaryButton
          label={feed.state === 'shared' ? 'Shared to your feed ✓' : 'Share to feed'}
          busy={feed.state === 'sending'}
          disabled={feed.state === 'shared'}
          onPress={feed.onShare}
        />
      ) : null}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <SecondaryButton label={send === 'copied' ? 'Copied' : 'Send'} a11y="Send your time" busy={send === 'busy'} onPress={onSend} />
        </View>
        {onDone ? (
          <View style={{ flex: 1 }}>
            <SecondaryButton label="Done" onPress={onDone} />
          </View>
        ) : null}
      </View>
      {feed?.state === 'error' || send === 'failed' ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ ...cardStyle(c), paddingVertical: 10, color: c.fg2, fontFamily: fonts.ui, fontSize: 13, textAlign: 'center' }}
        >
          Couldn’t share. Try again in a moment.
        </Text>
      ) : null}
    </View>
  );
}
