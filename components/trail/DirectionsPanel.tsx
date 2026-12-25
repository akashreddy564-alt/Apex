import { Linking } from 'react-native';

import { BottomPanel, PanelRow } from '@/components/trail/BottomPanel';
import { appleDirections, googleDirections, placeName } from '@/lib/directions';
import type { TrailPoint } from '@/lib/trailInfo';
import type { Trail } from '@/types/trail';

/** Apple Maps or Google Maps. Google goes to the trail by name, as it knows it. */
export function DirectionsPanel({ trail, point, open, onClose }: { trail: Trail; point: TrailPoint; open: boolean; onClose: () => void }) {
  const place = placeName(trail);
  const go = (url: string) => {
    onClose();
    void Linking.openURL(url).catch(() => undefined);
  };
  return (
    <BottomPanel title="Get directions" open={open} onClose={onClose}>
      <PanelRow title="Google Maps" detail={place ? `To ${place}` : 'To the start of the trail'} onPress={() => go(googleDirections(place ?? point))} />
      <PanelRow title="Apple Maps" detail="To the start of the trail" onPress={() => go(appleDirections(point))} />
      {place ? <PanelRow title="Google Maps, exact point" detail="To the start of the trail, if the name takes you somewhere else" onPress={() => go(googleDirections(point))} /> : null}
    </BottomPanel>
  );
}
