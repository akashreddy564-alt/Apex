import { useEffect, useRef, type RefObject } from 'react';
import { WebView } from 'react-native-webview';

export interface PageMessage {
  script: string;
  message: string;
}

export interface FlyoverViewProps {
  html: string;
  onMessage: (data: string) => void;
  /** What shows before the page draws. The flyover is dark. */
  background?: string;
  /** Sent to the open page each time it changes: `script` is injected here, `message` is posted on web. */
  send?: PageMessage | null;
  /** Filled with a way to send at any time, for a page that asks many things at once. */
  poster?: RefObject<((what: PageMessage) => void) | null>;
  /** The system closed the page to free memory: it's blank now and needs loading again. */
  onGone?: () => void;
}

/**
 * The flyover page in a WebView. The base URL gives the page an https origin,
 * so a Mapbox token restricted to URLs can allow it (docs/security.md).
 */
export function FlyoverView({ html, onMessage, background = '#09090B', send, poster, onGone }: FlyoverViewProps) {
  const view = useRef<WebView>(null);
  useEffect(() => {
    if (send) view.current?.injectJavaScript(send.script);
  }, [send]);
  useEffect(() => {
    if (!poster) return;
    poster.current = (what) => view.current?.injectJavaScript(what.script);
    return () => {
      poster.current = null;
    };
  }, [poster]);
  return (
    <WebView
      ref={view}
      source={{ html, baseUrl: 'https://flyover.apex.app/' }}
      originWhitelist={['*']}
      onMessage={(event) => onMessage(event.nativeEvent.data)}
      onContentProcessDidTerminate={onGone}
      onRenderProcessGone={onGone}
      style={{ flex: 1, backgroundColor: background }}
      containerStyle={{ backgroundColor: background }}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      webviewDebuggingEnabled={__DEV__}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    />
  );
}
