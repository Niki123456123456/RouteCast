import { useEffect, useRef } from 'react';
import { Linking } from 'react-native';
import { WebView } from 'react-native-webview';
import { attributionLinks, mapHtml } from './mapDocument';
import type { MapPayload } from './mapDocument';

const source = { html: mapHtml };

export default function RouteMap({ payload }: { payload: MapPayload }) {
  const browser = useRef<WebView<unknown>>(null);
  const draw = () => browser.current?.injectJavaScript(`window.drawRoute?.(${JSON.stringify(payload)}); true;`);
  useEffect(draw, [payload]);

  return (
    <WebView<unknown>
      ref={browser}
      source={source}
      originWhitelist={['*']}
      applicationNameForUserAgent="RouteCast/1.0"
      onLoadEnd={draw}
      onShouldStartLoadWithRequest={({ url }) => {
        if (url === 'about:blank' || url.startsWith('data:text/html')) return true;
        if (attributionLinks.includes(url)) void Linking.openURL(url);
        return false;
      }}
      onOpenWindow={({ nativeEvent }) => {
        if (attributionLinks.includes(nativeEvent.targetUrl)) void Linking.openURL(nativeEvent.targetUrl);
      }}
      scrollEnabled={false}
      javaScriptEnabled
      style={{ backgroundColor: '#e8eee8' }}
    />
  );
}
