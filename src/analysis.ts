import { directions, routeLength, routes } from './routes';
import type { Direction, Route, Sample } from './routes';
import { weatherAt } from './weather';
import type { Forecast, Weather } from './weather';

export const windKinds = ['head', 'side', 'tail', 'calm'] as const;
export type WindKind = typeof windKinds[number];

export const windDisplay = {
  head: { label: 'Gegenwind', color: '#b34f33', background: '#faebe4' },
  side: { label: 'Seitenwind', color: '#8a6218', background: '#fcf1d8' },
  tail: { label: 'Rückenwind', color: '#197549', background: '#e5f5e9' },
  calm: { label: 'Windstill', color: '#50666f', background: '#edf2f2' },
};

type Breakdown = Record<WindKind, { meters: number; strength: number; percent: number }>;
const emptyWind = (): Breakdown => ({
  head: { meters: 0, strength: 0, percent: 0 },
  side: { meters: 0, strength: 0, percent: 0 },
  tail: { meters: 0, strength: 0, percent: 0 },
  calm: { meters: 0, strength: 0, percent: 0 },
});

export type SampleResult = {
  sample: Sample;
  weather: Weather;
  kind: WindKind;
  arrival: number;
};

export type Ride = {
  route: Route;
  direction: Direction;
  start: number;
  wind: Breakdown;
  meanLongitudinal: [number, number];
  rainKm: number;
  wetKm: number;
  rainMm: number;
  score: number;
  samples: SampleResult[];
};

export type RouteResult = {
  route: Route;
  best: Ride | null;
  forward: Ride | null;
  reverse: Ride | null;
};

const sector = Math.SQRT1_2;

export function analyse(route: Route, direction: Direction, start: number, speed: number, forecast: Forecast): Ride | null {
  const wind = emptyWind();
  const length = routeLength(route);
  const samples: SampleResult[] = [];
  const longitudinal: [number, number] = [0, 0];
  const halfDistance: [number, number] = [0, 0];
  let rainMeters = 0;
  let wetMeters = 0;
  let rainMm = 0;
  let precipitationMm = 0;
  let preference = 0;
  let measured = 0;

  for (const sample of route[direction]) {
    const arrival = start + sample.at / 1000 / speed * 3_600_000;
    const weather = weatherAt(forecast, sample.coordinate, arrival);
    if (!weather) return null;
    const localWind = emptyWind();
    for (const [heading, meters, half] of sample.legs) {
      const radians = heading * Math.PI / 180;
      // The forecast vector points towards the source of the wind.
      const along = weather.north * Math.cos(radians) + weather.east * Math.sin(radians);
      const side = Math.abs(weather.east * Math.cos(radians) - weather.north * Math.sin(radians));
      let kind: WindKind = 'side';
      if (weather.speed < 1) kind = 'calm';
      else if (along >= weather.speed * sector) kind = 'head';
      else if (along <= -weather.speed * sector) kind = 'tail';
      const component = kind === 'side' ? side : kind === 'calm' ? weather.speed : Math.abs(along);
      wind[kind].meters += meters;
      wind[kind].strength += meters * component;
      localWind[kind].meters += meters;
      longitudinal[half] += along * meters;
      halfDistance[half] += meters;
      const desired = half === 0 ? along : -along;
      preference += meters * (Math.max(0, desired) + 1.15 * Math.min(0, desired) - 0.1 * side);
      measured += meters;

      const hours = meters / 1000 / speed;
      if (weather.rainRate > 0) rainMeters += meters;
      if (weather.precipitationRate > 0) wetMeters += meters;
      rainMm += hours * weather.rainRate;
      precipitationMm += hours * weather.precipitationRate;
    }
    const kind = weather.speed < 1 ? 'calm'
      : windKinds.reduce((largest, item) => localWind[item].meters > localWind[largest].meters ? item : largest);
    samples.push({ sample, weather, arrival, kind });
  }

  // Largest remainders keep rounded shares at 100%.
  const exact = windKinds.map((kind) => {
    const stat = wind[kind];
    const share = stat.meters * 100 / measured;
    stat.percent = Math.floor(share);
    stat.strength = stat.meters ? stat.strength / stat.meters : 0;
    return { kind, remainder: share - stat.percent };
  }).sort((a, b) => b.remainder - a.remainder);
  const remaining = 100 - windKinds.reduce((sum, kind) => sum + wind[kind].percent, 0);
  exact.slice(0, remaining).forEach(({ kind }) => wind[kind].percent++);

  return {
    route, direction, start, wind, samples, rainMm,
    rainKm: rainMeters / 1000,
    wetKm: wetMeters / 1000,
    meanLongitudinal: [longitudinal[0] / halfDistance[0], longitudinal[1] / halfDistance[1]],
    score: preference / length - 18 * wetMeters / length - 6 * precipitationMm,
  };
}

export function compareRoutes(start: number, speed: number, forecast: Forecast): RouteResult[] {
  return routes.map((route) => {
    const [forward, reverse] = directions.map((direction) => analyse(route, direction, start, speed, forecast));
    const best = forward && reverse ? (forward.score >= reverse.score ? forward : reverse) : forward ?? reverse;
    return { route, best, forward, reverse };
  }).sort((a, b) => (b.best?.score ?? -Infinity) - (a.best?.score ?? -Infinity));
}

export function bestDeparture(times: number[], speed: number, forecast: Forecast, reference: number) {
  return times.flatMap((time) => {
    const ride = compareRoutes(time, speed, forecast)[0]?.best;
    return ride ? [ride] : [];
  }).sort((a, b) => b.score - a.score || Math.abs(a.start - reference) - Math.abs(b.start - reference))[0];
}
