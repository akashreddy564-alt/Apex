import type { ReactNode } from 'react';
import { View } from 'react-native';

import { NearMeButton, PillButton } from '@/components/search/PillButton';
import { LinkRow, PlaceHeading } from '@/components/search/PlaceLinks';
import { ChipRow, SearchChip } from '@/components/search/SearchChip';
import { Note, SectionTitle } from '@/components/search/SectionTitle';
import { TrailResultRow, type TrailRow } from '@/components/search/TrailResultRow';
import type { Here } from '@/hooks/useHere';
import type { OpenTrail } from '@/hooks/useOpenTrail';
import { useTrailOwnerLabels } from '@/hooks/useTrailOwnerLabel';
import { useYourStatsByTrail } from '@/hooks/useYourTrailStats';
import { chipOn, type Chip, type Chips } from '@/lib/searchChips';
import { describeResult } from '@/lib/searchLabels';
import type { SearchPlace } from '@/lib/searchPlaces';
import type { SearchResult } from '@/lib/trailSearch';

const CHIPS: { chip: Chip; label: string }[] = [
  { chip: 'summit', label: 'Summits' },
  { chip: 'waterfall', label: 'Waterfalls' },
  { chip: 'easier', label: 'Easier' },
  { chip: 'inTown', label: 'In town' },
];

interface ResultSectionsProps {
  /** The text these results are for. */
  text: string;
  result: SearchResult;
  chips: Chips;
  here: Here;
  opener: OpenTrail;
  retrying: boolean;
  onOpen: (id: string) => void;
  onChip: (chip: Chip) => void;
  onPick: (place: SearchPlace) => void;
  onNearMe: () => void;
  onRetry: () => void;
}

/** One search's answer, best match first. */
export function ResultSections({ text, result, chips, here, opener, retrying, onOpen, onChip, onPick, onNearMe, onRetry }: ResultSectionsProps) {
  const stats = useYourStatsByTrail();
  const ownerLabel = useTrailOwnerLabels();
  const { status, place, best, yours, known, more, named, asked } = result;
  const view = describeResult(text, result);

  const rows = (trails: TrailRow[]) =>
    trails.map((trail) => <TrailResultRow key={trail.id} trail={trail} yours={stats.get(trail.id)} opener={opener} onOpen={onOpen} />);
  const section = (title: string | null, trails: TrailRow[]): ReactNode =>
    trails.length > 0 ? (
      <>
        {title ? <SectionTitle>{title}</SectionTitle> : <View style={{ height: 6 }} />}
        {rows(trails)}
      </>
    ) : null;

  const friends = new Map(yours.map((trail) => [trail.id, ownerLabel(trail)]));
  const anyFriend = [...friends.values()].some(Boolean);
  const chipTapped = chips.inTown || chips.feature !== null || chips.effort !== null;
  const emptyNotes = view.emptyNotes.map((note) => <Note key={note}>{note}</Note>);

  return (
    <>
      {view.notes.map((note) => <Note key={note}>{note}</Note>)}
      {section('Best match', best ? [best] : [])}
      {section(
        anyFriend ? 'Added by you and friends' : 'Added by you',
        yours.map(({ id, name, region }) => ({ id, name, region, addedBy: friends.get(id) })),
      )}
      {place ? null : result.suggestions.map((p) => <LinkRow key={p.id} icon="place" label={p.label} onPress={() => onPick(p)} />)}

      {view.heading ? <PlaceHeading title={view.heading} also={result.also} onPick={onPick} /> : null}
      {view.heading ? section(view.knownTitle, known) : null}
      {view.heading && (view.answered || chipTapped) ? (
        <ChipRow>
          {CHIPS.filter(({ chip }) => chip !== 'inTown' || place?.kind !== 'state').map(({ chip, label }) => (
            <SearchChip key={chip} label={label} on={chipOn(chip, asked, chips)} onPress={() => onChip(chip)} />
          ))}
        </ChipRow>
      ) : null}
      {view.heading ? section(view.moreTitle, more) : null}

      {status === 'needs-location' ? (
        <>
          <Note>Allow location to see trails near you.</Note>
          <NearMeButton here={here} />
        </>
      ) : null}
      {status === 'failed' ? <Note>Couldn’t search.</Note> : null}
      {status === 'failed' || status === 'offline' ? <PillButton label="Try again" busy={retrying} onPress={onRetry} /> : null}

      {section(view.namedTitle, named)}
      {emptyNotes}
      {view.nothing ? (
        <>
          <Note>{view.nothing}</Note>
          <NearMeButton here={here} onPress={onNearMe} />
        </>
      ) : null}
    </>
  );
}
