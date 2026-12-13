import { useEffect, useRef } from 'react';
import { mapHtml } from './mapDocument';
import type { MapPayload } from './mapDocument';

export default function RouteMap({ payload }: { payload: MapPayload }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const draw = () => frame.current?.contentWindow?.postMessage({ type: 'routecast-map', payload }, '*');
  useEffect(draw, [payload]);

  return (
    <iframe
      ref={frame}
      title="Streckenkarte mit Wetter-Messpunkten"
      srcDoc={mapHtml}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      onLoad={draw}
      style={{ display: 'block', width: '100%', height: '100%', border: 0 }}
    />
  );
}
