import { useEffect, useRef } from 'react';
import { mapHtml } from './mapDocument';
import type { RouteMapProps } from './mapDocument';

export default function RouteMap({ payload, viewport }: RouteMapProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const draw = () => frame.current?.contentWindow?.postMessage({ type: 'routecast-map', payload }, '*');
  const placeViewport = () => {
    if (viewport) frame.current?.contentWindow?.postMessage({ type: 'routecast-viewport', viewport }, '*');
  };
  useEffect(draw, [payload]);
  useEffect(placeViewport, [viewport]);

  return (
    <iframe
      ref={frame}
      title="Streckenkarte mit Richtungspfeilen"
      srcDoc={mapHtml}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      onLoad={() => {
        placeViewport();
        draw();
      }}
      style={{ display: 'block', width: '100%', height: '100%', border: 0 }}
    />
  );
}
