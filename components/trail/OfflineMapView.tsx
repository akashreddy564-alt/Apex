import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { FlyoverView, type PageMessage } from '@/components/flyover/FlyoverView';
import { useColors } from '@/hooks/useColors';
import { readTiles } from '@/lib/offlineMapFiles';
import { offlineMapHtml, readTileRequest, tilesSend } from '@/lib/offlineMapPage';
import { readTopoMessage, topoSend, type TopoMapInput, type TopoState } from '@/lib/topoMap';
import { TOPO_ROUTE } from '@/lib/trailCover';

const ME = '#2F6FDE';

/** The trail's saved map. Nothing in it needs a signal. */
export function OfflineMapView({ trailId, input, state, onMoved }: { trailId: string; input: TopoMapInput; state: TopoState; onMoved?: () => void }) {
  const c = useColors();
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const post = useRef<((what: PageMessage) => void) | null>(null);
  const latest = useRef(state);
  latest.current = state;
  // By what is in it, not by object: the same route read again must not redraw the page mid-hike.
  const drawn = [trailId, input.path.length, input.recorded?.length ?? 0, input.stops?.length ?? 0, input.miles].join('|');
  const html = useMemo(
    () => offlineMapHtml(input, latest.current, { route: TOPO_ROUTE, recorded: '#1C211C', me: ME, bg: c.surface, text: c.fg }),
    // The state is sent to the open page; a new route, or a page the system closed, needs a new one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [drawn, attempt],
  );
  const { me, track, recenter } = state;
  const send = useMemo(
    () => (ready ? topoSend(latest.current) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ready, me?.at[0], me?.at[1], track.length, recenter],
  );
  return (
    <View style={{ flex: 1 }}>
      <FlyoverView
        key={attempt}
        html={html}
        background="#E9E6DC"
        send={send}
        poster={post}
        onGone={() => {
          setReady(false);
          setAttempt((n) => n + 1);
        }}
        onMessage={(data) => {
          const keys = readTileRequest(data);
          if (keys) {
            void readTiles(trailId, keys).then((tiles) => post.current?.(tilesSend(tiles)));
            return;
          }
          const msg = readTopoMessage(data);
          if (msg?.type === 'ready') setReady(true);
          if (msg?.type === 'moved') onMoved?.();
        }}
      />
    </View>
  );
}
