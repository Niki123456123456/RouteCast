import leaflet from '../data/leaflet.generated.json';
import { windDisplay } from '../analysis';
import type { Ride, WindSpan } from '../analysis';
import { routeLength } from '../routes';
import type { Coordinate, Direction, Route } from '../routes';

const numberLabel = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const noWindDataColor = '#59747b';

type Track = { color: string; wet: boolean; lines: Coordinate[][] };

export const attributionLinks = [
  'https://openfreemap.org/', 'https://openmaptiles.org/', 'https://www.openstreetmap.org/copyright',
];

function interpolatePoint(start: Coordinate, end: Coordinate, fraction: number): Coordinate {
  if (fraction <= 0) return start;
  if (fraction >= 1) return end;
  return [
    start[0] + (end[0] - start[0]) * fraction,
    start[1] + (end[1] - start[1]) * fraction,
  ];
}

function trackColors(route: Route, direction: Direction, spans: WindSpan[]): Track[] {
  if (!spans.length) return [{ color: noWindDataColor, wet: false, lines: route.paths }];

  const tracks = new Map<string, Track>();
  const reversed = direction === 'reverse';
  const paths = reversed ? route.paths.slice().reverse().map((line) => line.slice().reverse()) : route.paths;
  const length = routeLength(route);
  let at = 0;
  let leg = 0;
  let span = 0;

  for (const path of paths) {
    let activeSpan = -1;
    let line: Coordinate[] = [];

    for (let point = 1; point < path.length; point++, leg++) {
      const index = reversed ? route.legs.length - 1 - leg : leg;
      const end = reversed ? length - (route.legs[index - 1]?.[0] ?? 0) : route.legs[index][0];
      const start = at;

      while (at < end) {
        if (at >= spans[span].end) span++;
        const { end: spanEnd, kind, wet } = spans[span];
        const to = Math.min(end, spanEnd);

        if (activeSpan !== span) {
          const color = windDisplay[kind].color;
          const key = `${kind}-${wet}`;
          const track = tracks.get(key) ?? { color, wet, lines: [] };
          line = [interpolatePoint(path[point - 1], path[point], (at - start) / (end - start))];
          track.lines.push(line);
          tracks.set(key, track);
          activeSpan = span;
        }

        line.push(interpolatePoint(path[point - 1], path[point], (to - start) / (end - start)));
        at = to;
      }
    }
  }
  return Array.from(tracks.values());
}

export function mapPayload(route: Route, direction: Direction, ride: Ride | null) {
  const first = route.paths[0][0];
  const lastPath = route.paths[route.paths.length - 1];
  const last = lastPath[lastPath.length - 1];
  const reversed = direction === 'reverse';

  return {
    id: route.id,
    tracks: trackColors(route, direction, ride?.windSpans ?? []),
    arrows: route.arrows[direction],
    start: reversed ? last : first,
    finish: reversed ? first : last,
    lengthKm: numberLabel.format(routeLength(route) / 1000),
  };
}

export type MapPayload = ReturnType<typeof mapPayload>;
export type MapViewport = {
  top: number;
  right: number;
  bottom: number;
  controlsTop: number;
};
export type RouteMapProps = { payload: MapPayload; viewport?: MapViewport };

