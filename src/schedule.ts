import settings from './data/fahrzeiten.json';

export { settings };
export const planDays = 7;
export const departureStep = 30;
export const minutesPerDay = 24 * 60;
export const lastDepartureMinute = minutesPerDay - departureStep;

export function timeForMinute(value: number) {
  const hour = String(Math.floor(value / 60)).padStart(2, '0');
  const minute = String(value % 60).padStart(2, '0');
  return `${hour}:${minute}`;
}

export function minuteForTime(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

export function departureMinute(time: string) {
  return Math.min(lastDepartureMinute, Math.round(minuteForTime(time) / departureStep) * departureStep);
}

const dateParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: settings.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
});

const clockParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: settings.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export const timeLabel = (timestamp: number) => clockParts.format(timestamp);

export function localDay(timestamp: number) {
  const parts = dateParts.formatToParts(timestamp);
  return ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)?.value).join('-');
}

export function addDays(day: string, count: number) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

function weekday(day: string) {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

export const isWeekend = (day: string) => [0, 6].includes(weekday(day));

export function timestampFor(day: string, time: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  const wallTime = Date.parse(`${day}T${time}:00Z`);
  let estimate = wallTime;
  for (let attempt = 0; attempt < 3; attempt++) {
    const represented = Date.parse(`${localDay(estimate)}T${timeLabel(estimate)}:00Z`);
    if (represented === wallTime) return estimate;
    estimate += wallTime - represented;
  }
  return NaN;
}

export function rideWindow(day: string, minute: number, durationMinutes: number) {
  const start = timestampFor(day, timeForMinute(minute));
  if (!Number.isFinite(start)) return null;
  const arrival = start + durationMinutes * 60_000;
  const arrivalTime = timeLabel(arrival);
  const nextDay = localDay(arrival) !== day;
  return {
    end: nextDay ? minutesPerDay : Math.max(minute, minuteForTime(arrivalTime)),
    arrivalTime,
    nextDay,
  };
}

const earliestTime = (day: string) => isWeekend(day) ? settings.earliest.weekend : settings.earliest.weekday;

export function defaultTime(day: string) {
  const preferred: Record<string, string> = settings.preferred;
  return preferred[weekday(day)] ?? earliestTime(day);
}

export function nearbyDepartures(day: string, start: number, now: number) {
  const earliest = timestampFor(day, earliestTime(day));
  return settings.offsetMinutes.map((offset) => start + offset * 60_000)
    .filter((time) => time >= Math.max(earliest, now) && localDay(time) === day);
}

export function weekendDepartures(day: string, now: number) {
  const available = (times: string[]) => times
    .map((time) => timestampFor(day, timeForMinute(departureMinute(time))))
    .filter((time) => time >= now);
  return { morning: available(settings.weekend.morning), midday: available(settings.weekend.midday) };
}

const dayFormat = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'short' });
export function dayLabel(day: string) {
  return dayFormat.format(new Date(`${day}T12:00:00Z`)).replace('.', '');
}
