import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  Linking, Platform, Pressable, ScrollView, StatusBar,
  Text, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import DepartureSlider from './components/DepartureSlider';
import RouteMap from './components/RouteMap';
import WebMapLayout from './components/WebMapLayout';
import WindChart from './components/WindChart';
import { mapPayload } from './components/mapDocument';
import { compareRoutes, departureAdvice, windDisplay, windKinds } from './analysis';
import type { RouteResult } from './analysis';
import { directionLabels, routeLength, routes } from './routes';
import {
  addDays, dayLabel, defaultTime, departureMinute, localDay, minuteForTime, planDays,
  settings, timeForMinute, timeLabel, timestampFor,
} from './schedule';
import { loadForecast, routePrecipitation } from './weather';
import type { Forecast } from './weather';
import { s } from './styles';

const numberLabel = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const fmt = (value: number) => numberLabel.format(value);
const speed = settings.averageSpeedKmh;
const web = Platform.OS === 'web';
const travelMinutes = (km: number) => Math.round(km / speed * 60);
const durationLabel = (km: number) => {
  const minutes = travelMinutes(km);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${String(minutes % 60).padStart(2, '0')} min` : `${minutes} min`;
};

function planForDay(day: string) {
  return { day, minute: departureMinute(defaultTime(day)) };
}

function RouteCard({ item, selected, winner, loading, compact, windLimit, onSelect }: {
  item: RouteResult;
  selected: boolean;
  winner: boolean;
  loading: boolean;
  compact: boolean;
  windLimit: number;
  onSelect: () => void;
}) {
  const km = routeLength(item.route) / 1000;
  const ride = item.best;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityHint="Zeigt die Route auf der Karte"
      onPress={onSelect}
      style={({ pressed }) => [s.routeCard, selected && s.routeCardSelected, pressed && s.pressed]}
    >
      <View style={s.cardTop}>
        <View style={s.grow}>
          <Text style={s.routeName}>{item.route.name}</Text>
          <Text style={s.small}>{fmt(km)} km · {durationLabel(km)}{ride ? ` · ${directionLabels[ride.direction]}` : ''}</Text>
        </View>
        {winner && <Text style={s.badge}>Empfehlung</Text>}
      </View>
      {!compact && (ride ? (
        <>
          <WindChart profile={ride.windProfile} distance={km} limit={windLimit} />
          <View style={s.rainRow}>
            <Text style={s.rainLabel}>Regen</Text>
            <Text style={s.rainText}>{ride.rainKm > 0
              ? `${fmt(ride.rainKm)} km · ${fmt(100 * ride.rainKm / km)} % · ${fmt(ride.rainMm)} mm`
              : '0 km · 0 % · 0 mm'}</Text>
          </View>
          {ride.wetKm - ride.rainKm > 0.01 && (
            <Text style={s.small}>Niederschlag insgesamt auf {fmt(ride.wetKm)} km</Text>
          )}
        </>
      ) : <Text style={s.unavailable}>{loading ? 'Wetter wird geladen' : 'Für diese Auswahl fehlen Wetterdaten.'}</Text>)}
    </Pressable>
  );
}

function Planner() {
  const { width } = useWindowDimensions();
  const wide = width >= 980;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const mapOffset = useRef(0);
  const [now, setNow] = useState(Date.now);
  const [plan, setPlan] = useState(() => planForDay(localDay(now)));
  const planned = useDeferredValue(plan);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [weather, setWeather] = useState<{ day: string; forecast: Forecast } | null>(null);
  const [failure, setFailure] = useState('');
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const today = localDay(now);
  const days = Array.from({ length: planDays }, (_, index) => addDays(today, index));

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort('timeout'), 15_000);
    let active = true;
    setLoading(true);
    setFailure('');
    loadForecast(today, controller.signal, revision > 0)
      .then((result) => {
        if (active) setWeather({ day: today, forecast: result.forecast });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setFailure(controller.signal.aborted
          ? 'Die Wetterabfrage hat zu lange gedauert.'
          : error instanceof Error ? error.message : 'Die Wetterabfrage ist fehlgeschlagen.');
      })
      .finally(() => {
        clearTimeout(timeout);
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [today, revision]);

  const start = timestampFor(planned.day, timeForMinute(planned.minute));
  const forecast = weather?.day === today ? weather.forecast : null;
  const validStart = Number.isFinite(start);
  const inPast = validStart && start < now;
  const ranked = useMemo(() => forecast && validStart ? compareRoutes(start, speed, forecast) : null, [forecast, start, validStart]);
  const cards = ranked ?? routes.map((route) => ({ route, best: null, forward: null, reverse: null }));
  const maxWind = Math.max(5, ...cards.flatMap((card) => [
    card.forward?.windProfile.peak ?? 0, card.reverse?.windProfile.peak ?? 0,
  ]));
  const windLimit = 5 * Math.ceil(maxWind / 5);
  const winner = ranked?.[0]?.best ?? null;
  const selected = cards.find((card) => card.route.id === selectedRouteId) ?? cards[0];
  const ride = selected.best;
  const direction = ride?.direction ?? 'forward';
  const payload = useMemo(() => mapPayload(selected.route, direction, ride), [selected.route, direction, ride]);
  const precipitation = useMemo(() => forecast ? routePrecipitation(forecast, selected.route, direction, plan.day) : null,
    [forecast, selected.route, direction, plan.day]);
  const rideMinutes = travelMinutes(routeLength(selected.route) / 1000);
  const timing = useMemo(() => forecast ? departureAdvice(plan.day, now, speed, forecast) : null,
    [forecast, plan.day, now]);
  const suggestion = timing?.suggestion && {
    minute: minuteForTime(timeLabel(timing.suggestion.start)),
    label: timing.standardAvailable ? 'Günstiger als Standard' : 'Empfohlene Abfahrt',
  };

  const changeDay = (day: string) => {
    setPlan(planForDay(day));
    setSelectedRouteId(null);
  };

  const changeDeparture = (minute: number) => {
    setPlan((current) => current.minute === minute ? current : { ...current, minute });
  };

  const showMap = (routeId: string) => {
    setSelectedRouteId(routeId);
    scroll.current?.scrollTo({ y: mapOffset.current, animated: true });
  };

  const morning = timing?.morning;
  const midday = timing?.midday;
  const weekendHint = morning && midday
    ? Math.abs(morning.score - midday.score) < 0.8 ? 'Vormittag und Mittag ähnlich' : morning.score > midday.score ? 'Vormittags günstiger' : 'Mittags günstiger'
    : morning ? 'Vormittags fahren' : midday ? 'Mittags fahren' : undefined;

  const renderPlanner = (wide: boolean, compact = false) => (
    <View style={[s.planner, wide && s.plannerWide]}>
      <View style={s.grow}>
        <Text style={s.fieldLabel}>Fahrtag</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={[s.dayRow, compact && s.dayRowCompact]}>
          {days.map((day) => {
            const active = day === plan.day;
            return (
              <Pressable key={day} accessibilityRole="button" accessibilityState={{ selected: active }}
                onPress={() => changeDay(day)} style={({ pressed }) => [
                  s.day, compact && s.dayCompact, active && s.dayActive, pressed && s.pressed,
                ]}>
                <Text style={[s.dayName, active && s.dayTextActive]}>{day === today ? 'Heute' : dayLabel(day)}</Text>
                <Text style={[s.dayDate, active && s.dayTextActive]}>{day.slice(8)}.{day.slice(5, 7)}.</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <DepartureSlider key={plan.day} value={plan.minute} onChange={changeDeparture}
        suggestion={suggestion} weekendHint={weekendHint} day={plan.day}
        routeName={selected.route.name} rideMinutes={rideMinutes} precipitation={precipitation} />
    </View>
  );

  const notices = (
    <>
      {!validStart && <Text style={[s.notice, web && s.overlayNotice]}>Diese Uhrzeit entfällt wegen der Zeitumstellung.</Text>}
      {inPast && <Text style={[s.notice, web && s.overlayNotice]}>Diese Abfahrt ist bereits vorbei.</Text>}
      {failure && (
        <View style={s.errorBox}>
          <Text style={[s.notice, s.grow]}>{failure}</Text>
          <Pressable accessibilityRole="button" onPress={() => setRevision((value) => value + 1)}>
            <Text style={s.inlineAction}>Erneut versuchen</Text>
          </Pressable>
        </View>
      )}
      {!loading && !failure && ranked?.some((item) => !item.forward || !item.reverse) && (
        <View style={s.errorBox}>
          <Text style={[s.notice, s.grow]}>Wetterdaten fehlen für einzelne Fahrtrichtungen.</Text>
          <Pressable accessibilityRole="button" onPress={() => setRevision((value) => value + 1)}>
            <Text style={s.inlineAction}>Erneut versuchen</Text>
          </Pressable>
        </View>
      )}
    </>
  );

  const legend = (
    <View style={s.legend}>
      {[...windKinds, 'wet' as const].map((kind) => (
        <View key={kind} style={s.legendItem}>
          <View style={[s.legendDot, { backgroundColor: kind === 'wet' ? '#236fa5' : windDisplay[kind].color }]} />
          <Text style={s.legendText}>{kind === 'wet' ? 'Niederschlag' : windDisplay[kind].label}</Text>
        </View>
      ))}
    </View>
  );

  const renderCards = (compact = false) => cards.map((item) => (
    <RouteCard key={item.route.id} item={item} selected={selected.route.id === item.route.id}
      winner={!inPast && winner?.route.id === item.route.id}
      loading={loading} compact={compact} windLimit={windLimit} onSelect={() => showMap(item.route.id)} />
  ));
  const caption = (
    <Text style={s.small}>Wind in 10 m Höhe · Fahrzeiten bei {speed} km/h · {settings.timezone}</Text>
  );
  const credit = (
    <Pressable accessibilityRole="link" accessibilityLabel="Wetterdaten von Open-Meteo"
      onPress={() => void Linking.openURL('https://open-meteo.com/')}>
      <Text style={s.inlineAction}>{web ? 'Open-Meteo ↗' : 'Wetterdaten von Open-Meteo ↗'}</Text>
    </Pressable>
  );

  if (web) {
    return <WebMapLayout payload={payload} renderPlanner={renderPlanner} notices={notices} renderCards={renderCards}
      legend={legend} caption={caption} credit={credit} />;
  }

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="dark-content" />
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
        <View style={s.shell}>
          {renderPlanner(wide)}
          {notices}
          <View style={[s.columns, wide && s.columnsWide]} onLayout={({ nativeEvent }) => {
            mapOffset.current = nativeEvent.layout.y;
          }}>
            <View style={[s.mapPanel, wide && s.mapPanelWide]}>
              <View style={[s.map, wide && s.mapWide]}>
                <RouteMap payload={payload} />
              </View>
              {legend}
            </View>
            <View style={[s.routePanel, wide && s.routePanelWide]}>{renderCards()}</View>
          </View>
          <View style={s.footer}>{caption}{credit}</View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><Planner /></SafeAreaProvider>;
}
