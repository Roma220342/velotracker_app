import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { buildJournal } from '../src/core/journal.ts';
import { addPoint, begin, finish, metrics, pause, resume, RULES, shouldAsk, shouldFinish, type GeoPoint, type RecorderState } from '../src/core/recorder.ts';
import { createRepo, type Db, type Ride } from '../src/data/repo.ts';

const T0 = new Date(2026, 11, 22, 14, 0).getTime();
const MIN = 60_000;
const at = (t: number, m: number, extra: Partial<GeoPoint> = {}): GeoPoint => ({
  t, lat: 49.84 + m / 111_195, lng: 24.03, alt: 300, altAcc: 5, acc: 5, speed: 5, ...extra,
});
/** Їде на північ `sec` секунд по 5 м/с від `fromM`. */
const ride = (t: number, fromM: number, sec: number, extra: Partial<GeoPoint> = {}) =>
  Array.from({ length: sec }, (_, i) => at(t + i * 1000, fromM + i * 5, extra));
/** Стоїть, а GPS тремтить на кілька метрів. */
const stand = (t: number, m: number, sec: number) =>
  Array.from({ length: sec }, (_, i) => at(t + i * 1000, m + Math.sin(i) * 6, { speed: 0 }));
const run = (s: RecorderState, pts: GeoPoint[]) => pts.reduce((a, p) => addPoint(a, p).state, s);
const near = (a: number | null, b: number, tol: number) => assert.ok(a !== null && Math.abs(a - b) <= tol, `${a} не близько до ${b}`);

function memory(path = ':memory:') {
  const raw = new DatabaseSync(path);
  const db: Db = {
    exec: (q) => raw.exec(q),
    run: (q, ...a) => void raw.prepare(q).run(...a),
    all: <T,>(q: string, ...a: (string | number | null)[]) => raw.prepare(q).all(...a) as T[],
  };
  return { raw, repo: createRepo(db) };
}

test('рівна їзда: дистанція, час, без набору', () => {
  const m = metrics(run(begin(T0, 'gps'), ride(T0, 0, 600)), T0 + 599_000);
  near(m.distanceM, 2995, 10);
  near(m.movingMs, 599_000, 1000);
  assert.equal(m.climbM, 0);
});

test('стоянка не входить у час у русі й не додає метрів, кінець = час зупинки', () => {
  let s = run(begin(T0, 'gps'), ride(T0, 0, 300));
  const stopAt = T0 + 300_000;
  s = run(s, stand(stopAt, 1495, 11 * 60));
  assert.ok(s.stoppedAt !== null);
  near(s.stoppedAt, stopAt, 5000);
  near(metrics(s, stopAt + 11 * MIN).distanceM, 1495, 20);
  near(metrics(s, stopAt + 11 * MIN).movingMs, 300_000, 5000);
  assert.ok(shouldAsk(s, stopAt + 11 * MIN) && !shouldFinish(s, stopAt + 39 * MIN) && shouldFinish(s, stopAt + 41 * MIN));
  near(finish(s, stopAt + 12 * MIN).endedAt, stopAt, 5000);
});

test('магазин 12 хв: одна поїздка', () => {
  let s = run(begin(T0, 'gps'), ride(T0, 0, 300));
  s = run(s, stand(T0 + 300_000, 1495, 720));
  s = run(s, ride(T0 + 1_020_000, 1495, 300));
  assert.equal(s.stoppedAt, null);
  near(metrics(s, T0 + 1_319_000).distanceM, 2990, 30);
  near(metrics(s, T0 + 1_319_000).movingMs, 600_000, 15_000);
});

test('втрата GPS: розрив без вигаданих метрів, це не стоянка', () => {
  let s = run(begin(T0, 'gps'), ride(T0, 0, 100));
  s = run(s, ride(T0 + 220_000, 1100, 100));
  assert.equal(s.segment, 1);
  assert.equal(s.stoppedAt, null);
  near(metrics(s, T0 + 319_000).distanceM, 990, 15);
  near(s.gapMs, 121_000, 0);
});

test('сигнал зник у магазині: це стоянка від моменту зупинки', () => {
  let s = run(begin(T0, 'gps'), ride(T0, 0, 100));
  s = run(s, [at(T0 + 15 * MIN, 500)]);
  assert.equal(s.segment, 0);
  near(s.stoppedAt, T0 + 99_000, 5000);
});

test('забута пауза знімається під час їзди, але не від ходьби чи авто', () => {
  const s = pause(run(begin(T0, 'gps'), ride(T0, 0, 100)), T0 + 100_000);
  const t = T0 + 5 * MIN;
  assert.equal(run(s, ride(t, 600, 30, { speed: 1.3 })).phase, 'paused');
  assert.equal(run(s, ride(t, 600, 30, { speed: 20 })).phase, 'paused');
  const back = run(s, ride(t, 600, 30));
  assert.equal(back.phase, 'riding');
  assert.equal(back.segment, 1);
});

test('неточні точки й стрибки відкинуто, набір рахується', () => {
  let s = run(begin(T0, 'gps'), [at(T0, 0), at(T0 + 1000, 900), at(T0 + 2000, 10, { acc: 200 }), at(T0 + 3000, 15)]);
  assert.equal(s.points, 2);
  s = run(begin(T0, 'gps'), ride(T0, 0, 400).map((p, i) => ({ ...p, alt: 300 + Math.min(i, 200) / 2 })));
  near(metrics(s, T0).climbM, 100, 5);
});

