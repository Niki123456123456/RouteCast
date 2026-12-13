const fs = require('node:fs');
const path = require('node:path');
const { XMLParser, XMLValidator } = require('fast-xml-parser');

const root = path.join(__dirname, '..');
const source = path.join(root, 'routes');
const output = path.join(root, 'src', 'data');
const parser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
  processEntities: false,
  isArray: (name) => ['trk', 'trkseg', 'trkpt', 'rte', 'rtept'].includes(name),
});
const radians = Math.PI / 180;
const interval = 5000;
const simplifyTolerance = 7;

function distance(a, b) {
  const dLat = (b[0] - a[0]) * radians;
  const dLon = (b[1] - a[1]) * radians;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(a[0] * radians) * Math.cos(b[0] * radians) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}

function bearing(a, b) {
  const firstLat = a[0] * radians;
  const secondLat = b[0] * radians;
  const longitude = (b[1] - a[1]) * radians;
  const y = Math.sin(longitude) * Math.cos(secondLat);
  const x = Math.cos(firstLat) * Math.sin(secondLat)
    - Math.sin(firstLat) * Math.cos(secondLat) * Math.cos(longitude);
  return Math.round((Math.atan2(y, x) / radians + 360) % 360) % 360;
}

function indexedPaths(paths) {
  let total = 0;
  return paths.map((line) => {
    const points = [{ coordinate: line[0], at: total }];
    for (let i = 1; i < line.length; i++) {
      const meters = distance(line[i - 1], line[i]);
      if (meters > 0) {
        total += meters;
        points.push({ coordinate: line[i], at: total });
      }
    }
    return points;
  }).filter((line) => line.length > 1);
}

function atDistance(line, meters) {
  let low = 0;
  let high = line.length - 1;
  while (low + 1 < high) {
    const mid = Math.floor((low + high) / 2);
    if (line[mid].at <= meters) low = mid;
    else high = mid;
  }
  const a = line[low];
  const b = line[high];
  const ratio = (meters - a.at) / (b.at - a.at);
  return {
    at: meters,
    coordinate: a.coordinate.map((value, i) => value + ratio * (b.coordinate[i] - value)),
  };
}

function simplify(line) {
  if (line.length <= 2) return line;
  const pending = [[0, line.length - 1]];
  const keep = new Set([0, line.length - 1]);
  const longitudeScale = 111195 * Math.cos(line[0].coordinate[0] * radians);
  while (pending.length) {
    const [first, last] = pending.pop();
    const [aLat, aLon] = line[first].coordinate;
    const dx = (line[last].coordinate[1] - aLon) * longitudeScale;
    const dy = (line[last].coordinate[0] - aLat) * 111195;
    const lengthSq = dx * dx + dy * dy;
    let max = simplifyTolerance ** 2;
    let split = first;
    for (let i = first + 1; i < last; i++) {
      const [lat, lon] = line[i].coordinate;
      const x = (lon - aLon) * longitudeScale;
      const y = (lat - aLat) * 111195;
      const ratio = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, (x * dx + y * dy) / lengthSq));
      const deviation = (x - dx * ratio) ** 2 + (y - dy * ratio) ** 2;
      if (deviation > max) {
        max = deviation;
        split = i;
      }
    }
    if (split !== first) {
      keep.add(split);
      pending.push([first, split], [split, last]);
    }
  }
  return line.filter((_, i) => keep.has(i));
}

const rounded = (coordinate) => coordinate.map((value) => Number(value.toFixed(5)));

function prepareDirection(paths) {
  const indexed = indexedPaths(paths);
  const total = indexed.at(-1)?.at(-1).at;
  if (!total) throw new Error('GPX enthält keine befahrbare Strecke.');
  const sampleDistances = [];
  for (let at = 0; at < total; at += interval) sampleDistances.push(at);
  if (total - sampleDistances.at(-1) < 1 && sampleDistances.length > 1) sampleDistances.pop();
  sampleDistances.push(total);

  return sampleDistances.map((at, i) => {
    const from = i === 0 ? 0 : (sampleDistances[i - 1] + at) / 2;
    const to = i === sampleDistances.length - 1 ? total : (at + sampleDistances[i + 1]) / 2;
    const samplePath = indexed.find((line) => line.at(-1).at >= at);
    const lines = [];
    const legs = [];

    for (const line of indexed) {
      // Preserve exact distance totals and split at the halfway point for scoring.
      for (const [regionStart, regionEnd] of [[0, total / 2], [total / 2, total]]) {
        const start = Math.max(from, line[0].at, regionStart);
        const end = Math.min(to, line.at(-1).at, regionEnd);
        if (start >= end) continue;
        const clipped = simplify([
          atDistance(line, start),
          ...line.filter((point) => point.at > start && point.at < end),
          atDistance(line, end),
        ]);
        lines.push(clipped.map((point) => rounded(point.coordinate)));
        for (let part = 1; part < clipped.length; part++) {
          const a = clipped[part - 1];
          const b = clipped[part];
          legs.push([bearing(a.coordinate, b.coordinate), Number((b.at - a.at).toFixed(3)), regionStart === 0 ? 0 : 1]);
        }
      }
    }
    return { at, coordinate: rounded(atDistance(samplePath, at).coordinate), lines, legs };
  });
}

function readRoute(file) {
  const xml = fs.readFileSync(path.join(source, file), 'utf8');
  if (XMLValidator.validate(xml) !== true) throw new Error(`Ungültiges GPX: ${file}`);
  const { gpx } = parser.parse(xml);
  const tracks = gpx?.trk ?? [];
  const routes = gpx?.rte ?? [];
  const parts = [
    ...tracks.flatMap((track) => (track.trkseg ?? []).map((segment) => segment.trkpt ?? [])),
    ...routes.map((route) => route.rtept ?? []),
  ];
  const paths = parts.map((points) => points.map((point) => {
    const lat = Number(point['@_lat']);
    const lon = Number(point['@_lon']);
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
      throw new Error(`Ungültige GPS-Koordinaten in ${file}`);
    }
    return [lat, lon];
  })).filter((line) => line.length > 1);
  const title = tracks[0]?.name ?? routes[0]?.name;
  return {
    id: path.basename(file, path.extname(file)).normalize('NFC'),
    name: typeof title === 'string' && title.trim() ? title : path.basename(file, path.extname(file)),
    forward: prepareDirection(paths),
    reverse: prepareDirection(paths.slice().reverse().map((line) => line.slice().reverse())),
  };
}

function writeJson(file, data) {
  const destination = path.join(output, file);
  const temporary = `${destination}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(data));
  fs.renameSync(temporary, destination);
}

fs.mkdirSync(output, { recursive: true });
const gpxFiles = fs.readdirSync(source).filter((file) => /\.gpx$/i.test(file)).sort();
if (!gpxFiles.length) throw new Error('Keine GPX-Dateien im Ordner routes vorhanden.');
writeJson('routes.generated.json', gpxFiles.map(readRoute));
writeJson('leaflet.generated.json', {
  js: fs.readFileSync(require.resolve('leaflet/dist/leaflet.js'), 'utf8').replace(/\/\/# sourceMappingURL=.*/g, ''),
  css: fs.readFileSync(require.resolve('leaflet/dist/leaflet.css'), 'utf8'),
});
console.log(`${gpxFiles.length} GPX-Routen und Leaflet vorbereitet.`);
