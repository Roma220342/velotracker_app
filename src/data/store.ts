/** Відкриває базу на телефоні й оновлює екрани після змін. */
import { openDatabaseSync } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { createRepo, type Repo } from './repo.ts';

const file = openDatabaseSync('velotracker.db');
export const repo: Repo = createRepo({
  exec: (sql) => file.execSync(sql),
  run: (sql, ...args) => void file.runSync(sql, args),
  all: <T,>(sql: string, ...args: (string | number | null)[]) => file.getAllSync<T>(sql, args),
});
const listeners = new Map<() => void, { live: boolean }>();

/** Змінює дані й повідомляє екрани. `liveOnly`: нова точка GPS щосекунди, Журнал і Гараж через неї не перечитуємо. */
export function write<T>(work: (r: Repo) => T, liveOnly: (out: T) => boolean = () => false): T {
  const out = work(repo);
  const quiet = liveOnly(out);
  listeners.forEach(({ live }, update) => (live || !quiet) && update());
  return out;
}

/** Читає базу й перечитує після кожного `write`. */
export function useData<T>(read: (r: Repo) => T, live = false): T {
  const [value, setValue] = useState(() => read(repo));
  useEffect(() => {
    const update = () => setValue(() => read(repo));
    listeners.set(update, { live });
    return () => void listeners.delete(update);
  }, [read, live]);
  return value;
}
