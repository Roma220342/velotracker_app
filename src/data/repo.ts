/**
 * Локальна база. Пробіг ніде не зберігається окремим числом: це сума поїздок. Тому зміна велосипеда чи видалення
 * поїздки не можуть його зіпсувати. Невідоме = null, не нуль.
 */
import { addPoint, begin, finish, metrics, pause, resume, RULES, shouldFinish, stillRiding, type GeoPoint, type RecorderState } from '../core/recorder.ts';

type Value = string | number | null;
/** Спільне для expo-sqlite (телефон) і node:sqlite (тести). */
export type Db = {
  exec(sql: string): void;
  run(sql: string, ...args: Value[]): void;
  all<T>(sql: string, ...args: Value[]): T[];
};

export type BikeType = 'road' | 'gravel' | 'mtb' | 'city';
export type Bike = { id: string; name: string; type: BikeType; createdAt: number; recordedM: number; rides: number };
export type Ride = {
  id: string;
  bikeId: string | null;
  bikeName: string | null;
  source: string;
  status: 'active' | 'saved';
  startedAt: number;
  endedAt: number | null;
  distanceM: number | null;
  movingMs: number | null;
  climbM: number | null;
  maxSpeed: number | null;
  gapMs: number;
  name: string | null;
  /** Хто завершив: 0 людина, 1 сама після 40 хв стоянки, 2 запис обірвався (застосунок закрили). */
  auto: 0 | 1 | 2;
};
export type ActiveRide = Ride & { state: RecorderState };
export type Part = { id: string; bikeId: string; name: string; installedAt: number | null; lastServiceAt: number | null; sinceServiceM: number | null };

const MIGRATIONS = [
  `CREATE TABLE bikes (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE TABLE rides (
     id TEXT PRIMARY KEY, bike_id TEXT REFERENCES bikes(id) ON DELETE SET NULL, source TEXT NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('active','saved')), started_at INTEGER NOT NULL, ended_at INTEGER,
     distance_m REAL, moving_ms INTEGER, climb_m REAL, max_speed REAL, gap_ms INTEGER NOT NULL DEFAULT 0,
     name TEXT, auto INTEGER NOT NULL DEFAULT 0, rules INTEGER, state TEXT);
   CREATE UNIQUE INDEX one_active_ride ON rides(status) WHERE status = 'active';
   CREATE INDEX rides_by_start ON rides(started_at);
   CREATE TABLE track_points (
     id INTEGER PRIMARY KEY, ride_id TEXT NOT NULL REFERENCES rides(id) ON DELETE CASCADE, segment INTEGER NOT NULL,
     t INTEGER, lat REAL NOT NULL, lng REAL NOT NULL, alt REAL, alt_acc REAL, acc REAL, speed REAL);
   CREATE INDEX points_by_ride ON track_points(ride_id, id);
   CREATE TABLE parts (
     id TEXT PRIMARY KEY, bike_id TEXT NOT NULL REFERENCES bikes(id) ON DELETE CASCADE, name TEXT NOT NULL,
     installed_at INTEGER, created_at INTEGER NOT NULL);
   CREATE TABLE services (id TEXT PRIMARY KEY, part_id TEXT NOT NULL REFERENCES parts(id) ON DELETE CASCADE, at INTEGER NOT NULL);
   CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);`,
];

