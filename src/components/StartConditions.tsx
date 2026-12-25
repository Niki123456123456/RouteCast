import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { Coordinate } from '../routes';
import { settings } from '../schedule';
import { colors, s } from '../styles';
import { loadTemperature } from '../weather';

const clock = new Intl.DateTimeFormat('de-DE', {
  timeZone: settings.timezone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const degrees = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

export default function StartConditions({ coordinate }: { coordinate: Coordinate }) {
  const [now, setNow] = useState(Date.now);
  const [reading, setReading] = useState<{ point: Coordinate; value: number } | null>(null);
  const quarterHour = Math.floor(now / 900_000);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    let active = true;
    loadTemperature(coordinate, controller.signal)
      .then((value) => {
        if (active) setReading({ point: coordinate, value });
      })
      .catch(() => {
        if (active) setReading(null);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [coordinate, quarterHour]);

  const temperature = reading?.point === coordinate ? degrees.format(reading.value) : '–';
  return (
    <Text style={styles.conditions}>
      {clock.format(now)} · <Text style={styles.temperature}>{temperature} °C</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  conditions: {
    ...s.inlineAction, color: colors.ink, fontSize: 14, fontVariant: ['tabular-nums'],
    paddingHorizontal: 5, paddingVertical: 8,
  },
  temperature: { color: colors.green },
});
