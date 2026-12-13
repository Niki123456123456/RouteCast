import leaflet from '../data/leaflet.generated.json';
import { windDisplay } from '../analysis';
import type { Ride } from '../analysis';
import type { Direction, Route } from '../routes';
import { timeLabel } from '../schedule';

const numberLabel = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const compass = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];

export const attributionLinks = [
  'https://openfreemap.org/', 'https://openmaptiles.org/', 'https://www.openstreetmap.org/copyright',
];

export function mapPayload(route: Route, direction: Direction, ride: Ride | null) {
  return {
    id: route.id,
    direction,
    points: route[direction].map((sample, index) => {
      const result = ride?.samples[index];
      const weather = result?.weather;
      return {
        lines: sample.lines,
        coordinate: sample.coordinate,
        distance: numberLabel.format(sample.at / 1000),
        color: result ? windDisplay[result.kind].color : '#59747b',
        wet: Boolean(weather?.precipitationRate),
        rain: weather ? `${numberLabel.format(weather.rainRate)} mm/h` : null,
        precipitation: weather ? `${numberLabel.format(weather.precipitationRate)} mm/h` : null,
        wind: weather ? `${compass[Math.round(weather.from / 45) % 8]} (${Math.round(weather.from) % 360}°), ${numberLabel.format(weather.speed)} km/h` : null,
        category: result ? windDisplay[result.kind].label : null,
        arrival: result ? timeLabel(result.arrival) : null,
      };
    }),
  };
}

export type MapPayload = ReturnType<typeof mapPayload>;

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
    .leaflet-popup-content { line-height: 1.65; min-width: 154px; }
    .leaflet-popup-content strong { font-size: 15px; }
    .endpoint { background: #173b3b; color: white; border: 2px solid white; box-sizing: border-box;
      display: grid; place-items: center; border-radius: 50%; font-weight: 750; box-shadow: 0 1px 5px #0005; }
    .leaflet-bar a { color: #163632; }
    .fit { position: absolute; top: 83px; left: 10px; height: 32px; width: 32px; z-index: 500;
      border: 2px solid #0003; background: white; border-radius: 4px; cursor: pointer; font-size: 17px; color: #163632; }
    .map-status { position: absolute; top: 10px; right: 10px; z-index: 500; background: #fffe;
      border-radius: 5px; padding: 5px 8px; color: #315451; font: 12px system-ui, sans-serif; pointer-events: none; }
  </style>
</head>
<body>
  <div id="map" aria-label="Interaktive Streckenkarte"></div>
  <div id="map-status" class="map-status" role="status">Grundkarte lädt …</div>
  <button class="fit" id="fit" type="button" aria-label="Ganze Route anzeigen" title="Ganze Route anzeigen">⌖</button>
  <script>${leaflet.js}</script>
  <script>
    const map = L.map('map', { scrollWheelZoom: false, zoomControl: false, maxZoom: 19 });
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
    const fit = () => {
      if (geometry.getLayers().length) map.fitBounds(geometry.getBounds(), { padding: [32, 30], maxZoom: 15 });
    };
    document.getElementById('fit').addEventListener('click', fit);

    function addPopup(marker, title, point, endpoint) {
      const content = document.createElement('div');
      const heading = document.createElement('strong');
      heading.textContent = title;
      content.append(heading);
      const lines = [];
      if (endpoint) lines.push('Kilometer ' + point.distance);
      if (point.arrival) lines.push('Ankunft ' + point.arrival + ' Uhr');
      if (point.wind) lines.push('Wind aus ' + point.wind, point.category);
      if (point.rain) lines.push('Regen: ' + point.rain, 'Niederschlag: ' + point.precipitation);
      if (!point.arrival) lines.push('Wetterdaten fehlen');
      for (const line of lines) {
        const row = document.createElement('div');
        row.textContent = line;
        content.append(row);
      }
      marker.bindPopup(content);
    }

    window.drawRoute = function (data) {
      geometry.clearLayers();
      markers.clearLayers();
      for (const point of data.points) {
        L.polyline(point.lines, { color: '#ffffff', weight: 10, opacity: 0.87, interactive: false }).addTo(geometry);
      }
      for (const point of data.points) {
        if (point.wet) L.polyline(point.lines, { color: '#236fa5', weight: 9, opacity: 0.72, interactive: false }).addTo(geometry);
        L.polyline(point.lines, { color: point.color, weight: 5, opacity: 0.95, interactive: false }).addTo(geometry);
      }
      const first = data.points[0];
      const last = data.points[data.points.length - 1];
      const loop = L.latLng(first.coordinate).distanceTo(L.latLng(last.coordinate)) < 100;
      data.points.forEach((point, index) => {
        if (index === 0 || index === data.points.length - 1) {
          if (index !== 0 && loop) return;
          const label = index === 0 ? (loop ? 'Start / Ziel' : 'Start') : 'Ziel';
          const marker = L.marker(point.coordinate, {
            title: label, alt: label,
            icon: L.divIcon({ className: 'endpoint', html: index === 0 ? 'S' : 'Z', iconSize: [25, 25] }),
          }).addTo(markers);
          addPopup(marker, label, point, true);
          return;
        }
        const label = 'Kilometer ' + point.distance;
        const icon = L.divIcon({
          className: 'weather-marker',
          html: '<span style="display:block;width:11px;height:11px;border:2px solid white;box-sizing:border-box;border-radius:50%;box-shadow:0 1px 3px #0006;background:' + point.color + '"></span>',
          iconSize: [11, 11],
        });
        const marker = L.marker(point.coordinate, { title: label, alt: label, icon }).addTo(markers);
        addPopup(marker, label, point, false);
      });
      if (routeId !== data.id) {
        routeId = data.id;
        fit();
      }
    };
    window.addEventListener('message', (event) => {
      if (event.source === parent && event.data?.type === 'routecast-map') window.drawRoute(event.data.payload);
    });
  </script>
</body>
</html>`;
