import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { FlyoverView } from '@/components/flyover/FlyoverView';
import { useColors } from '@/hooks/useColors';
import { readTopoMessage, topoMapHtml, topoSend, type TopoMapInput, type TopoState } from '@/lib/topoMap';
import { TOPO_ROUTE } from '@/lib/trailCover';

const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? '';
/** No signal looks like silence: past this it's called a failure. */
const WAIT_MS = 20_000;
/** With something else to look at meanwhile, a weak signal gets longer. */
const PATIENT_WAIT_MS = 50_000;
const ME = '#2F6FDE';

/** True when this build can draw the map at all. */
export const canShowTopo = MAPBOX_TOKEN !== '';

export type TopoStatus = 'loading' | 'ready' | 'failed';

/**
 * The zoomable map page. It's built once per `id` and then sent what changed,
 * so a GPS fix moves a dot instead of loading Mapbox again. Hidden until it has
 * something to show, so whatever is behind it stays visible with no signal.
 */
export function TopoView({
  id,
  input,
  state,
  onStatus,
  onMoved,
  retryMs = null,
}: {
  id: string;
  input: TopoMapInput;
  state: TopoState;
  onStatus?: (status: TopoStatus) => void;
  onMoved?: () => void;
  /** Tries again by itself this long after failing. */
  retryMs?: number | null;
}) {
  const c = useColors();
  const [status, setStatus] = useState<TopoStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const latest = useRef({ input, state });
  latest.current = { input, state };
  const html = useMemo(
    () =>
      topoMapHtml(MAPBOX_TOKEN, latest.current.input, latest.current.state, {
        route: TOPO_ROUTE,
        recorded: '#1C211C',
        me: ME,
        bg: c.surface,
        text: c.fg,
      }),
    // Rebuilt for another trail or another try; everything else is sent to the open page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, attempt],
  );

  const report = useRef(onStatus);
  report.current = onStatus;
  useEffect(() => report.current?.(status), [status]);
  useEffect(() => setStatus('loading'), [html]);
  useEffect(() => {
    if (status === 'ready') return;
    if (status === 'failed' && retryMs === null) return;
    const next = status === 'loading' ? () => setStatus('failed') : () => setAttempt((n) => n + 1);
    const timer = setTimeout(next, status === 'loading' ? (retryMs === null ? WAIT_MS : PATIENT_WAIT_MS) : retryMs!);
    return () => clearTimeout(timer);
  }, [status, html, retryMs]);

  const { look, me, track, recenter } = state;
  const send = useMemo(
    () => (status === 'ready' ? topoSend({ look, me, track, recenter }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [status, look, me?.at[0], me?.at[1], track.length, recenter],
  );

  return (
    // Not fully hidden while loading: a web page nobody can see may stop drawing, and never get ready.
    <View style={{ flex: 1, opacity: status === 'ready' ? 1 : 0.02 }} pointerEvents={status === 'ready' ? 'auto' : 'none'}>
      {status === 'failed' ? null : (
        <FlyoverView
          key={attempt}
          html={html}
          background={c.surface}
          send={send}
          onGone={() => setAttempt((n) => n + 1)}
          onMessage={(data) => {
            const msg = readTopoMessage(data);
            if (msg?.type === 'ready') setStatus('ready');
            if (msg?.type === 'moved') onMoved?.();
            // A hiccup after the map is up isn't worth taking the map away for.
            if (msg?.type === 'error') setStatus((now) => (now === 'ready' ? now : 'failed'));
          }}
        />
      )}
    </View>
  );
}
