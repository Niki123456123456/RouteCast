import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  ActivityIndicator, Linking, Pressable, ScrollView, StatusBar,
  Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import RouteMap from './components/RouteMap';
import { mapPayload } from './components/mapDocument';
import { bestDeparture, compareRoutes, windDisplay, windKinds } from './analysis';
import type { Ride, RouteResult } from './analysis';
import { directionLabels, directions, routeLength, routes } from './routes';
import type { Direction } from './routes';
import {
  addDays, dayLabel, defaultTime, isWeekend, localDay, minimumSpeed, nearbyDepartures, planDays,
  settings, timeLabel, timestampFor, weekendDepartures,
} from './schedule';
import { loadForecast } from './weather';
import type { Forecast } from './weather';
import { colors, s } from './styles';

const numberLabel = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
const fmt = (value: number) => numberLabel.format(value);
const durationLabel = (km: number, speed: number) => {
  const minutes = Math.round(km / speed * 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${String(minutes % 60).padStart(2, '0')} min` : `${minutes} min`;
};

function initialPlan(now: number) {
  const day = localDay(now);
  const preferred = defaultTime(day);
  if (timestampFor(day, preferred) >= now) return { day, time: preferred };
  const rounded = Math.ceil(now / 1_800_000) * 1_800_000;
  if (localDay(rounded) === day) return { day, time: timeLabel(rounded) };
  const next = addDays(day, 1);
  return { day: next, time: defaultTime(next) };
}

function windHalf(value: number) {
  if (Math.abs(value) < 1) return 'kaum Wind in Fahrtrichtung';
  return `${fmt(Math.abs(value))} km/h ${value > 0 ? 'Gegenwind' : 'Rückenwind'}`;
}

function RouteCard({ item, selected, direction, winner, speed, onSelect }: {
  item: RouteResult;
  selected: boolean;
  direction: Direction;
  winner: boolean;
  speed: number;
  onSelect: () => void;
}) {
  const km = routeLength(item.route) / 1000;
  const ride = selected ? item[direction] : item.best;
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
          <Text style={s.small}>{fmt(km)} km · {durationLabel(km, speed)}{ride ? ` · ${directionLabels[ride.direction]}` : ''}</Text>
        </View>
        {winner && <Text style={s.badge}>Empfehlung</Text>}
      </View>
      {ride ? (
        <>
          <View style={s.windBar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {windKinds.filter((kind) => ride.wind[kind].meters > 0).map((kind) => (
              <View key={kind} style={{ flex: ride.wind[kind].meters, backgroundColor: windDisplay[kind].color }} />
            ))}
          </View>
          <View style={s.windRow}>
            {windKinds.filter((kind) => kind !== 'calm' || ride.wind[kind].meters > 0).map((kind) => {
              const stat = ride.wind[kind];
              return (
                <View style={s.windStat} key={kind}>
                  <Text style={[s.windValue, { color: windDisplay[kind].color }]}>{stat.percent} %</Text>
                  <Text style={s.statLabel}>{windDisplay[kind].label}</Text>
                  <Text style={s.statStrength}>{stat.meters > 0 ? `Ø ${fmt(stat.strength)} km/h` : '—'}</Text>
                </View>
              );
            })}
          </View>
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
      ) : <Text style={s.unavailable}>Für diese Auswahl fehlen Wetterdaten.</Text>}
    </Pressable>
  );
}

function TimeOption({ title, ride, onChoose }: { title: string; ride?: Ride; onChoose: (time: number) => void }) {
  return (
    <View style={s.weekendOption}>
      <Text style={s.statLabel}>{title}</Text>
      {ride ? (
        <Pressable accessibilityRole="button" onPress={() => onChoose(ride.start)} style={({ pressed }) => pressed && s.pressed}>
          <Text style={s.inlineAction}>{timeLabel(ride.start)} Uhr</Text>
          <Text style={s.small}>{ride.route.name} · {fmt(ride.rainKm)} km Regen</Text>
        </Pressable>
      ) : <Text style={s.small}>Keine verfügbare Abfahrt</Text>}
    </View>
  );
}

function Planner() {
  const { width } = useWindowDimensions();
  const wide = width >= 980;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const mapOffset = useRef(0);
  const shellOffset = useRef(0);
  const [now, setNow] = useState(Date.now);
  const [plan, setPlan] = useState(() => initialPlan(now));
  const [speed, setSpeed] = useState(settings.averageSpeedKmh);
  const [speedInput, setSpeedInput] = useState(String(settings.averageSpeedKmh));
  const [selection, setSelection] = useState<{ routeId: string; direction?: Direction } | null>(null);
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

  const start = timestampFor(plan.day, plan.time);
  const forecast = weather?.day === today ? weather.forecast : null;
  const validStart = Number.isFinite(start);
  const inPast = validStart && start < now;
  const ranked = useMemo(() => forecast && validStart ? compareRoutes(start, speed, forecast) : null, [forecast, speed, start, validStart]);
  const cards = ranked ?? routes.map((route) => ({ route, best: null, forward: null, reverse: null }));
  const winner = ranked?.[0]?.best ?? null;
  const selected = cards.find((card) => card.route.id === selection?.routeId) ?? cards[0];
  const direction = selection?.direction ?? selected.best?.direction ?? 'forward';
  const ride = selected[direction];
  const payload = useMemo(() => mapPayload(selected.route, direction, ride), [selected.route, direction, ride]);
  const nearby = useMemo(() => {
    if (!forecast || !winner || inPast) return undefined;
    const candidate = bestDeparture(nearbyDepartures(plan.day, start, now), speed, forecast, start);
    return candidate && candidate.score >= winner.score + 0.8 ? candidate : undefined;
  }, [forecast, winner, inPast, plan.day, start, now, speed]);

  const weekend = useMemo(() => {
    if (!isWeekend(plan.day) || !forecast || !validStart) return null;
    const times = weekendDepartures(plan.day, now);
    return {
      morning: bestDeparture(times.morning, speed, forecast, start),
      midday: bestDeparture(times.midday, speed, forecast, start),
    };
  }, [forecast, plan.day, now, start, speed, validStart]);

  const changeDay = (day: string) => {
    const suggested = initialPlan(now);
    setPlan(suggested.day === day ? suggested : { day, time: defaultTime(day) });
    setSelection(null);
  };

  const showMap = (routeId: string, direction?: Direction) => {
    setSelection({ routeId, direction });
    scroll.current?.scrollTo({ y: shellOffset.current + mapOffset.current, animated: true });
  };

  const chooseTime = (time: number) => {
    setPlan((current) => ({ ...current, time: timeLabel(time) }));
    setSelection(null);
  };

  const saveSpeed = () => {
    const value = Number(speedInput.replace(',', '.'));
    if (Number.isFinite(value) && value >= minimumSpeed && value <= 55) setSpeed(value);
    else setSpeedInput(fmt(speed));
  };

  const status = loading ? 'Wetter wird geladen' : failure ? 'Wetterabruf fehlgeschlagen' : forecast ? 'Vorhersage geladen' : 'Vorhersage';
  const morning = weekend?.morning;
  const midday = weekend?.midday;
  const weekendTitle = morning && midday
    ? Math.abs(morning.score - midday.score) < 0.8 ? 'Vormittag und Mittag ähnlich' : morning.score > midday.score ? 'Vormittags günstiger' : 'Mittags günstiger'
    : morning ? 'Vormittags fahren' : midday ? 'Mittags fahren' : 'Keine verfügbare Abfahrt';

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="dark-content" />
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
        <View style={s.header}>
          <View style={s.shellHeader}>
            <View style={s.brand}>
              <View style={s.brandMark}><Text style={s.brandIcon}>➚</Text></View>
              <Text style={s.brandName}>RouteCast</Text>
            </View>
            <View style={s.status} accessibilityLiveRegion="polite">
              {loading ? <ActivityIndicator size="small" color={colors.green} /> : <View style={[s.statusDot, failure ? s.errorDot : s.liveDot]} />}
              <Text style={s.statusText}>{status}</Text>
            </View>
          </View>
        </View>

        <View style={s.shell} onLayout={({ nativeEvent }) => { shellOffset.current = nativeEvent.layout.y; }}>
          <View style={s.titleRow}>
            <Text accessibilityRole="header" style={[s.title, !wide && s.titleCompact]}>Welche Runde passt?</Text>
            <Text style={s.intro}>Wind und Regen auf deinen Radrouten vergleichen.</Text>
          </View>

          <View style={[s.planner, wide && s.plannerWide]}>
            <View style={s.grow}>
              <Text style={s.fieldLabel}>Fahrtag</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.dayRow}>
                {days.map((day) => {
                  const active = day === plan.day;
                  return (
                    <Pressable key={day} accessibilityRole="button" accessibilityState={{ selected: active }}
                      onPress={() => changeDay(day)} style={({ pressed }) => [s.day, active && s.dayActive, pressed && s.pressed]}>
                      <Text style={[s.dayName, active && s.dayTextActive]}>{day === today ? 'Heute' : dayLabel(day)}</Text>
                      <Text style={[s.dayDate, active && s.dayTextActive]}>{day.slice(8)}.{day.slice(5, 7)}.</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
            <View style={s.inputs}>
              <View style={s.inputGroup}>
                <Text nativeID="departure-label" style={s.fieldLabel}>Abfahrt</Text>
                <View style={s.field}>
                  <TextInput value={plan.time} onChangeText={(time) => setPlan((current) => ({ ...current, time }))}
                    accessibilityLabel="Abfahrt in Stunden und Minuten" accessibilityLabelledBy="departure-label"
                    placeholder="18:00" maxLength={5} selectTextOnFocus style={s.input} />
                  <Text style={s.inputUnit}>Uhr</Text>
                </View>
              </View>
              <View style={s.inputGroup}>
                <Text nativeID="speed-label" style={s.fieldLabel}>Ø Tempo</Text>
                <View style={s.field}>
                  <TextInput value={speedInput} onChangeText={setSpeedInput} onBlur={saveSpeed} onSubmitEditing={saveSpeed}
                    accessibilityLabel="Durchschnittstempo in Kilometern pro Stunde" accessibilityLabelledBy="speed-label"
                    keyboardType="decimal-pad" maxLength={5} selectTextOnFocus style={s.input} />
                  <Text style={s.inputUnit}>km/h</Text>
                </View>
              </View>
            </View>
          </View>

          {!validStart && <Text style={s.notice}>Gib die Abfahrt im Format HH:MM ein.</Text>}
          {inPast && <Text style={s.notice}>Diese Abfahrt ist bereits vorbei.</Text>}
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
              <Text style={[s.notice, s.grow]}>Die Vorhersage ist unvollständig. Die Empfehlung berücksichtigt die verfügbaren Fahrtrichtungen.</Text>
              <Pressable accessibilityRole="button" onPress={() => setRevision((value) => value + 1)}>
                <Text style={s.inlineAction}>Erneut versuchen</Text>
              </Pressable>
            </View>
          )}

          {winner && !inPast && (
            <View style={[s.recommendations, wide && s.recommendationsWide]}>
              <View style={s.hero}>
                <View style={s.heroText}>
                  <Text style={s.heroLabel}>Empfohlene Runde</Text>
                  <Text accessibilityRole="header" style={s.heroTitle}>{winner.route.name}</Text>
                  <Text style={s.heroMeta}>{directionLabels[winner.direction]} · {fmt(routeLength(winner.route) / 1000)} km · {timeLabel(start)} Uhr</Text>
                  <Text style={s.heroDetails}>Erste Hälfte: {windHalf(winner.meanLongitudinal[0])}. Zweite Hälfte: {windHalf(winner.meanLongitudinal[1])}.</Text>
                </View>
                <Pressable accessibilityRole="button" onPress={() => showMap(winner.route.id, winner.direction)}
                  style={({ pressed }) => [s.heroButton, pressed && s.pressed]}>
                  <Text style={s.heroButtonText}>Auf die Karte <Text>↗</Text></Text>
                </Pressable>
              </View>
              {(nearby || weekend) && (
                <View style={s.timePanel}>
                  {nearby && (
                    <View>
                      <Text style={s.panelTitle}>{Math.round(Math.abs(nearby.start - start) / 60_000)} Min. {nearby.start < start ? 'früher' : 'später'} günstiger</Text>
                      <Pressable accessibilityRole="button" onPress={() => chooseTime(nearby.start)}>
                        <Text style={s.inlineAction}>{timeLabel(nearby.start)} Uhr übernehmen ↗</Text>
                      </Pressable>
                      <Text style={s.small}>{nearby.route.name} · {fmt(nearby.rainKm)} km Regen</Text>
                    </View>
                  )}
                  {weekend && (
                    <View>
                      <Text style={s.panelTitle}>{weekendTitle}</Text>
                      <View style={s.weekendOptions}>
                        <TimeOption title="Vormittag" ride={morning} onChoose={chooseTime} />
                        <TimeOption title="Mittag" ride={midday} onChoose={chooseTime} />
                      </View>
                    </View>
                  )}
                </View>
              )}
            </View>
          )}
          {(!winner || inPast) && weekend && (
            <View style={s.timePanel}>
              <Text style={s.panelTitle}>{weekendTitle}</Text>
              <View style={s.weekendOptions}>
                <TimeOption title="Vormittag" ride={morning} onChoose={chooseTime} />
                <TimeOption title="Mittag" ride={midday} onChoose={chooseTime} />
              </View>
            </View>
          )}

          <View style={[s.columns, wide && s.columnsWide]} onLayout={({ nativeEvent }) => {
            mapOffset.current = nativeEvent.layout.y;
          }}>
            <View style={[s.mapPanel, wide && s.mapPanelWide]}>
              <View style={s.mapTitleRow}>
                <View style={s.grow}>
                  <Text accessibilityRole="header" style={s.sectionTitle}>Streckenkarte</Text>
                  <Text style={s.small}>{selected.route.name} · Wetterpunkte alle 5 km</Text>
                </View>
              </View>
              <View style={s.directionRow}>
                {directions.map((key) => (
                  <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: direction === key }}
                    onPress={() => setSelection({ routeId: selected.route.id, direction: key })}
                    style={({ pressed }) => [s.direction, direction === key && s.directionActive, pressed && s.pressed]}>
                    <Text style={[s.directionText, direction === key && s.directionTextActive]}>{directionLabels[key]}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={[s.map, wide && s.mapWide]}>
                <RouteMap payload={payload} />
              </View>
              <View style={s.legend}>
                {[...windKinds, 'wet' as const].map((kind) => (
                  <View key={kind} style={s.legendItem}>
                    <View style={[s.legendDot, { backgroundColor: kind === 'wet' ? '#236fa5' : windDisplay[kind].color }]} />
                    <Text style={s.legendText}>{kind === 'wet' ? 'Niederschlag' : windDisplay[kind].label}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={[s.routePanel, wide && s.routePanelWide]}>
              <View style={s.routePanelTitle}>
                <Text accessibilityRole="header" style={s.sectionTitle}>Routenvergleich</Text>
                <Text style={s.small}>{routes.length} GPX-Routen</Text>
              </View>
              {cards.map((item) => (
                <RouteCard key={item.route.id} item={item} selected={selected.route.id === item.route.id} direction={direction}
                  winner={!inPast && winner?.route.id === item.route.id && (selected.route.id !== item.route.id || winner.direction === direction)}
                  speed={speed} onSelect={() => showMap(item.route.id)} />
              ))}
            </View>
          </View>

          <View style={s.footer}>
            <Text style={s.small}>Wind in 10 m Höhe · Fahrzeiten bei konstantem Tempo · {settings.timezone}</Text>
            <Pressable accessibilityRole="link" onPress={() => void Linking.openURL('https://open-meteo.com/')}>
              <Text style={s.inlineAction}>Wetterdaten von Open-Meteo ↗</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><Planner /></SafeAreaProvider>;
}
