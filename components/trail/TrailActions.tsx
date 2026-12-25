import { Bookmark, CircleCheck, Download, Navigation, Watch, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { haptics, PressScale } from '@/components/motion';
import { DirectionsPanel } from '@/components/trail/DirectionsPanel';
import { GpxPanel, hasGpx } from '@/components/trail/GpxPanel';
import { OfflineMapPanel } from '@/components/trail/OfflineMapPanel';
import { useColors } from '@/hooks/useColors';
import { isCatalogTrail } from '@/lib/catalog';
import { canSaveMaps } from '@/lib/offlineMapFiles';
import { say } from '@/lib/say';
import { trailheadPoint } from '@/lib/trailInfo';
import { useOfflineMaps } from '@/stores/offlineMapsStore';
import { useSavedTrails } from '@/stores/savedTrailsStore';
import { fonts } from '@/theme/tokens';
import type { Trail } from '@/types/trail';

type Panel = 'directions' | 'offline' | 'gpx';

/** The four things to do with a trail before you go, at the top of its page. */
export function TrailActions({ trail }: { trail: Trail }) {
  const c = useColors();
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  const { id, name, region } = trail;
  const saved = useSavedTrails((s) => s.saved.some((row) => row.trailId === id));
  const toggle = useSavedTrails((s) => s.toggle);
  const offline = useOfflineMaps((s) => s.maps.some((map) => map.trailId === id));
  const saving = useOfflineMaps((s) => s.saving[id]);
  const saveMap = useOfflineMaps((s) => s.save);
  const stopMap = useOfflineMaps((s) => s.remove);
  const point = trailheadPoint(trail);
  const hasRoute = (trail.path?.coordinates?.length ?? 0) >= 2;
  const running = saving && !saving.failed ? saving : null;
  const percent = running && running.total > 0 ? Math.round((running.done / running.total) * 100) : 0;

  const offlineTap = () => {
    if (offline) return setPanel('offline');
    if (running) return stopMap(id);
    haptics.select();
    void saveMap(trail).then(() => {
      if (useOfflineMaps.getState().maps.some((map) => map.trailId === id)) {
        haptics.success();
        say('Map saved. It works with no signal.');
      }
    });
  };

  const action = (Icon: LucideIcon, label: string, a11yLabel: string, onPress: () => void, on = false, warn = false) => (
    <PressScale
      key={label}
      to={0.94}
      haptic={false}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{ flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 2, borderRadius: 16, backgroundColor: c.surface, borderWidth: 1, borderColor: warn ? c.disliked : on ? c.accent : c.border }}
    >
      <Icon size={20} strokeWidth={1.9} color={on ? c.accent : c.fg} fill={on && Icon === Bookmark ? c.accent : 'transparent'} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color: warn ? c.disliked : on ? c.accent : c.fg, fontFamily: fonts.uiMedium, fontSize: 12 }}>{label}</Text>
    </PressScale>
  );

  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {action(Bookmark, saved ? 'Saved' : 'Save', saved ? `Remove ${name} from saved` : `Save ${name} for later`, () => {
        if (saved) haptics.select();
        else haptics.success();
        toggle({ trailId: id, name, region });
      }, saved)}
      {point ? action(Navigation, 'Directions', 'Directions to the trail', () => setPanel('directions')) : null}
      {hasRoute && canSaveMaps && isCatalogTrail(trail)
        ? action(
            offline ? CircleCheck : Download,
            offline ? 'Offline' : running ? `${percent}%` : saving?.failed ? 'Try again' : 'Offline map',
            offline ? 'Map saved for no signal' : running ? `Saving the map, ${percent} percent. Tap to stop` : saving?.failed ? 'Couldn’t save the map. Try again' : 'Save the map for no signal',
            offlineTap,
            offline,
            saving?.failed === true,
          )
        : null}
      {hasGpx(trail) ? action(Watch, 'To watch', 'Send this trail to a watch or another app', () => setPanel('gpx')) : null}
      {point ? <DirectionsPanel trail={trail} point={point} open={panel === 'directions'} onClose={close} /> : null}
      <OfflineMapPanel trailId={id} open={panel === 'offline'} onClose={close} />
      {hasGpx(trail) ? <GpxPanel trail={trail} open={panel === 'gpx'} onClose={close} /> : null}
    </View>
  );
}
