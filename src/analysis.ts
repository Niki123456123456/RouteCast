import { directions, routeLength, routes } from './routes';
import type { Direction, Route, Sample } from './routes';
import { defaultTime, departureMinute, isWeekend, nearbyDepartures, timeForMinute, timestampFor, weekendDepartures } from './schedule';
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

const WIND_BINS = 120;

export type WindBin = {
  mean: number;
  head: number;
  tail: number;
};

export type WindProfile = {
  bins: WindBin[];
  peak: number;
};

type ForecastSample = {
  sample: Sample;
  weather: Weather;
};

export type WindSpan = {
  end: number;
  kind: WindKind;
  wet: boolean;
};

export type Ride = {
  route: Route;
  direction: Direction;
  start: number;
  windProfile: WindProfile;
  windSpans: WindSpan[];
  meanLongitudinal: [number, number];
  rainKm: number;
  wetKm: number;
  rainMm: number;
  score: number;
};

export type RouteResult = {
  route: Route;
  best: Ride | null;
  forward: Ride | null;
  reverse: Ride | null;
};

/** Average projected wind by distance and retain the strongest wind at each end of the range. */
function recordWind(
  bins: WindBin[], width: number, from: number, to: number, fromWind: number, toWind: number,
) {
  const first = Math.floor(from / width);
  const last = Math.min(bins.length - 1, Math.floor(to / width));
  const slope = (toWind - fromWind) / (to - from);
  for (let i = first; i <= last; i++) {
    const start = Math.max(from, i * width);
    const end = Math.min(to, (i + 1) * width);
    if (start >= end) continue;
    const startWind = fromWind + (start - from) * slope;
    const endWind = fromWind + (end - from) * slope;
    const bin = bins[i];
    bin.mean += (startWind + endWind) / 2 * (end - start) / width;
    bin.head = Math.max(bin.head, startWind, endWind);
    bin.tail = Math.min(bin.tail, startWind, endWind);
  }
}

function classifyWind(along: number, side: number): WindKind {
  if (along * along + side * side < 1) return 'calm';
  if (Math.abs(along) < side) return 'side';
  return along >= 0 ? 'head' : 'tail';
}

export function analyse(route: Route, direction: Direction, start: number, speed: number, forecast: Forecast): Ride | null {
  const length = routeLength(route);
  const halfway = length / 2;
  const samples: ForecastSample[] = [];
  const windSpans: WindSpan[] = [];
  const metersPerBin = length / WIND_BINS;
  const bins: WindBin[] = Array.from({ length: WIND_BINS }, () => ({ mean: 0, head: 0, tail: 0 }));
  const metersToHours = 1 / (1000 * speed);
  const longitudinal: [number, number] = [0, 0];
  let rainMeters = 0;
  let wetMeters = 0;
  let rainMm = 0;
  let precipitationMm = 0;
  let preference = 0;
  let sectionStart = 0;

  // Fetch wind only at reference coordinates, at the rider's estimated arrival time.
  for (const sample of route[direction]) {
    const arrival = start + sample.at * metersToHours * 3_600_000;
    const weather = weatherAt(forecast, sample.coordinate, arrival);
    if (!weather) return null;
    const meters = sample.end - sectionStart;
    if (weather.rainRate > 0) rainMeters += meters;
    if (weather.precipitationRate > 0) wetMeters += meters;
    rainMm += meters * metersToHours * weather.rainRate;
    precipitationMm += meters * metersToHours * weather.precipitationRate;
    samples.push({ sample, weather });
    sectionStart = sample.end;
  }

  let from = 0;
  let reference = 0;
  let section = 0;
  const reversed = direction === 'reverse';

  for (let i = 0; i < route.legs.length; i++) {
    const index = reversed ? route.legs.length - 1 - i : i;
    const [legEnd, forwardBearing, reverseBearing] = route.legs[index];
    const end = reversed ? length - (route.legs[index - 1]?.[0] ?? 0) : legEnd;
    const heading = (reversed ? reverseBearing : forwardBearing) * Math.PI / 180;
    const north = Math.cos(heading);
    const east = Math.sin(heading);

    // Every GPX leg keeps its own bearing. Split longer legs at interpolation and scoring boundaries.
    while (from < end) {
      if (from >= samples[reference + 1].sample.at) reference++;
      if (from >= samples[section].sample.end) section++;
      const first = samples[reference];
      const next = samples[reference + 1];
      const half = from < halfway ? 0 : 1;
      const to = Math.min(end, next.sample.at, samples[section].sample.end, half === 0 ? halfway : length);
      const meters = to - from;
      const firstFraction = (from - first.sample.at) / (next.sample.at - first.sample.at);
      const lastFraction = (to - first.sample.at) / (next.sample.at - first.sample.at);

      // Weather vectors point towards the source. Positive longitudinal wind opposes travel.
      const firstAlong = first.weather.north * north + first.weather.east * east;
      const nextAlong = next.weather.north * north + next.weather.east * east;
      const alongDelta = nextAlong - firstAlong;
      const fromWind = firstAlong + alongDelta * firstFraction;
      const toWind = firstAlong + alongDelta * lastFraction;
      const along = (fromWind + toWind) / 2;
      const firstSide = first.weather.east * north - first.weather.north * east;
      const nextSide = next.weather.east * north - next.weather.north * east;
      const side = Math.abs(firstSide + (nextSide - firstSide) * (firstFraction + lastFraction) / 2);
      const kind = classifyWind(along, side);
      const wet = samples[section].weather.precipitationRate > 0;
      const previous = windSpans[windSpans.length - 1];
      if (previous?.kind === kind && previous.wet === wet) previous.end = to;
      else windSpans.push({ end: to, kind, wet });
      longitudinal[half] += along * meters;
      const desired = half === 0 ? along : -along;
      preference += meters * (Math.max(0, desired) + 1.15 * Math.min(0, desired) - 0.1 * side);
      recordWind(bins, metersPerBin, from, to, fromWind, toWind);
      from = to;
    }
  }

  return {
    route, direction, start, rainMm, windSpans,
    windProfile: { bins, peak: Math.max(...bins.map(({ head, tail }) => Math.max(head, -tail))) },
    rainKm: rainMeters / 1000,
    wetKm: wetMeters / 1000,
    meanLongitudinal: [longitudinal[0] / halfway, longitudinal[1] / halfway],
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

export function departureAdvice(day: string, now: number, speed: number, forecast: Forecast) {
  const standardStart = timestampFor(day, timeForMinute(departureMinute(defaultTime(day))));
  const weekend = isWeekend(day) ? weekendDepartures(day, now) : { morning: [], midday: [] };
  const morning = bestDeparture(weekend.morning, speed, forecast, standardStart);
  const midday = bestDeparture(weekend.midday, speed, forecast, standardStart);
  const nearby = bestDeparture(nearbyDepartures(day, standardStart, now), speed, forecast, standardStart);
  const alternative = [nearby, morning, midday].reduce<Ride | undefined>((best, ride) => {
    if (!ride || ride.start === standardStart) return best;
    return !best || ride.score > best.score ? ride : best;
  }, undefined);
  const standard = standardStart >= now ? bestDeparture([standardStart], speed, forecast, standardStart) : undefined;
  const suggestion = alternative && (!standard || alternative.score >= standard.score + 0.8) ? alternative : undefined;
  return { suggestion, standardAvailable: Boolean(standard), morning, midday };
}