const RIDE = `SELECT r.id, r.bike_id AS bikeId, b.name AS bikeName, r.source, r.status, r.started_at AS startedAt,
  r.ended_at AS endedAt, r.distance_m AS distanceM, r.moving_ms AS movingMs, r.climb_m AS climbM,
  r.max_speed AS maxSpeed, r.gap_ms AS gapMs, r.name, r.auto FROM rides r LEFT JOIN bikes b ON b.id = r.bike_id`;

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function createRepo(db: Db) {
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
  const version = db.all<{ user_version: number }>('PRAGMA user_version')[0].user_version;
  MIGRATIONS.slice(version).forEach((sql, i) => tx(() => db.exec(`${sql} PRAGMA user_version = ${version + i + 1};`)));

  function tx<T>(work: () => T): T {
    db.exec('BEGIN');
    try {
      const out = work();
      db.exec('COMMIT');
      return out;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  const setting = (key: string) => db.all<{ value: string | null }>('SELECT value FROM settings WHERE key = ?', key)[0]?.value ?? null;
  const setSetting = (key: string, value: string | null) => db.run('INSERT OR REPLACE INTO settings VALUES (?, ?)', key, value);

  const active = (): ActiveRide | null => {
    const row = db.all<Ride>(`${RIDE} WHERE r.status = 'active'`)[0];
    if (!row) return null;
    const { state } = db.all<{ state: string }>('SELECT state FROM rides WHERE id = ?', row.id)[0];
    return { ...row, state: JSON.parse(state) };
  };
  const saveState = (id: string, s: RecorderState) => db.run('UPDATE rides SET state = ? WHERE id = ?', JSON.stringify(s), id);

  function save(ride: ActiveRide, now: number, auto: Ride['auto']) {
    const { state, endedAt } = finish(ride.state, now);
    const m = metrics(state, endedAt);
    db.run(
      `UPDATE rides SET status = 'saved', ended_at = ?, distance_m = ?, moving_ms = ?, climb_m = ?, max_speed = ?,
       gap_ms = ?, auto = ?, rules = ?, state = ? WHERE id = ?`,
      endedAt, m.distanceM, m.movingMs, m.climbM, m.maxSpeed, m.gapMs, auto, RULES.version, JSON.stringify(state), ride.id,
    );
    return ride.id;
  }
  const change = (fn: (s: RecorderState) => RecorderState) => {
    const ride = active();
    if (ride) saveState(ride.id, fn(ride.state));
  };

  return {
    active,
    /** Повторний старт повертає запис, який уже триває. */
    start(now: number, mode: 'gps' | 'time', bikeId: string | null): string {
      return tx(() => {
        const running = active();
        if (running) return running.id;
        const id = newId();
        db.run("INSERT INTO rides (id, bike_id, source, status, started_at, state) VALUES (?, ?, 'iphone', 'active', ?, ?)",
          id, bikeId, now, JSON.stringify(begin(now, mode)));
        return id;
      });
    },
    /** Пачка точок за їхнім часом. Повертає id, якщо поїздка тим часом збереглась сама. */
    record(points: GeoPoint[]): string | null {
      return tx(() => {
        const ride = active();
        if (!ride) return null;
        for (const p of [...points].sort((a, b) => a.t - b.t)) {
          if (shouldFinish(ride.state, p.t)) return save(ride, p.t, 1);
          const { state, kept } = addPoint(ride.state, p);
          ride.state = state;
          if (kept)
            db.run('INSERT INTO track_points (ride_id, segment, t, lat, lng, alt, alt_acc, acc, speed) VALUES (?,?,?,?,?,?,?,?,?)',
              ride.id, state.segment, p.t, p.lat, p.lng, p.alt, p.altAcc, p.acc, p.speed);
        }
        saveState(ride.id, ride.state);
        return null;
      });
    },
    /** Перевірка за годинником, коли точок немає. */
    tick(now: number): string | null {
      return tx(() => {
        const ride = active();
        return ride && shouldFinish(ride.state, now) ? save(ride, now, 1) : null;
      });
    },
    /**
     * Після запуску застосунку. Обрив до 40 хв: пишемо далі, прогалина лишається видимою. Довший: зберігаємо до
     * останньої точки, щоб відкритий увечері застосунок не продовжив ранкову поїздку.
     */
    recover(now: number): string | null {
      return tx(() => {
        const ride = active();
        if (!ride || ride.state.mode === 'time' || ride.state.waitFrom !== null) return null;
        const last = ride.state.last?.t ?? ride.state.since;
        return now - last >= RULES.finishAfterMs ? save(ride, last, 2) : null;
      });
    },
    pause: (now: number) => tx(() => change((s) => pause(s, now))),
    resume: (now: number) => tx(() => change((s) => resume(s, now))),
    stillRiding: (now: number) => tx(() => change((s) => stillRiding(s, now))),
    finish(now: number): string | null {
      return tx(() => {
        const ride = active();
        return ride ? save(ride, now, 0) : null;
      });
    },
    /** «Продовжити поїздку»: той самий запис, між частинами розрив. Не чіпає іншу активну поїздку. */
    reopen(id: string, now: number): boolean {
      return tx(() => {
        const row = db.all<{ state: string | null }>("SELECT state FROM rides WHERE id = ? AND status = 'saved'", id)[0];
        if (active() || !row?.state) return false;
        db.run("UPDATE rides SET status = 'active', ended_at = NULL, auto = 0, state = ? WHERE id = ?", JSON.stringify(resume(JSON.parse(row.state), now)), id);
        return true;
      });
    },
    ride: (id: string): Ride | null => db.all<Ride>(`${RIDE} WHERE r.id = ?`, id)[0] ?? null,
    rides: (): Ride[] => db.all<Ride>(`${RIDE} WHERE r.status = 'saved' ORDER BY r.started_at DESC`),
    lastRide: (): Ride | null => db.all<Ride>(`${RIDE} WHERE r.status = 'saved' ORDER BY r.started_at DESC LIMIT 1`)[0] ?? null,
    deleteRide: (id: string) => db.run('DELETE FROM rides WHERE id = ?', id),
    renameRide: (id: string, name: string | null) => db.run('UPDATE rides SET name = ? WHERE id = ?', name?.trim() || null, id),
    setRideBike: (id: string, bikeId: string | null) => db.run('UPDATE rides SET bike_id = ? WHERE id = ?', bikeId, id),

    bikes: (): Bike[] =>
      db.all<Bike>(`SELECT b.id, b.name, b.type, b.created_at AS createdAt, COUNT(r.id) AS rides, COALESCE(SUM(r.distance_m), 0) AS recordedM
        FROM bikes b LEFT JOIN rides r ON r.bike_id = b.id AND r.status = 'saved' GROUP BY b.id ORDER BY b.created_at, b.rowid`),
    addBike(name: string, type: BikeType, now: number): string {
      const id = newId();
      db.run('INSERT INTO bikes VALUES (?, ?, ?, ?)', id, name.trim(), type, now);
      setSetting('bike', id);
      return id;
    },
    selectedBikeId: () => setting('bike'),
    selectBike: (id: string) => setSetting('bike', id),

    /** Пробіг деталі рахуємо від ТО, інакше від відомого встановлення. Нічого з цього немає: невідомо. */
    parts: (bikeId: string): Part[] =>
      db.all<Part>(`SELECT q.*, CASE WHEN COALESCE(q.lastServiceAt, q.installedAt) IS NULL THEN NULL ELSE
          (SELECT COALESCE(SUM(r.distance_m), 0) FROM rides r WHERE r.bike_id = q.bikeId AND r.status = 'saved'
           AND r.started_at >= COALESCE(q.lastServiceAt, q.installedAt)) END AS sinceServiceM
        FROM (SELECT p.id, p.bike_id AS bikeId, p.name, p.installed_at AS installedAt, p.created_at,
          (SELECT MAX(at) FROM services s WHERE s.part_id = p.id) AS lastServiceAt FROM parts p WHERE p.bike_id = ? ORDER BY p.created_at, p.rowid) q`, bikeId),
    addPart: (bikeId: string, name: string, installedAt: number | null, now: number) => {
      const id = newId();
      db.run('INSERT INTO parts VALUES (?, ?, ?, ?, ?)', id, bikeId, name.trim(), installedAt, now);
      return id;
    },
    service(partId: string, at: number): string {
      const id = newId();
      db.run('INSERT INTO services VALUES (?, ?, ?)', id, partId, at);
      return id;
    },
    undoService: (id: string) => db.run('DELETE FROM services WHERE id = ?', id),
  };
}
export type Repo = ReturnType<typeof createRepo>;
