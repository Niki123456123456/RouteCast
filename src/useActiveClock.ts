import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

export const weatherPeriod = (now: number) => Math.floor(now / (15 * 60_000));

/** Align ticks to wall time and catch up immediately when the app or tab becomes visible. */
export function useActiveClock(interval: number) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const current = Date.now();
      setNow(current);
      timer = setTimeout(tick, interval - current % interval);
    }
    const subscription = AppState.addEventListener('change', (state) => {
      clearTimeout(timer);
      if (state === 'active') tick();
    });
    if (!AppState.currentState || AppState.currentState === 'active') tick();
    return () => {
      clearTimeout(timer);
      subscription?.remove();
    };
  }, [interval]);

  return now;
}
