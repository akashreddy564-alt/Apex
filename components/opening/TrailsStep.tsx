import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import { GoatSays } from '@/components/brand/GoatSays';
import { Skeleton } from '@/components/motion';
import { StepTitle } from '@/components/opening/StepTitle';
import { SaveTrailRow } from '@/components/trail/SaveTrailRow';
import type { DistanceBand, Interest } from '@/lib/onboarding';
import { say } from '@/lib/say';
import { findSetupTrails, type SetupFind } from '@/lib/setupNear';
import { FEATURE_WORDS } from '@/lib/setupTrails';
import { awayLabel } from '@/lib/trailSearchRules';
import { useSavedTrails } from '@/stores/savedTrailsStore';

/**
 * Looks while the step is open. Coming back with the same answers shows the
 * same trails; a look that found nothing near tries again.
 */
export function useSetupTrails(active: boolean, interests: readonly Interest[], band: DistanceBand | null): SetupFind | null {
  const [found, setFound] = useState<{ key: string; find: SetupFind } | null>(null);
  const key = `${[...interests].sort().join()}|${band}`;
  const settled = useRef<string | null>(null);
  useEffect(() => {
    if (!active || settled.current === key) return;
    let left = false;
    setFound(null);
    void findSetupTrails(interests, band).then((find) => {
      if (left) return;
      if (find.kind !== 'popular') settled.current = key;
      setFound({ key, find });
    });
    return () => {
      left = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key]);
  return found?.key === key ? found.find : null;
}

const WORDS = {
  looking: { title: 'Looking near you', body: 'Finding trails that fit your answers.' },
  fits: { title: 'These fit you', body: 'Picked from your answers. Save one for whenever you like.' },
  near: { title: 'Trails near you', body: 'Not an exact match, but close to home. Save one for whenever you like.' },
  popular: { title: 'Popular on Apex', body: 'Allow location any time to see trails near you. Save one you’d love to do.' },
  // Allowed, but nothing came back: don't ask for what they just gave.
  missed: { title: 'Popular on Apex', body: 'Couldn’t load trails near you just now. Save one you’d love to do.' },
} as const;

/** What the answers were for: real trails, with real ratings, that can be kept. */
export function TrailsStep({ find }: { find: SetupFind | null }) {
  const reduce = useReducedMotion();
  const saved = useSavedTrails((s) => s.saved);
  const toggle = useSavedTrails((s) => s.toggle);
  const words = WORDS[find?.kind === 'popular' && find.allowed ? 'missed' : (find?.kind ?? 'looking')];
  const kept = find?.trails.some(({ trail }) => saved.some((row) => row.trailId === trail.id));
  const title = words.title;
  useEffect(() => {
    if (find) say(title);
  }, [find, title]);
  return (
    <View style={{ gap: 22 }}>
      <StepTitle eyebrow="Your trails" title={title} body={words.body} />
      {find ? (
        <View style={{ gap: 12 }}>
          {find.trails.map(({ trail, feature, awayM }, i) => (
            <Animated.View key={trail.id} entering={reduce ? undefined : FadeInDown.delay(i * 110).duration(360)}>
              <SaveTrailRow
                name={trail.name}
                place={[feature && FEATURE_WORDS[feature], awayLabel(awayM) ?? trail.region].filter(Boolean).join(' · ')}
                trail={trail}
                saved={saved.some((row) => row.trailId === trail.id)}
                onSave={() => toggle({ trailId: trail.id, name: trail.name, region: trail.region, from: 'setup' })}
              />
            </Animated.View>
          ))}
        </View>
      ) : (
        <Skeleton shape="row" count={3} />
      )}
      {kept ? <GoatSays size={84} play={false} lines={['Good pick. It’ll be on Home, no rush.']} /> : null}
    </View>
  );
}
