import type { ReactNode } from 'react';
import { View } from 'react-native';

import { PillButton } from '@/components/search/PillButton';
import { LinkRow, PlaceHeading } from '@/components/search/PlaceLinks';
import { ChipRow, SearchChip } from '@/components/search/SearchChip';
import { Note, SectionTitle } from '@/components/search/SectionTitle';
import { TrailResultRow, type TrailRow } from '@/components/search/TrailResultRow';
import type { Here } from '@/hooks/useHere';
import type { OpenTrail } from '@/hooks/useOpenTrail';
import { useTrailOwnerLabels } from '@/hooks/useTrailOwnerLabel';
import { useYourStatsByTrail } from '@/hooks/useYourTrailStats';
import { anyChipSet, chipOn, type Chip, type Chips } from '@/lib/searchChips';
import type { ResultView } from '@/lib/searchLabels';
import type { SearchPlace } from '@/lib/searchPlaces';
import type { SearchResult } from '@/lib/trailSearch';

const CHIPS: { chip: Chip; label: string }[] = [
  { chip: 'summit', label: 'Summits' },
  { chip: 'waterfall', label: 'Waterfalls' },
  { chip: 'easier', label: 'Easier' },
  { chip: 'inTown', label: 'In town' },
];

interface ResultSectionsProps {
  result: SearchResult;
  /** The words for this result. */
  view: ResultView;
  /** As tapped, and as they were for this result. */
  chips: Chips;
  shownChips: Chips;
  /** Shown when "near me" has no position. */
  locationNote: string;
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
export function ResultSections({ result, view, chips, shownChips, locationNote, here, opener, retrying, onOpen, onChip, onPick, onNearMe, onRetry }: ResultSectionsProps) {
  const stats = useYourStatsByTrail();
  const ownerLabel = useTrailOwnerLabels();
  const { status, place, best, yours, known, more, named, asked } = result;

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
  // A chip that was tapped stays, so it can be tapped again. Offline, only to clear one.
  const touched = chips.inTown || chips.feature !== null || chips.effort !== null;
  const anyOn = CHIPS.some(({ chip }) => chipOn(chip, asked, chips));
  const showChips = status === 'offline' ? anyOn : touched || (view.heading !== null && view.answered);
  // A chip's answer is right under it. For a guess ("Chicago Lakes"), the trails of that name come first.
  const noteFirst = anyChipSet(shownChips) || named.length === 0;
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

      {section(view.namedFirstTitle, view.namedFirst)}
      {view.heading ? <PlaceHeading title={view.heading} also={result.also} onPick={onPick} /> : null}
      {showChips ? (
        <ChipRow>
          {CHIPS.filter(({ chip }) => chip !== 'inTown' || place?.kind !== 'state').map(({ chip, label }) => (
            <SearchChip key={chip} label={label} on={chipOn(chip, asked, chips)} onPress={() => onChip(chip)} />
          ))}
        </ChipRow>
      ) : null}
      {noteFirst ? emptyNotes : null}
      {view.heading ? section(view.knownTitle, known) : null}
      {view.heading ? section(view.moreTitle, more) : null}

      {status === 'needs-location' ? (
        <>
          <Note>{locationNote}</Note>
          <PillButton label="Near me" pin busy={here.finding} onPress={() => void here.findMe()} />
        </>
      ) : null}
      {view.failure ? <Note>{view.failure}</Note> : null}
      {view.failure || status === 'offline' ? <PillButton label="Try again" busy={retrying} onPress={onRetry} /> : null}

      {section(view.namedTitle, view.named)}
      {noteFirst ? null : emptyNotes}
      {view.nothing ? (
        <>
          <Note>{view.nothing}</Note>
          <PillButton label="Near me" pin onPress={onNearMe} />
        </>
      ) : null}
    </>
  );
}
