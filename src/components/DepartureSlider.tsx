import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import TimeRange from './TimeRange';
import { lastDepartureMinute, timeForMinute } from '../schedule';
import { colors, s } from '../styles';

export type DepartureSuggestion = {
  minute: number;
  label: string;
};

export default function DepartureSlider({ value, onChange, suggestion, weekendHint }: {
  value: number;
  onChange: (value: number) => void;
  suggestion?: DepartureSuggestion;
  weekendHint?: string;
}) {
  const active = timeForMinute(value);
  const suggested = suggestion && timeForMinute(suggestion.minute);

  return (
    <View style={s.grow}>
      <View style={styles.row}>
        <Text style={styles.label}>Abfahrt</Text>
        <Text style={styles.time}>{active} Uhr</Text>
      </View>
      <View>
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
        <Text style={styles.tick}>23:30</Text>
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

const markerColor = '#a36519';
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  label: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  time: { color: colors.ink, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  tick: { color: colors.muted, fontSize: 11, lineHeight: 16, fontVariant: ['tabular-nums'] },
  markerTrack: { position: 'absolute', top: 21, height: 11, left: Platform.OS === 'ios' ? 14 : 8, right: Platform.OS === 'ios' ? 14 : 8 },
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
