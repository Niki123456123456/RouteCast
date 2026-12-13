import { Children, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import RouteMap from './RouteMap';
import type { MapPayload } from './mapDocument';
import { colors, s } from '../styles';

const gutter = 12;
const desktopPlanningLeft = 56;
const railGap = 16;
const attributionSpace = 28;
const mobileAttributionSpace = 40;
const maxPlanningWidth = 910;
type MobilePanel = 'legend' | 'profiles';

export default function WebMapLayout({ payload, renderPlanner, notices, renderCards, legend, caption, credit }: {
  payload: MapPayload;
  renderPlanner: (wide: boolean, compact?: boolean) => ReactNode;
  notices: ReactNode;
  renderCards: (compact?: boolean) => ReactNode[];
  legend: ReactNode;
  caption: ReactNode;
  credit: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const desktop = width >= 980;
  const railWidth = desktop ? (width >= 1280 ? 360 : 320) : 0;
  const sideClearance = railWidth ? railWidth + gutter + railGap : gutter;
  const planningWidth = Math.min(maxPlanningWidth, width - (desktop ? desktopPlanningLeft : gutter) - sideClearance);
  const [plannerHeight, setPlannerHeight] = useState(0);
  const [bottomHeight, setBottomHeight] = useState(0);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel | null>(null);
  const top = plannerHeight + gutter;
  const bottom = bottomHeight + (desktop ? attributionSpace : mobileAttributionSpace);
  const viewport = useMemo(() => ({
    top, bottom, right: desktop ? sideClearance : 0, controlsTop: desktop ? 0 : top,
  }), [desktop, sideClearance, top, bottom]);
  const togglePanel = (panel: MobilePanel) => {
    setMobilePanel((current) => current === panel ? null : panel);
  };

  return (
    <View style={s.screen}>
      <View style={StyleSheet.absoluteFill}>
        <RouteMap payload={payload} viewport={viewport} />
      </View>

      <View
        pointerEvents="box-none"
        onLayout={({ nativeEvent }) => setPlannerHeight(Math.ceil(nativeEvent.layout.height))}
        style={[styles.planning, { left: desktop ? desktopPlanningLeft : gutter, width: planningWidth }]}
      >
        {renderPlanner(planningWidth >= 850, !desktop)}
        {notices}
      </View>

      {desktop ? (
        <>
          <ScrollView
            style={[styles.rail, { width: railWidth }]}
            contentContainerStyle={styles.railContent}
            accessibilityLabel="Routenkacheln"
          >
            {renderCards()}
          </ScrollView>
          <View
            style={[styles.legendBox, styles.desktopLegend]}
            onLayout={({ nativeEvent }) => setBottomHeight(Math.ceil(nativeEvent.layout.height))}
          >
            {legend}
            <View style={styles.credit}>{caption}{credit}</View>
          </View>
        </>
      ) : (
        <View
          pointerEvents="box-none"
          style={styles.mobileDock}
          onLayout={({ nativeEvent }) => setBottomHeight(Math.ceil(nativeEvent.layout.height))}
        >
          {mobilePanel === 'legend' && <View style={[styles.legendBox, styles.mobileLegend]}>{legend}</View>}
          <View style={[styles.legendBox, styles.mobileTools]}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: mobilePanel === 'legend' }}
              style={styles.mobileAction} onPress={() => togglePanel('legend')}>
              <Text style={s.inlineAction}>Legende {mobilePanel === 'legend' ? '▾' : '▴'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: mobilePanel === 'profiles' }}
              style={styles.mobileAction} onPress={() => togglePanel('profiles')}>
              <Text style={s.inlineAction}>Windprofile {mobilePanel === 'profiles' ? '▾' : '▴'}</Text>
            </Pressable>
            <View style={styles.mobileAction}>{credit}</View>
          </View>
          <ScrollView
            horizontal
            contentContainerStyle={styles.carousel}
            accessibilityLabel="Routenkacheln"
          >
            {Children.map(renderCards(mobilePanel !== 'profiles'), (card) => (
              <View style={{ width: Math.min(360, width - 48) }}>{card}</View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  planning: { position: 'absolute', top: gutter, gap: 7 },
  rail: { position: 'absolute', right: gutter, top: gutter, bottom: attributionSpace, flexGrow: 0 },
  railContent: { gap: 9, paddingBottom: 8 },
  legendBox: {
    backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 12,
  },
  desktopLegend: { position: 'absolute', left: gutter, bottom: attributionSpace },
  mobileDock: { position: 'absolute', left: 0, right: 0, bottom: mobileAttributionSpace, gap: 7 },
  mobileLegend: { alignSelf: 'flex-start', marginHorizontal: gutter },
  mobileTools: {
    alignSelf: 'flex-start', flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: gutter, paddingHorizontal: 6,
  },
  mobileAction: { paddingHorizontal: 5, justifyContent: 'center', minHeight: 36 },
  carousel: { gap: 9, paddingHorizontal: gutter, alignItems: 'flex-start' },
  credit: { paddingHorizontal: 10, paddingBottom: 5, gap: 2 },
});
