/**
 * Правила запису поїздки: чиста логіка без GPS, бази й екрана, тому її можна тестувати на компʼютері.
 * Погоджене (RESEARCH.md 11.2): стоянка не входить у час у русі, кінець = час зупинки, 40 хв без відповіді = зберегти.
 * Решта порогів робочі, їх треба підібрати на справжніх поїздках.
 */
export const RULES = {
  /** Змінив розрахунок: збільш версію, вона зберігається з кожною поїздкою. */
  version: 1,
  maxAccuracyM: 50,
  /** Швидше за це велосипед не їде: точка хибна. */
  maxJumpMps: 40,
  /** Менший крок вважаємо тремтінням GPS. */
  minStepM: 5,
  /** За `stopAfterMs` не вийшов із `leaveM`: зупинка. */
  leaveM: 15,
  stopAfterMs: 30_000,
  /** Уже стоїть: ширше коло, бо сигнал біля будинків плаває. */
  leaveStopM: 40,
  /** Довша тиша між точками: сигнал втрачено. */
  gapAfterMs: 30_000,
  /** Після тиші зʼявився так близько: стояв, а не їхав. */
  sameSpotM: 50,
  climbStepM: 5,
  maxAltitudeAccuracyM: 15,
  askAfterMs: 10 * 60_000,
  finishAfterMs: 40 * 60_000,
  resume: { points: 3, awayM: 50, minMps: 2.5, maxMps: 12 },
} as const;

export type GeoPoint = {
  t: number;
  lat: number;
  lng: number;
  alt: number | null;
  altAcc: number | null;
  acc: number | null;
  speed: number | null;
};

export type RecorderState = {
  mode: 'gps' | 'time';
  phase: 'riding' | 'paused';
  /** Старіші точки не належать поточному відрізку. */
  since: number;
  pausedAt: number | null;
  stoppedAt: number | null;
  /** Звідки рахуємо 10 і 40 хв: зупинка, пауза або відповідь «Ще їду». */
  waitFrom: number | null;
  segment: number;
  last: GeoPoint | null;
  anchor: GeoPoint | null;
  counted: GeoPoint | null;
  points: number;
  pendingM: number;
  distanceM: number;
  movingMs: number;
  gapMs: number;
  climbM: number | null;
  climbRef: number | null;
  maxSpeed: number | null;
  resumeHits: number;
};

export type Metrics = {
  distanceM: number | null;
  movingMs: number | null;
  climbM: number | null;
  maxSpeed: number | null;
  gapMs: number;
};

export function begin(now: number, mode: 'gps' | 'time'): RecorderState {
  return {
    mode, phase: 'riding', since: now, pausedAt: null, stoppedAt: null, waitFrom: null,
    segment: 0, last: null, anchor: null, counted: null, points: 0,
    pendingM: 0, distanceM: 0, movingMs: 0, gapMs: 0,
    climbM: null, climbRef: null, maxSpeed: null, resumeHits: 0,
  };
}

export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Додає точку. `kept`: точка належить маршруту, її треба зберегти у відрізку `state.segment`. */
export function addPoint(s: RecorderState, p: GeoPoint): { state: RecorderState; kept: boolean } {
  const skip = { state: s, kept: false };
  if (s.mode === 'time' || p.t < s.since || (s.last && p.t <= s.last.t)) return skip;
  if (p.acc === null || p.acc < 0 || p.acc > RULES.maxAccuracyM) return skip;
  if (s.phase === 'paused') return whilePaused(s, p);
  if (!s.last || !s.anchor || !s.counted) return { state: startSegment(s, p), kept: true };

  const quietMs = p.t - s.last.t;
  const fromAnchor = metersBetween(s.anchor, p);

  if (quietMs > RULES.gapAfterMs) {
    if (fromAnchor <= RULES.sameSpotM) return { state: { ...stand(s), last: p, points: s.points + 1 }, kept: true };
    // Де людина була без сигналу, невідомо: пряму лінію через прогалину не рахуємо.
    const closed = settle(s);
    return { state: startSegment({ ...closed, segment: s.segment + 1, gapMs: s.gapMs + quietMs }, p), kept: true };
  }
  if (metersBetween(s.last, p) / (quietMs / 1000) > RULES.maxJumpMps) return skip;

  const step = metersBetween(s.counted, p);
  const next: RecorderState = { ...s, last: p, points: s.points + 1 };
  const radius = Math.max(s.stoppedAt === null ? RULES.leaveM : RULES.leaveStopM, p.acc);

  if (fromAnchor > radius) {
    if (s.stoppedAt === null) {
      next.distanceM += s.pendingM + step;
      next.movingMs += p.t - s.anchor.t;
    } else {
      next.distanceM += fromAnchor;
    }
    Object.assign(next, { anchor: p, counted: p, pendingM: 0, stoppedAt: null, waitFrom: null });
  } else if (s.stoppedAt === null) {
    if (p.t - s.anchor.t >= RULES.stopAfterMs) return { state: { ...stand(s), last: p, points: next.points }, kept: true };
    if (step >= RULES.minStepM) {
      next.pendingM += step;
      next.counted = p;
    }
  }
  if (next.stoppedAt === null) {
    if (p.speed !== null && p.speed >= 0 && p.speed <= RULES.maxJumpMps) next.maxSpeed = Math.max(next.maxSpeed ?? 0, p.speed);
    climb(next, p);
  }
  return { state: next, kept: true };
}