test('лише час: дистанція невідома, а не нуль, пауза не рахується', () => {
  const s = resume(pause(begin(T0, 'time'), T0 + 5 * MIN), T0 + 20 * MIN);
  const m = metrics(s, T0 + 21 * MIN);
  assert.equal(m.distanceM, null);
  assert.equal(m.movingMs, 6 * MIN);
});

test('база: один активний запис, 23,1 км після ТО, перепризначення й видалення', () => {
  const { raw, repo } = memory();
  const road = repo.addBike('Шосейник', 'road', T0 - 90 * MIN);
  const mtb = repo.addBike('Двопідвіс', 'mtb', T0 - 90 * MIN);
  const fork = repo.addPart(road, 'Ланцюг', null, T0);
  assert.equal(repo.parts(road)[0].sinceServiceM, null);
  repo.service(fork, T0 - 60 * MIN);
  raw.prepare("INSERT INTO rides (id, bike_id, source, status, started_at, distance_m) VALUES ('old', ?, 'gpx', 'saved', ?, 20000)").run(road, T0 - 50 * MIN);

  const id = repo.start(T0, 'gps', road);
  assert.equal(repo.start(T0 + 10, 'gps', mtb), id);
  repo.record(ride(T0, 0, 621));
  assert.equal(repo.finish(T0 + 621_000), id);
  assert.equal(repo.finish(T0 + 622_000), null);
  near(repo.parts(road)[0].sinceServiceM, 23_100, 15);

  repo.setRideBike(id, mtb);
  near(repo.bikes()[0].recordedM, 20_000, 0);
  near(repo.bikes()[1].recordedM, 3100, 15);
  const undo = repo.service(fork, T0 + 60 * MIN);
  assert.equal(repo.parts(road)[0].sinceServiceM, 0);
  repo.undoService(undo);
  near(repo.parts(road)[0].sinceServiceM, 20_000, 0);
  repo.deleteRide(id);
  assert.equal(repo.bikes()[1].recordedM, 0);
  assert.equal(raw.prepare('SELECT COUNT(*) n FROM track_points').get()!.n, 0);
});

test('база: 40 хв стоянки зберігають поїздку з часом зупинки', () => {
  const { repo } = memory();
  const id = repo.start(T0, 'gps', null);
  repo.record(ride(T0, 0, 300));
  assert.equal(repo.record(stand(T0 + 300_000, 1495, 45 * 60)), id);
  const saved = repo.ride(id)!;
  assert.equal(saved.auto, 1);
  near(saved.endedAt, T0 + 300_000, 5000);
  assert.equal(repo.active(), null);
});

test('база: «Продовжити поїздку» дає той самий запис із розривом', () => {
  const { repo } = memory();
  const id = repo.start(T0, 'gps', null);
  repo.record(ride(T0, 0, 200));
  repo.finish(T0 + 200_000);
  assert.ok(repo.reopen(id, T0 + 10 * MIN));
  repo.record(ride(T0 + 10 * MIN, 3000, 200));
  assert.equal(repo.finish(T0 + 10 * MIN + 200_000), id);
  assert.equal(repo.rides().length, 1);
  near(repo.ride(id)!.distanceM, 1990, 15);
});

test('база: після збою запис відновлюється з файлу', async (t) => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'velo-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const first = memory(join(dir, 'a.db'));
  const id = first.repo.start(T0, 'gps', null);
  first.repo.record(ride(T0, 0, 200));
  first.raw.close();
  const second = memory(join(dir, 'a.db'));
  assert.equal(second.repo.active()?.id, id);
  second.repo.record(ride(T0 + 200_000, 1000, 100));
  second.repo.finish(T0 + 300_000);
  near(second.repo.ride(id)!.distanceM, 1495, 10);
  second.raw.close();
});

test('база: обрив 10 хв пишемо далі, обрив на вечір зберігаємо до останньої точки', () => {
  const { repo } = memory();
  const id = repo.start(T0, 'gps', null);
  repo.record(ride(T0, 0, 200));
  assert.equal(repo.recover(T0 + 10 * MIN), null);
  assert.equal(repo.recover(T0 + 300 * MIN), id);
  assert.equal(repo.ride(id)!.endedAt, T0 + 199_000);
  assert.equal(repo.ride(id)!.auto, 2);
});

test('журнал: щоденні за тиждень разом, спогади окремо', () => {
  const r = (id: string, day: number, km: number, name: string | null = null) =>
    ({ id, startedAt: new Date(2026, 11, day, 9).getTime(), distanceM: km * 1000, name }) as Ride;
  const [dec] = buildJournal([r('a', 24, 3), r('b', 23, 42), r('c', 22, 2), r('d', 21, 1, 'До мами'), r('e', 15, 2)]);
  assert.equal(dec.count, 5);
  assert.equal(dec.distanceM, 50_000);
  assert.deepEqual(dec.items.map((i) => (i.kind === 'daily' ? i.rides.map((x) => x.id).join('+') : i.ride.id)), ['a+c', 'b', 'd', 'e']);
});

test('пороги, які назвав Роман', () => {
  assert.equal(RULES.finishAfterMs, 40 * MIN);
  assert.equal(RULES.askAfterMs, 10 * MIN);
});
