import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import TimeRange from './TimeRange';
import { departureStep, lastDepartureMinute, minutesPerDay, rideWindow, timeForMinute } from '../schedule';
import { colors, s } from '../styles';

export type DepartureSuggestion = {
  minute: number;
  label: string;
};

const chartHeight = 38;
const rideColor = '#b9363e';
const rainColor = '#236fa5';
const markerColor = '#a36519';
const thumbInset = Platform.OS === 'ios' ? 14 : 8;
const numberLabel = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

function PrecipitationTimeline({ precipitation, day, value, rideMinutes, routeName }: {
  precipitation: (number | null)[] | null;
  day: string;
  value: number;
  rideMinutes: number;
  routeName: string;
}) {
  const rates = precipitation?.filter((rate): rate is number => rate !== null) ?? [];
  const peak = Math.max(0, ...rates);
  const scale = Math.max(0.5, Math.ceil(peak * 2) / 2);
  const window = rideWindow(day, value, rideMinutes);
  const hours = Math.floor(rideMinutes / 60);
  const minute = rideMinutes % 60;
  const duration = hours ? `${hours} h ${minute} min` : `${minute} min`;
  const arrival = window ? `bis ${window.arrivalTime}${window.nextDay ? ' (+1 Tag)' : ''}` : '';
  const bars = precipitation?.map((rate, index) => {
    if (!rate) return '';
    const height = rate / scale * (chartHeight - 4);
    const x = index * departureStep + 2;
    return `M${x},${chartHeight}v-${height}h${departureStep - 4}v${height}z`;
  }).join('') ?? '';
  const forecastLabel = rates.length ? `Ø Niederschlag · 0–${numberLabel.format(scale)} mm/h` : 'Keine Niederschlagsdaten';
  return (
    <View accessible accessibilityRole="image"
      accessibilityLabel={`${routeName}. ${rates.length ? `Niederschlag bis ${numberLabel.format(peak)} Millimeter pro Stunde.` : 'Keine Niederschlagsdaten.'}${window ? ` Fahrt ab ${timeForMinute(value)} Uhr, ${duration}, ${arrival}.` : ''}`}
      style={styles.timeline}>
      <View style={styles.timelineLabels}>
        <Text style={styles.tick}>{forecastLabel}</Text>
        {window && <Text style={styles.rideLabel}>Fahrt {duration} · {arrival}</Text>}
      </View>
      <View style={styles.weatherPlot}>
        <Svg width="100%" height={chartHeight} viewBox={`0 0 ${minutesPerDay} ${chartHeight}`} preserveAspectRatio="none">
          {window && (
            <Rect x={value} y={0} width={window.end - value} height={chartHeight} fill={rideColor} fillOpacity={0.19} />
          )}
          {[360, 720, 1080].map((tick) => (
            <Line key={tick} x1={tick} x2={tick} y1={0} y2={chartHeight} stroke={colors.line} strokeWidth={3} />
          ))}
          {bars && <Path d={bars} fill={rainColor} />}
          {window && <Rect x={value} y={0} width={window.end - value} height={3} fill={rideColor} />}
        </Svg>
      </View>
    </View>
  );
}

export default function DepartureSlider({ value, onChange, suggestion, weekendHint, day, routeName, rideMinutes, precipitation }: {
  value: number;
  onChange: (value: number) => void;
  suggestion?: DepartureSuggestion;
  weekendHint?: string;
  day: string;
  routeName: string;
  rideMinutes: number;
  precipitation: (number | null)[] | null;
}) {
  const active = timeForMinute(value);
  const suggested = suggestion && timeForMinute(suggestion.minute);

  return (
    <View style={s.grow}>
      <View style={styles.row}>
        <Text style={styles.label}>Abfahrt</Text>
        <Text style={styles.time}>{active} Uhr</Text>
      </View>
      <PrecipitationTimeline precipitation={precipitation} day={day} value={value}
        rideMinutes={rideMinutes} routeName={routeName} />
      <View style={styles.sliderRange}>
        <TimeRange value={value} onChange={onChange} />
        {suggestion && (
          <View pointerEvents="none" style={styles.markerTrack}>
            <View style={[styles.marker, { left: `${suggestion.minute / lastDepartureMinute * 100}%` }]} />
          </View>
        )}
      </View>
      <View style={styles.row}>
        <Text style={styles.tick}>00:00</Text>
        <Text style={styles.tick}>06:00</Text>
        <Text style={styles.tick}>12:00</Text>
        <Text style={styles.tick}>18:00</Text>
        <Text style={styles.tick}>24:00</Text>
      </View>
      {(suggestion || weekendHint) && (
        <View style={styles.details}>
          {suggestion && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${suggested} Uhr als Abfahrt wählen. ${suggestion.label}`}
              onPress={() => onChange(suggestion.minute)}
              style={styles.suggestion}
            >
              <View style={styles.suggestionDot} />
              <Text style={styles.suggestionText}>{suggestion.label} · {suggested} Uhr</Text>
            </Pressable>
          )}
          {weekendHint && <Text style={s.small}>{weekendHint}</Text>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  label: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  time: { color: colors.ink, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  tick: { color: colors.muted, fontSize: 11, lineHeight: 16, fontVariant: ['tabular-nums'] },
  timeline: { marginTop: 4, gap: 2 },
  timelineLabels: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 6 },
  weatherPlot: { marginHorizontal: thumbInset, borderRadius: 4, backgroundColor: '#f0f5f7', overflow: 'hidden' },
  rideLabel: { color: rideColor, fontSize: 11, lineHeight: 16, fontWeight: '700' },
  sliderRange: { width: `${lastDepartureMinute / minutesPerDay * 100}%` },
  markerTrack: { position: 'absolute', top: 21, height: 11, left: thumbInset, right: thumbInset },
  marker: {
    position: 'absolute', width: 0, height: 0, marginLeft: -5,
    borderLeftWidth: 5, borderRightWidth: 5, borderBottomWidth: 9,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: markerColor,
  },
  details: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 12, marginTop: 6 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 28 },
  suggestionDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: markerColor },
  suggestionText: { color: '#79460e', fontSize: 12, fontWeight: '700' },
});
