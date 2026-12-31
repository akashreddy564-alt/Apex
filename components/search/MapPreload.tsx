import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { FlyoverView } from '@/components/flyover/FlyoverView';
import { canShowMap } from '@/components/search/ResultsMap';
import { mapCodeHtml } from '@/lib/resultsMap';

/** Home settles first. */
const START_MS = 2500;
/** On a connection this slow, it stops trying. */
const GIVE_UP_MS = 30_000;

/** Once per launch. */
let done = false;

/**
 * Fetches the map's code while the hiker is on Home, so Search opens with it
 * already on the phone. An invisible page that goes away as soon as it has it.
 */
export function MapPreload() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (done || !canShowMap || Platform.OS === 'web') return;
    const start = setTimeout(() => setOn(true), START_MS);
    const stop = setTimeout(() => setOn(false), START_MS + GIVE_UP_MS);
    return () => {
      clearTimeout(start);
      clearTimeout(stop);
    };
  }, []);
  if (!on) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}>
      <FlyoverView
        html={mapCodeHtml()}
        onMessage={(data) => {
          done = data === 'done';
          setOn(false);
        }}
      />
    </View>
  );
}