export const mapHtml = `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.css"
    integrity="sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK" crossorigin="anonymous">
  <style>${leaflet.css}
    html, body, #map { height: 100%; margin: 0; }
    #map { background: #e8eee8; }
    .leaflet-container { font: 13px system-ui, sans-serif; color: #172f30; }
    .endpoint { background: #173b3b; color: white; border: 2px solid white; box-sizing: border-box;
      display: grid; place-items: center; border-radius: 50%; font-weight: 750; box-shadow: 0 1px 5px #0005; }
    .direction-arrow { display: grid; place-items: center; filter: drop-shadow(0 1px 2px #0006); }
    .direction-arrow span { display: grid; place-items: center; }
    .direction-arrow span::before, .direction-arrow span::after { content: ''; grid-area: 1 / 1;
      clip-path: polygon(50% 5%, 95% 78%, 65% 65%, 65% 95%, 35% 95%, 35% 65%, 5% 78%); }
    .direction-arrow span::before { width: 19px; height: 19px; background: white; }
    .direction-arrow span::after { width: 14px; height: 14px; background: #173b3b; }
    .leaflet-bar a { color: #163632; }
    .leaflet-top.leaflet-left { top: var(--routecast-controls-top, 0px); }
    .fit { position: absolute; top: calc(83px + var(--routecast-controls-top, 0px)); left: 10px; height: 32px; width: 32px; z-index: 500;
      border: 2px solid #0003; background: white; border-radius: 4px; cursor: pointer; font-size: 17px; color: #163632; }
    .map-status { position: absolute; top: calc(10px + var(--routecast-status-top, 0px));
      right: calc(10px + var(--routecast-status-right, 0px)); z-index: 500; background: #fffe;
      border-radius: 5px; padding: 5px 8px; color: #315451; font: 12px system-ui, sans-serif; pointer-events: none; }
  </style>
</head>
<body>
  <div id="map" aria-label="Interaktive Streckenkarte mit Richtungspfeilen alle zwei Kilometer"></div>
  <div id="map-status" class="map-status" role="status">Grundkarte lädt …</div>
  <button class="fit" id="fit" type="button" aria-label="Ganze Route anzeigen" title="Ganze Route anzeigen">⌖</button>
  <script>${leaflet.js}</script>
  <script>
    const map = L.map('map', { scrollWheelZoom: false, zoomControl: false, maxZoom: 19, preferCanvas: true });
    L.control.zoom({ zoomInTitle: 'Hineinzoomen', zoomOutTitle: 'Herauszoomen' }).addTo(map);
    L.control.scale({ imperial: false }).addTo(map);
    const [freeMap, mapTiles, osm] = ${JSON.stringify(attributionLinks)};
    const credit = (href, label) => '<a href="' + href + '" target="_blank" rel="noopener">' + label + '</a>';
    map.attributionControl.addAttribution(credit(freeMap, 'OpenFreeMap') + ' · '
      + credit(mapTiles, '© OpenMapTiles') + ' · ' + credit(osm, '© OpenStreetMap'));

    function loadScript(src, integrity) {
      return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.crossOrigin = 'anonymous';
        script.integrity = integrity;
        script.src = src;
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    }

    const mapStatus = document.getElementById('map-status');
    let styleLoaded = false;
    const showMapError = () => { if (!styleLoaded) mapStatus.textContent = 'Grundkarte nicht verfügbar'; };
    const mapTimeout = setTimeout(showMapError, 15000);
    loadScript('https://cdn.jsdelivr.net/npm/maplibre-gl@5.24.1/dist/maplibre-gl.js',
      'sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL')
      .then(() => loadScript('https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.1.4/leaflet-maplibre-gl.js',
        'sha384-tXYNKOHx4T02jMP7YYCtBxPIv1B5gaA5mcVPBzqMp6d7VzWzxJgI2aWF/nJLrQdS'))
      .then(() => map.whenReady(() => {
        try {
          const layer = L.maplibreGL({ style: 'https://tiles.openfreemap.org/styles/positron', attributionControl: false }).addTo(map);
          layer.getMaplibreMap().once('load', () => {
            styleLoaded = true;
            clearTimeout(mapTimeout);
            mapStatus.hidden = true;
          }).on('error', showMapError);
        } catch {
          showMapError();
        }
      }))
      .catch(showMapError);
    const geometry = L.featureGroup().addTo(map);
    const markers = L.layerGroup().addTo(map);
    let routeId;
    let viewport;
    const fit = () => {
      if (!geometry.getLayers().length) return;
      const { x: width, y: height } = map.getSize();
      const top = viewport?.top ?? 0;
      const bottom = viewport?.bottom ?? 0;
      const scale = top + bottom ? Math.min(1, Math.max(0, height - 155) / (top + bottom)) : 1;
      map.fitBounds(geometry.getBounds(), {
        paddingTopLeft: [32, 30 + top * scale],
        paddingBottomRight: [32 + Math.min(viewport?.right ?? 0, Math.max(0, width - 190)), 30 + bottom * scale],
        maxZoom: 15,
      });
    };
    document.getElementById('fit').addEventListener('click', fit);

    function addEndpoint(coordinate, label, glyph, distance) {
      const content = document.createElement('div');
      content.textContent = label + ' · ' + distance + ' km';
      L.marker(coordinate, {
        title: label, alt: label, zIndexOffset: 1000,
        icon: L.divIcon({ className: 'endpoint', html: glyph, iconSize: [25, 25] }),
      }).addTo(markers).bindPopup(content);
    }

    window.drawRoute = function (data) {
      geometry.clearLayers();
      markers.clearLayers();
      const style = { smoothFactor: 0, interactive: false };
      const outlines = data.tracks.flatMap((track) => track.lines);
      const wet = data.tracks.filter((track) => track.wet).flatMap((track) => track.lines);
      L.polyline(outlines, { ...style, color: '#ffffff', weight: 10, opacity: 0.87 }).addTo(geometry);
      if (wet.length) L.polyline(wet, { ...style, color: '#236fa5', weight: 9, opacity: 0.72 }).addTo(geometry);
      for (const track of data.tracks) {
        L.polyline(track.lines, { ...style, lineCap: 'butt', color: track.color, weight: 5, opacity: 0.95 }).addTo(geometry);
      }
      for (const arrow of data.arrows) {
        const glyph = document.createElement('span');
        glyph.style.transform = 'rotate(' + arrow.heading + 'deg)';
        const icon = L.divIcon({
          className: 'direction-arrow',
          html: glyph,
          iconSize: [19, 19],
        });
        L.marker(arrow.coordinate, { icon, interactive: false, keyboard: false }).addTo(markers);
      }
      const loop = L.latLng(data.start).distanceTo(L.latLng(data.finish)) < 100;
      if (loop) addEndpoint(data.start, 'Start / Ziel', 'S/Z', data.lengthKm);
      else {
        addEndpoint(data.start, 'Start', 'S', '0');
        addEndpoint(data.finish, 'Ziel', 'Z', data.lengthKm);
      }
      if (routeId !== data.id) {
        routeId = data.id;
        fit();
      }
    };
    window.addEventListener('message', (event) => {
      if (event.source !== parent) return;
      if (event.data?.type === 'routecast-map') window.drawRoute(event.data.payload);
      if (event.data?.type === 'routecast-viewport') {
        const next = event.data.viewport;
        if (viewport && ['top', 'right', 'bottom', 'controlsTop'].every((side) => viewport[side] === next[side])) return;
        viewport = next;
        const root = document.documentElement.style;
        root.setProperty('--routecast-controls-top', viewport.controlsTop + 'px');
        root.setProperty('--routecast-status-top', viewport.top + 'px');
        root.setProperty('--routecast-status-right', viewport.right + 'px');
        map.scrollWheelZoom.enable();
        fit();
      }
    });
  </script>
</body>
</html>`;