export function pause(s: RecorderState, now: number): RecorderState {
  if (s.phase === 'paused') return s;
  const closed = s.mode === 'time' ? { ...s, movingMs: movingMs(s, now) } : settle(s);
  return { ...closed, phase: 'paused', pausedAt: now, waitFrom: s.waitFrom ?? now, resumeHits: 0 };
}

/** Після паузи або «Продовжити поїздку» починається новий відрізок: між ними розрив, а не лінія. */
export function resume(s: RecorderState, now: number): RecorderState {
  return {
    ...s, phase: 'riding', since: now, pausedAt: null, stoppedAt: null, waitFrom: null, resumeHits: 0,
    segment: s.segment + 1, last: null, anchor: null, counted: null, pendingM: 0, climbRef: null,
  };
}

/** «Ще їду»: нові 40 хв від відповіді. */
export function stillRiding(s: RecorderState, now: number): RecorderState {
  return s.waitFrom === null ? s : { ...s, waitFrom: now };
}

export function shouldAsk(s: RecorderState, now: number): boolean {
  return s.waitFrom !== null && now - s.waitFrom >= RULES.askAfterMs;
}

export function shouldFinish(s: RecorderState, now: number): boolean {
  return s.waitFrom !== null && now - s.waitFrom >= RULES.finishAfterMs;
}

/** Закінчує запис. Кінець = момент зупинки, навіть якщо кнопку натиснули пізніше. */
export function finish(s: RecorderState, now: number): { state: RecorderState; endedAt: number } {
  const endedAt = s.stoppedAt ?? s.pausedAt ?? now;
  return { state: s.phase === 'paused' ? s : pause(s, endedAt), endedAt };
}

export function movingMs(s: RecorderState, now: number): number {
  if (s.phase === 'paused' || s.stoppedAt !== null) return s.movingMs;
  if (s.mode === 'time') return s.movingMs + Math.max(0, now - s.since);
  if (!s.anchor || !s.last) return s.movingMs;
  const until = now - s.last.t > RULES.gapAfterMs ? s.last.t : Math.max(now, s.last.t);
  return s.movingMs + until - s.anchor.t;
}

/** Без маршруту дистанція невідома, а не нуль. */
export function metrics(s: RecorderState, now: number): Metrics {
  const known = s.points > 1;
  return {
    distanceM: known ? s.distanceM + (s.stoppedAt === null ? s.pendingM : 0) : null,
    movingMs: known || s.mode === 'time' ? movingMs(s, now) : null,
    climbM: known ? s.climbM : null,
    maxSpeed: known ? s.maxSpeed : null,
    gapMs: s.gapMs,
  };
}

function startSegment(s: RecorderState, p: GeoPoint): RecorderState {
  const next: RecorderState = {
    ...s, last: p, anchor: p, counted: p, points: s.points + 1, pendingM: 0, stoppedAt: null, waitFrom: null, climbRef: null,
  };
  climb(next, p);
  return next;
}

function stand(s: RecorderState): RecorderState {
  if (s.stoppedAt !== null || !s.anchor) return s;
  return { ...s, stoppedAt: s.anchor.t, waitFrom: s.anchor.t, pendingM: 0, counted: s.anchor };
}

function settle(s: RecorderState): RecorderState {
  if (s.stoppedAt !== null || !s.anchor || !s.last) return s;
  return { ...s, distanceM: s.distanceM + s.pendingM, movingMs: s.movingMs + s.last.t - s.anchor.t, pendingM: 0, anchor: s.last, counted: s.last };
}

function climb(s: RecorderState, p: GeoPoint) {
  if (p.alt === null || p.altAcc === null || p.altAcc < 0 || p.altAcc > RULES.maxAltitudeAccuracyM) return;
  s.climbM ??= 0;
  if (s.climbRef === null) s.climbRef = p.alt;
  else if (p.alt >= s.climbRef + RULES.climbStepM) {
    s.climbM += p.alt - s.climbRef;
    s.climbRef = p.alt;
  } else if (p.alt <= s.climbRef - RULES.climbStepM) s.climbRef = p.alt;
}

/** Забута пауза знімається сама, коли кілька точок поспіль схожі на їзду й людина вже не там, де стала. */
function whilePaused(s: RecorderState, p: GeoPoint): { state: RecorderState; kept: boolean } {
  const { points, awayM, minMps, maxMps } = RULES.resume;
  const rides = p.speed !== null && p.speed >= minMps && p.speed <= maxMps;
  const away = !s.last || metersBetween(s.last, p) >= awayM;
  const hits = rides && away && p.t > (s.pausedAt ?? 0) ? s.resumeHits + 1 : 0;
  if (hits < points) return { state: hits === s.resumeHits ? s : { ...s, resumeHits: hits }, kept: false };
  return { state: startSegment(resume(s, p.t), p), kept: true };
}
