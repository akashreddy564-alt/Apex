import { useEffect, useRef } from 'react';
import { WebView } from 'react-native-webview';

export interface FlyoverViewProps {
  html: string;
  onMessage: (data: string) => void;
  /** What shows before the page draws. The flyover is dark. */
  background?: string;
  /** Sent to the open page each time it changes: `script` is injected here, `message` is posted on web. */
  send?: { script: string; message: string } | null;
  /** The system closed the page to free memory: it's blank now and needs loading again. */
  onGone?: () => void;
}

/**
 * The flyover page in a WebView. The base URL gives the page an https origin,
 * so a Mapbox token restricted to URLs can allow it (docs/security.md).
 */
export function FlyoverView({ html, onMessage, background = '#09090B', send, onGone }: FlyoverViewProps) {
  const view = useRef<WebView>(null);
  useEffect(() => {
    if (send) view.current?.injectJavaScript(send.script);
  }, [send]);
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
