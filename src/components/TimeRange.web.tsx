import { departureStep, lastDepartureMinute, timeForMinute } from '../schedule';
import { colors } from '../styles';
import type { TimeRangeProps } from './TimeRange';

export default function TimeRange({ value, onChange }: TimeRangeProps) {
  return (
    <input
      type="range"
      min={0}
      max={lastDepartureMinute}
      step={departureStep}
      value={value}
      onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      aria-label="Abfahrt"
      aria-valuetext={`${timeForMinute(value)} Uhr`}
      style={{ display: 'block', width: '100%', height: 34, margin: 0, accentColor: colors.green, cursor: 'pointer' }}
    />
  );
}
