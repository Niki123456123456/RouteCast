import { addDays, minimumSpeed, planDays, timestampFor } from './schedule';
import { directions, routeLength, routes, weatherKey } from './routes';
import type { Coordinate } from './routes';

const quarter = 900;
const expiry = 20 * 60_000;
const maxBatch = 24;
const endpoint = 'https://api.open-meteo.com/v1/forecast';

type Series = {
  time: number[];
  wind_speed_10m: (number | null)[];
  wind_direction_10m: (number | null)[];
  precipitation: (number | null)[];
  rain: (number | null)[];
  snowfall: (number | null)[];
};

export type Forecast = Map<string, Series>;
type Entry = { date: number; forecast: Forecast };
const cache = new Map<string, Entry>();
const coordinates = Array.from(new Map(routes.flatMap((route) => directions.flatMap(
  (direction) => route[direction].map((sample) => [weatherKey(sample.coordinate), sample.coordinate] as const),
))).values());

async function fetchBatch(points: Coordinate[], start: string, end: string, signal: AbortSignal) {
  const params = new URLSearchParams({
    latitude: points.map((point) => point[0]).join(','),
    longitude: points.map((point) => point[1]).join(','),
    minutely_15: 'wind_speed_10m,wind_direction_10m,precipitation,rain,snowfall',
    start_minutely_15: start,
    end_minutely_15: end,
    timezone: 'GMT',
    timeformat: 'unixtime',
    wind_speed_unit: 'kmh',
  });
  const result = await fetch(`${endpoint}?${params}`, { signal });
  if (!result.ok) throw new Error(`Open-Meteo antwortet mit HTTP ${result.status}.`);
  const body: { minutely_15?: Series }[] | { minutely_15?: Series } = await result.json();
  const rows = Array.isArray(body) ? body : [body];
  if (rows.length !== points.length) throw new Error('Unvollständige Wettervorhersage.');
  return rows.map(({ minutely_15: series }, i) => {
    if (!series || !Array.isArray(series.time) || series.time.length < 2) {
      throw new Error('Open-Meteo liefert keine Wetterdaten für diesen Tag.');
    }
    return [weatherKey(points[i]), series] as const;
  });
}

/** Fetch the planning week once, including time to finish a ride that starts late on the last day. */
export async function loadForecast(day: string, signal: AbortSignal, refresh = false) {
  const maxDuration = Math.max(...routes.map(routeLength)) / 1000 / minimumSpeed * 3600;
  const begin = Math.floor(timestampFor(day, '00:00') / 1000 / quarter) * quarter;
  const finish = Math.ceil((timestampFor(addDays(day, planDays), '00:00') / 1000 + maxDuration) / quarter) * quarter;
  const key = `${begin}-${finish}`;
  const cached = cache.get(key);
  if (!refresh && cached && Date.now() - cached.date < expiry) return cached;
  const iso = (value: number) => new Date(value * 1000).toISOString().slice(0, 16);
  const batches = [];
  for (let i = 0; i < coordinates.length; i += maxBatch) {
    batches.push(coordinates.slice(i, i + maxBatch));
  }
  const settled = await Promise.allSettled(batches.map((points) => fetchBatch(points, iso(begin), iso(finish), signal)));
  const entries = settled.flatMap((item) => item.status === 'fulfilled' ? item.value : []);
  if (!entries.length) {
    const failure = settled.find((item) => item.status === 'rejected');
    throw failure?.reason ?? new Error('Wetterdaten fehlen.');
  }
  const entry = { date: Date.now(), forecast: new Map(entries) };
  if (!signal.aborted && entry.forecast.size === coordinates.length) {
    cache.set(key, entry);
    if (cache.size > 10) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
  }
  return entry;
}

export type Weather = { north: number; east: number; speed: number; from: number; rainRate: number; precipitationRate: number };

export function weatherAt(forecast: Forecast, coordinate: Coordinate, milliseconds: number): Weather | null {
  const series = forecast.get(weatherKey(coordinate));
  if (!series) return null;
  const time = milliseconds / 1000;
  const position = (time - series.time[0]) / quarter;
  const lower = Math.floor(position);
  const upper = lower + 1;
  const fraction = position - lower;
  const firstSpeed = series.wind_speed_10m[lower];
  const lastSpeed = series.wind_speed_10m[upper];
  const firstDirection = series.wind_direction_10m[lower];
  const lastDirection = series.wind_direction_10m[upper];
  // Wind is instantaneous. Precipitation is accumulated over the preceding quarter hour.
  const precipitation = series.precipitation[upper];
  const rain = series.rain[upper];
  const snowfall = series.snowfall[upper];
  if (firstSpeed == null || lastSpeed == null || firstDirection == null || lastDirection == null
    || precipitation == null || rain == null || snowfall == null) return null;
  const a = firstDirection * Math.PI / 180;
  const b = lastDirection * Math.PI / 180;
  const north = firstSpeed * Math.cos(a) * (1 - fraction) + lastSpeed * Math.cos(b) * fraction;
  const east = firstSpeed * Math.sin(a) * (1 - fraction) + lastSpeed * Math.sin(b) * fraction;
  // Total precipitation also includes showers and the water equivalent of snow (7 cm ≈ 10 mm).
  const liquid = Math.min(precipitation, Math.max(rain, precipitation - snowfall / 0.7));
  return {
    north, east, from: (Math.atan2(east, north) * 180 / Math.PI + 360) % 360,
    speed: Math.hypot(north, east),
    rainRate: liquid * 4,
    precipitationRate: precipitation * 4,
  };
}
