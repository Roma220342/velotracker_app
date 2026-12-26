/**
 * Звʼязок GPS iPhone із записом. Завдання оголошене на рівні модуля: iOS може підняти застосунок без екранів.
 * Для запису, який почала людина, досить дозволу «Під час використання». «Завжди» потрібне лише автозапису (його ще немає).
 */
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { repo, write } from '../data/store.ts';

const TASK = 'velotracker-ride';

TaskManager.defineTask<{ locations?: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data?.locations) return;
  const saved = write((r) =>
    r.record(
      data.locations!.map(({ timestamp, coords: c }) => ({
        t: Math.round(timestamp), lat: c.latitude, lng: c.longitude, alt: c.altitude, altAcc: c.altitudeAccuracy,
        acc: c.accuracy, speed: c.speed !== null && c.speed >= 0 ? c.speed : null,
      })),
    ),
    (finished) => finished === null,
  );
  if (saved || !repo.active()) await stopGps();
});

// Застосунок щойно запустився, можливо після збою.
repo.recover(Date.now());

async function startGps() {
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    activityType: Location.ActivityType.Fitness,
    // Стоянку визначаємо самі: якщо iOS зупинить GPS, вона його сама не відновить.
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
  });
}

async function stopGps() {
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(TASK);
}

export type StartResult = 'started' | 'denied' | 'gps-failed';

export async function startRide(bikeId: string | null): Promise<StartResult> {
  if (repo.active()) return 'started';
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) return 'denied';
  write((r) => r.start(Date.now(), 'gps', bikeId));
  return (await ensureGps()) ? 'started' : 'gps-failed';
}

export function startTimeOnly(bikeId: string | null) {
  write((r) => r.start(Date.now(), 'time', bikeId));
}

/** Повертає GPS активній поїздці: після збою, перезапуску чи «Продовжити». */
export async function ensureGps(): Promise<boolean> {
  const ride = repo.active();
  if (!ride) {
    await stopGps();
    return true;
  }
  if (ride.state.mode === 'time') return true;
  try {
    if (!(await Location.hasStartedLocationUpdatesAsync(TASK))) await startGps();
    return true;
  } catch {
    return false;
  }
}

export async function finishRide(at = Date.now()): Promise<string | null> {
  const id = write((r) => r.finish(at));
  await stopGps();
  return id;
}

export async function reopenRide(id: string): Promise<boolean> {
  const ok = write((r) => r.reopen(id, Date.now()));
  if (ok) await ensureGps();
  return ok;
}

/** Викликає екран щосекунди, поки відкритий: 40 хв могли минути без жодної точки. */
export async function checkClock() {
  const ride = repo.active();
  if (!ride?.state.waitFrom) return;
  const saved = repo.tick(Date.now());
  if (!saved) return;
  write(() => undefined);
  await stopGps();
}
