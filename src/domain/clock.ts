// Test clock that only counts time while the test is open, so closing or
// backgrounding the app pauses it. Pure: callers pass in the current time.

export interface Clock {
  /** Time counted up to the last pause. */
  elapsedMs: number;
  /** When the clock last started running; null while paused. */
  runningSince: number | null;
}

export function readClock(c: Clock, now: number): number {
  // Math.max guards against the device clock being moved backwards.
  return c.elapsedMs + (c.runningSince === null ? 0 : Math.max(0, now - c.runningSince));
}

export function pauseClock(c: Clock, now: number): Clock {
  return { elapsedMs: readClock(c, now), runningSince: null };
}

export function resumeClock(c: Clock, now: number): Clock {
  return c.runningSince === null ? { ...c, runningSince: now } : c;
}
