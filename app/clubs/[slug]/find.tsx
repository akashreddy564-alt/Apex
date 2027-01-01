import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { TextInput, View } from 'react-native';

import { ClubScreen, openOnWeb, Part, Title, Words, Wrong } from '@/components/clubs/bits';
import { FoundRoute } from '@/components/clubs/Found';
import { ChipRow, SearchChip } from '@/components/search/SearchChip';
import { Skeleton } from '@/components/motion';
import { SecondaryButton } from '@/components/social/Buttons';
import { useClubAction, useClubData } from '@/hooks/useClubs';
import { useColors } from '@/hooks/useColors';
import { DISTANCES } from '@/lib/boardFilter';
import { EFFORTS, PACES, TERRAIN, type Ground, type Home, type Pace, type Search, type Wants } from '@/lib/clubs/club';
import { address, MODES, same, tidy, type Mode } from '@/lib/clubs/finder';
import { wantsLine } from '@/lib/clubs/words';
import { clubCall, type Results } from '@/lib/clubsApi';
import { fonts } from '@/theme/tokens';

interface Near { name: string; lon: number; lat: number; km: number }
const AWAY_MI = [10, 25, 50];
const AVOID: Ground[] = ['crossings', 'scramble', 'exposed', 'steep', 'rocky', 'roots'];
const flip = <T,>(list: T[] | undefined, x: T): T[] => (list?.includes(x) ? list.filter((y) => y !== x) : [...(list ?? []), x]);

function Field({ value, onChange, label, onSubmit, max = 60 }: { value: string; onChange: (v: string) => void; label: string; onSubmit?: () => void; max?: number }) {
  const c = useColors();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      onSubmitEditing={onSubmit}
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={c.fgMuted}
      maxLength={max}
      returnKeyType="search"
      autoCorrect={false}
      clearButtonMode="while-editing"
      style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: c.raised, backgroundColor: c.surface, color: c.fg, paddingHorizontal: 14, fontFamily: fonts.ui, fontSize: 16 }}
    />
  );
}

/** Near a place someone types. The phone's own location is never asked for, and the place isn't saved. */
function NearPlace({ near, onChange }: { near: Near | null; onChange: (near: Near | null) => void }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ id: string; name: string; state: string | null; lon: number; lat: number }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const look = async () => {
    if (text.trim().length < 2) return;
    try {
      setFound(await clubCall('find_places', { q: text.trim(), lim: 5 }));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    }
  };
  if (near)
    return (
      <View>
        <Words>{`Near ${near.name}, in a straight line`}</Words>
        <ChipRow>
          {AWAY_MI.map((mi) => <SearchChip key={mi} label={`${mi} mi`} on={Math.round(near.km / 1.609344) === mi} onPress={() => onChange({ ...near, km: mi * 1.609344 })} />)}
          <SearchChip label="Anywhere" onPress={() => onChange(null)} />
        </ChipRow>
      </View>
    );
  return (
    <View style={{ gap: 8 }}>
      <Field label="Near a town or ZIP" value={text} onChange={setText} onSubmit={() => void look()} />
      <SecondaryButton compact label="Look it up" disabled={text.trim().length < 2} onPress={() => void look()} />
      {found?.length === 0 ? <Words muted>No place by that name.</Words> : null}
      {found?.map((p) => (
        <SecondaryButton key={p.id} compact label={[p.name, p.state].filter(Boolean).join(', ')} onPress={() => onChange({ name: p.name, lon: p.lon, lat: p.lat, km: 25 * 1.609344 })} />
      ))}
      <Wrong>{error}</Wrong>
    </View>
  );
}

