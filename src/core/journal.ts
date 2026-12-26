/** Журнал: місяці, спогади й щоденні (RESEARCH.md 13). Поріг 5 км робочий. */
import type { Ride } from '../data/repo.ts';

export const DAILY_MAX_M = 5000;

export type JournalItem = { kind: 'ride'; ride: Ride } | { kind: 'daily'; key: string; rides: Ride[]; distanceM: number };
export type JournalMonth = { key: string; at: number; count: number; distanceM: number; items: JournalItem[] };

export function isDaily(r: Ride): boolean {
  return r.name === null && (r.distanceM === null || r.distanceM < DAILY_MAX_M);
}

/** `rides`: новіші зверху. Одна щоденна за тиждень лишається сама, кілька збираються разом. */
export function buildJournal(rides: Ride[]): JournalMonth[] {
  const months: JournalMonth[] = [];
  for (const ride of rides) {
    const d = new Date(ride.startedAt);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    let month = months.at(-1);
    if (month?.key !== key) {
      month = { key, at: ride.startedAt, count: 0, distanceM: 0, items: [] };
      months.push(month);
    }
    month.count += 1;
    month.distanceM += ride.distanceM ?? 0;
    if (!isDaily(ride)) {
      month.items.push({ kind: 'ride', ride });
      continue;
    }
    const groupKey = `${key}:${weekStart(d)}`;
    const group = month.items.find((i) => i.kind === 'daily' && i.key === groupKey);
    if (group?.kind === 'daily') {
      group.rides.push(ride);
      group.distanceM += ride.distanceM ?? 0;
    } else month.items.push({ kind: 'daily', key: groupKey, rides: [ride], distanceM: ride.distanceM ?? 0 });
  }
  for (const m of months)
    m.items = m.items.map((i) => (i.kind === 'daily' && i.rides.length === 1 ? { kind: 'ride', ride: i.rides[0] } : i));
  return months;
}

function weekStart(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime();
}
