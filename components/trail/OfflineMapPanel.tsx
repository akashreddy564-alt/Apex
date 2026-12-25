import { useRouter } from 'expo-router';

import { BottomPanel, PanelRow } from '@/components/trail/BottomPanel';
import { megabytes } from '@/lib/offlineTiles';
import { useOfflineMaps } from '@/stores/offlineMapsStore';

/** What a saved map does, and the way to delete it. */
export function OfflineMapPanel({ trailId, open, onClose }: { trailId: string; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const map = useOfflineMaps((s) => s.maps.find((row) => row.trailId === trailId));
  const remove = useOfflineMaps((s) => s.remove);
  return (
    <BottomPanel title="Map saved" note="This map works with no signal, here and while you record the hike. GPS doesn’t need a signal either." open={open} onClose={onClose}>
      <PanelRow
        accent
        title="Open the map"
        detail="Topo map with your route"
        onPress={() => {
          onClose();
          router.push({ pathname: '/trail-map/[id]', params: { id: trailId } });
        }}
      />
      <PanelRow
        title="Delete from this phone"
        detail={map ? `Frees ${megabytes(map.bytes)}. You can save it again any time.` : 'You can save it again any time.'}
        onPress={() => {
          onClose();
          remove(trailId);
        }}
      />
    </BottomPanel>
  );
}
