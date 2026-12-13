import { Platform, StyleSheet } from 'react-native';

export const colors = {
  ink: '#182b2a',
  muted: '#4d6562',
  line: '#d9e5e0',
  white: '#ffffff',
  canvas: '#f3f7f5',
  hero: '#143a37',
  green: '#176c4c',
  softGreen: '#e5f3ea',
};

const fontFamily = Platform.select({ web: 'Inter, system-ui, sans-serif', default: undefined });
const heading = { color: colors.ink, fontWeight: '700' as const, fontFamily };
const body = { color: colors.muted, fontFamily, fontSize: 13, lineHeight: 19 };

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  scroll: { paddingBottom: 36 },
  header: { backgroundColor: colors.white, borderBottomWidth: 1, borderColor: colors.line },
  shellHeader: {
    width: '100%', maxWidth: 1330, alignSelf: 'center', paddingHorizontal: 20,
    minHeight: 42, paddingVertical: 4, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 10,
  },
  shell: { width: '100%', maxWidth: 1330, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12, gap: 19 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  brandMark: {
    width: 25, height: 25, borderRadius: 7, backgroundColor: colors.hero,
    alignItems: 'center', justifyContent: 'center',
  },
  brandIcon: { color: '#bdf4ce', fontSize: 19, lineHeight: 22, fontWeight: '700' },
  brandName: { ...heading, fontSize: 18, letterSpacing: -0.5 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1 },
  statusText: { ...body, fontSize: 12, flexShrink: 1 },
  statusDot: { borderRadius: 10, width: 7, height: 7 },
  liveDot: { backgroundColor: '#278c5d' },
  errorDot: { backgroundColor: '#b34f33' },
  planner: {
    padding: 14, gap: 14, borderRadius: 16, backgroundColor: colors.white,
    borderWidth: 1, borderColor: colors.line,
  },
  plannerWide: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 18 },
  grow: { flex: 1, minWidth: 0 },
  dayRow: { flexDirection: 'row', gap: 7 },
  fieldLabel: { ...heading, fontSize: 13, marginBottom: 6 },
  day: {
    minWidth: 55, minHeight: 51, paddingHorizontal: 9, paddingVertical: 5, justifyContent: 'center',
    borderWidth: 1, borderColor: colors.line, borderRadius: 9, backgroundColor: '#f8faf9', alignItems: 'center',
  },
  dayActive: { backgroundColor: colors.hero, borderColor: colors.hero },
  dayName: { ...heading, fontSize: 13 },
  dayDate: { ...body, fontSize: 12, lineHeight: 16 },
  dayTextActive: { color: '#edf9f1' },
  pressed: { opacity: 0.72 },
  inlineAction: { color: colors.green, fontWeight: '700', fontFamily, fontSize: 13, lineHeight: 20 },
  notice: { ...body, color: '#82452c' },
  errorBox: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10,
    backgroundColor: '#f9eee8', flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  columns: { gap: 19 },
  columnsWide: { flexDirection: 'row', alignItems: 'flex-start' },
  mapPanel: {
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16, overflow: 'hidden',
  },
  mapPanelWide: { flex: 1, minWidth: 0 },
  sectionTitle: { ...heading, fontSize: 20, lineHeight: 25, letterSpacing: -0.3 },
  small: body,
  map: { height: 335, backgroundColor: '#e8eee8' },
  mapWide: { height: 510 },
  legend: { paddingHorizontal: 15, paddingVertical: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { ...body, fontSize: 11, lineHeight: 15 },
  routePanel: { gap: 9 },
  routePanelWide: { flexBasis: 390, flexShrink: 1, minWidth: 355 },
  routePanelTitle: {
    minHeight: 27, paddingHorizontal: 2, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  routeCard: {
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 13,
    paddingHorizontal: 13, paddingVertical: 11, gap: 8,
  },
  routeCardSelected: { borderColor: '#68a583', backgroundColor: '#fafffb' },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  routeName: { ...heading, fontSize: 17, lineHeight: 21, letterSpacing: -0.2 },
  badge: {
    ...heading, fontSize: 11, lineHeight: 15, color: '#175b3a', backgroundColor: colors.softGreen,
    paddingVertical: 3, paddingHorizontal: 6, borderRadius: 5, overflow: 'hidden',
  },
  rainRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 7, justifyContent: 'space-between',
    backgroundColor: '#edf5fa', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6,
  },
  rainLabel: { ...heading, color: '#205276', fontSize: 12, lineHeight: 18 },
  rainText: { ...body, color: '#205276', fontSize: 12, lineHeight: 18 },
  unavailable: { ...body, fontSize: 12 },
  footer: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 12, gap: 5 },
});
