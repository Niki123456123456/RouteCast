import data from './data/routes.generated.json';

export type Coordinate = [latitude: number, longitude: number];
export type Sample = {
  at: number;
  end: number;
  coordinate: Coordinate;
};
export type Direction = 'forward' | 'reverse';
type DirectionArrow = { coordinate: Coordinate; heading: number };
export type Route = {
  id: string;
  name: string;
  legs: [endMeters: number, forwardBearing: number, reverseBearing: number][];
  paths: Coordinate[][];
  arrows: Record<Direction, DirectionArrow[]>;
} & Record<Direction, Sample[]>;

export const routes = data as Route[];
export const directions: Direction[] = ['forward', 'reverse'];
export const directionLabels = { forward: 'GPX-Richtung', reverse: 'Umgekehrt' };
export const routeLength = (route: Route) => route.forward[route.forward.length - 1].at;

export const weatherKey = (coordinate: Coordinate) => coordinate.join(',');
