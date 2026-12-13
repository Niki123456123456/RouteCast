import { useEffect, useRef, useState } from 'react';
import Slider from '@react-native-community/slider';
import { departureStep, lastDepartureMinute, timeForMinute } from '../schedule';
import { colors } from '../styles';

export type TimeRangeProps = { value: number; onChange: (value: number) => void };

export default function TimeRange({ value, onChange }: TimeRangeProps) {
  const [thumbValue, setThumbValue] = useState(value);
  const dragging = useRef(false);

  useEffect(() => {
    if (!dragging.current) setThumbValue(value);
  }, [value]);

  return (
    <Slider
      style={{ width: '100%', height: 34 }}
      minimumValue={0}
      maximumValue={lastDepartureMinute}
      step={departureStep}
      minimumTrackTintColor={colors.green}
      maximumTrackTintColor={colors.line}
      thumbTintColor={colors.green}
      accessibilityLabel="Abfahrt"
      accessibilityValue={{ text: `${timeForMinute(value)} Uhr` }}
      tapToSeek
      value={thumbValue}
      onSlidingStart={() => { dragging.current = true; }}
      onValueChange={onChange}
      onSlidingComplete={(minute) => {
        dragging.current = false;
        setThumbValue(minute);
        onChange(minute);
      }}
    />
  );
}
