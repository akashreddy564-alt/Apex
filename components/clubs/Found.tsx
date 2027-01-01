import { View } from 'react-native';

import { Card, GoRow, Numbers, Words } from '@/components/clubs/bits';
import type { Found, Wants } from '@/lib/clubs/club';
import { missingWords, tellAgain, whyWords } from '@/lib/clubs/words';
import { dayLine } from '@/lib/clubsApi';

/** One route that came up, with reasons that can be checked and what nobody has filled in. */
export function FoundRoute({ r, wants, slug }: { r: Found; wants: Wants; slug: string }) {
  const why = whyWords(r, wants, 'mi');
  const again = tellAgain(r.again);
  const said = again && !why.includes(again) ? [...why, again] : why;
  return (
    <View style={{ marginTop: 12 }}>
      <Card>
        <GoRow first title={r.name} detail={r.area} to={{ pathname: '/clubs/[slug]/routes/[id]', params: { slug, id: r.id } }} />
        <Numbers of={r} />
        {r.warnings ? <Words>{`Warning: ${r.warnings}`}</Words> : null}
        {r.missing?.length ? <Words strong>{`${missingWords(r.missing)}.`}</Words> : null}
        {said.length ? <Words muted small>{`${said.join('. ')}.`}</Words> : null}
        <Words muted small>{r.led ? `Led ${r.led === 1 ? 'once' : `${r.led} times, last`} on ${dayLine(r.last_led!)}` : 'Not led yet'}</Words>
      </Card>
    </View>
  );
}
