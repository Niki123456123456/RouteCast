import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { windDisplay } from '../analysis';
import type { WindBin, WindProfile } from '../analysis';

const numberLabel = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const plotHeight = 90;
const axisWidth = 28;
const baseline = 50;

function bars(bins: WindBin[], value: (bin: WindBin) => number, limit: number) {
  return bins.map((bin, i) => {
    const height = -value(bin) / limit * baseline;
    return height === 0 ? '' : `M${i},${baseline}v${height.toFixed(2)}h1v${(-height).toFixed(2)}z`;
  }).join('');
}

export default function WindChart({ profile, distance, limit }: {
  profile: WindProfile;
  distance: number;
  limit: number;
}) {
  const { bins } = profile;
  const head = Math.max(...bins.map((bin) => bin.head));
  const tail = -Math.min(...bins.map((bin) => bin.tail));
  const headColor = windDisplay.head.color;
  const tailColor = windDisplay.tail.color;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Windprofil über ${numberLabel.format(distance)} km. Stärkster Gegenwind ${numberLabel.format(head)} km/h, stärkster Rückenwind ${numberLabel.format(tail)} km/h. Positive Werte stehen für Gegenwind, negative für Rückenwind.`}
      style={styles.chart}
    >
      <Text style={styles.title}>Wind in Fahrtrichtung (km/h)</Text>
      <View style={styles.plotRow}>
        <View style={styles.yAxis}>
          <Text style={styles.tick}>+{limit}</Text>
          <Text style={styles.tick}>0</Text>
          <Text style={styles.tick}>−{limit}</Text>
        </View>
        <View style={styles.plot}>
          <Svg width="100%" height={plotHeight} viewBox={`0 0 ${bins.length} 100`} preserveAspectRatio="none">
            <Path d={bars(bins, (bin) => bin.head, limit)} fill={headColor} fillOpacity={0.24} />
            <Path d={bars(bins, (bin) => bin.tail, limit)} fill={tailColor} fillOpacity={0.24} />
            <Path d={bars(bins, (bin) => Math.max(0, bin.mean), limit)} fill={headColor} />
            <Path d={bars(bins, (bin) => Math.min(0, bin.mean), limit)} fill={tailColor} />
            <Line x1={0} x2={bins.length} y1={1} y2={1} stroke="#d9e5e0" strokeWidth={0.8} />
            <Line x1={0} x2={bins.length} y1={baseline} y2={baseline} stroke="#607977" strokeWidth={1} />
            <Line x1={0} x2={bins.length} y1={99} y2={99} stroke="#d9e5e0" strokeWidth={0.8} />
          </Svg>
        </View>
      </View>
      <View style={styles.xAxis}>
        <Text style={styles.tick}>0</Text>
        <Text style={[styles.tick, styles.middleTick]}>{numberLabel.format(distance / 2)}</Text>
        <Text style={styles.tick}>{numberLabel.format(distance)} km</Text>
      </View>
      <View style={styles.legend}>
        <Text style={[styles.key, { color: headColor }]}>+ Gegenwind</Text>
        <Text style={[styles.key, { color: tailColor }]}>− Rückenwind</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: 4 },
  title: { color: '#304946', fontSize: 11, fontWeight: '700' },
  plotRow: { flexDirection: 'row', alignItems: 'center' },
  yAxis: { width: axisWidth, height: plotHeight + 10, paddingRight: 4, alignItems: 'flex-end', justifyContent: 'space-between' },
  plot: { flex: 1, height: plotHeight, minWidth: 0, backgroundColor: '#f5f8f6', borderLeftWidth: 1, borderLeftColor: '#d9e5e0' },
  xAxis: { position: 'relative', paddingLeft: axisWidth, flexDirection: 'row', justifyContent: 'space-between' },
  middleTick: { position: 'absolute', left: axisWidth, right: 0, textAlign: 'center' },
  tick: { color: '#4d6562', fontSize: 10, lineHeight: 12, fontVariant: ['tabular-nums'] },
  legend: { flexDirection: 'row', justifyContent: 'space-between', paddingLeft: axisWidth, paddingBottom: 2 },
  key: { fontSize: 11, fontWeight: '700' },
});