function Finder({ club: k, setup, start }: { club: Home; setup: { wants: Wants; mine: Search[]; club: Search[] }; start: Search | undefined }) {
  const { id, slug } = k.club;
  const [wants, setWants] = useState<Wants>(start?.wants ?? {});
  const [mode, setMode] = useState<Mode>('best');
  const [text, setText] = useState('');
  const [near, setNear] = useState<Near | null>(null);
  const [open, setOpen] = useState(false);
  const [got, setGot] = useState<Results | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const turn = useRef(0);
  const { run, busy, error } = useClubAction();
  const set = (change: Partial<Wants>) => setWants((w) => tidy({ ...w, ...change }));

  const look = async (offset: number) => {
    const me = offset ? turn.current : ++turn.current;
    setMore(offset > 0);
    try {
      const next = await clubCall<Results>('find_club_routes', { p_club: id, p_wants: near ? { ...wants, near: { lon: near.lon, lat: near.lat, km: near.km } } : wants, p_mode: mode, p_text: text.trim(), p_offset: offset });
      if (me !== turn.current) return;
      setTrouble(null);
      setGot((was) => (offset && was ? { ...next, routes: [...was.routes, ...next.routes] } : next));
    } catch (e) {
      if (me !== turn.current) return;
      setTrouble(e instanceof Error ? e.message : 'Something went wrong. Try again.');
      setGot(null);
    } finally {
      setMore(false);
    }
  };
  const asked = JSON.stringify([wants, mode, text.trim(), near]);
  useEffect(() => {
    const wait = setTimeout(() => void look(0), 250);
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `asked` is all of it, by value
  }, [asked]);

  const presets = [...(Object.keys(setup.wants).length ? [{ id: 'usual', name: 'My usual', wants: setup.wants }] : []), ...setup.club, ...setup.mine];
  const narrowed = Object.keys(wants).length > 0 || near !== null;
  const query = address(wants, mode, text);
  return (
    <View style={{ gap: 12 }}>
      <Title>Find a hike</Title>
      <Words muted small>Estimated effort comes from distance and climb only, so read the pace, the terrain and the leader’s warning too.</Words>
      {presets.length ? <ChipRow>{presets.map((s) => <SearchChip key={s.id} label={s.name} on={!near && same(wants, s.wants)} onPress={() => setWants(s.wants)} />)}</ChipRow> : null}
      <Field label="Route or place in this club" value={text} onChange={setText} />
      <Words>{wantsLine(wants, 'mi', near)}</Words>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <SecondaryButton compact label={open ? 'Done' : narrowed ? 'Change' : 'Narrow it down'} onPress={() => setOpen(!open)} />
        {narrowed || text ? <SecondaryButton compact label="Clear" onPress={() => { setWants({}); setNear(null); setText(''); }} /> : null}
      </View>
      {open ? (
        <View style={{ gap: 12 }}>
          <View><Words strong>Distance</Words><ChipRow>{DISTANCES.map((d) => { const on = wants.min_m === d.min_m && wants.max_m === d.max_m; return <SearchChip key={d.label} label={d.label} on={on} onPress={() => set(on ? { min_m: undefined, max_m: undefined } : { min_m: d.min_m, max_m: d.max_m })} />; })}</ChipRow></View>
          <View><Words strong>Estimated effort</Words><ChipRow>{EFFORTS.map((e, i) => <SearchChip key={e} label={e} on={wants.levels?.includes(String(i)) ?? false} onPress={() => set({ levels: flip(wants.levels, String(i)) })} />)}</ChipRow></View>
          <View><Words strong>Pace</Words><ChipRow>{(Object.keys(PACES) as Pace[]).map((p) => <SearchChip key={p} label={PACES[p]} on={wants.paces?.includes(p) ?? false} onPress={() => set({ paces: flip(wants.paces, p) })} />)}</ChipRow></View>
          <View><Words strong>Leave out</Words><ChipRow>{AVOID.map((g) => <SearchChip key={g} label={TERRAIN[g]} on={wants.avoid?.includes(g) ?? false} onPress={() => set({ avoid: flip(wants.avoid, g) })} />)}</ChipRow></View>
          <NearPlace near={near} onChange={setNear} />
          {Object.keys(wants).length && !presets.some((s) => same(wants, s.wants)) ? (
            name === null ? (
              <SecondaryButton compact label="Save this search" onPress={() => setName('')} />
            ) : (
              <View style={{ gap: 8 }}>
                <Field label="Name for this search" max={40} value={name} onChange={setName} />
                <SecondaryButton compact label="Save it just for me" busy={busy !== null} disabled={name.trim().length < 2} onPress={() => void run('save_hike_search', { p_name: name.trim(), p_wants: wants, p_club: null, p_search: null }).then((ok) => ok && setName(null))} />
              </View>
            )
          ) : null}
          <Wrong>{error}</Wrong>
        </View>
      ) : null}
      <ChipRow>{(Object.keys(MODES) as Mode[]).map((m) => <SearchChip key={m} label={MODES[m]} on={mode === m} onPress={() => setMode(m)} />)}</ChipRow>

      {trouble ? <Wrong retry={() => void look(0)}>{trouble}</Wrong> : !got ? <Skeleton shape="row" count={4} /> : (
        <View>
          <View accessibilityLiveRegion="polite"><Words strong>{got.total ? `${got.total} ${got.total === 1 ? 'route' : 'routes'}` : mode === 'again' ? 'Nothing here members have said they’d repeat.' : mode === 'new' ? 'Nothing left that isn’t in your log.' : 'Nothing fits all of that.'}</Words></View>
          {got.routes.map((r) => <FoundRoute key={r.id} r={r} wants={wants} slug={slug} />)}
          {got.routes.length < got.total ? <View style={{ marginTop: 14 }}><SecondaryButton label="Show more" busy={more} onPress={() => void look(got.routes.length)} /></View> : null}
          {got.unsure.length ? (
            <Part title={`Needs confirmation (${got.unsure_total})`}>
              <Words muted>These could fit, but something you asked for isn’t filled in.</Words>
              {got.unsure.map((r) => <FoundRoute key={r.id} r={r} wants={wants} slug={slug} />)}
            </Part>
          ) : null}
        </View>
      )}
      <Part>
        <SecondaryButton label="Compare on the web" onPress={() => openOnWeb(`clubs/${slug}/find${query ? `?${query}` : ''}`)} />
      </Part>
    </View>
  );
}

export default function FindScreen() {
  const { slug = '', search } = useLocalSearchParams<{ slug?: string; search?: string }>();
  const club = useClubData<Home | null>('club_home', { p_slug: slug }, slug !== '');
  const setup = useClubData<{ wants: Wants; mine: Search[]; club: Search[] } | null>('my_hike_setup', { p_club: club.data?.club.id }, Boolean(club.data));
  const both = {
    ...club,
    data: club.data && setup.data ? { club: club.data, setup: setup.data } : club.data === null || setup.data === null ? null : undefined,
    loading: club.loading || (Boolean(club.data) && setup.loading),
    error: club.error ?? setup.error,
  };
  return (
    <>
      <Stack.Screen options={{ title: club.data?.club.name ?? '' }} />
      <ClubScreen got={both}>{(d) => <Finder key={search ?? ''} {...d} start={[...d.setup.club, ...d.setup.mine].find((s) => s.id === search)} />}</ClubScreen>
    </>
  );
}
