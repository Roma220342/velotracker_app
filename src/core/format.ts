/** Числа й дати українською. Невідоме пишемо словом або прочерком, не нулем. */
import type { BikeType } from '../data/repo.ts';

const MONTHS = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
const MONTHS_OF = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
export const BIKE_TYPES: { type: BikeType; name: string }[] = [
  { type: 'road', name: 'Шосейник' },
  { type: 'gravel', name: 'Гравійник' },
  { type: 'mtb', name: 'Гірський' },
  { type: 'city', name: 'Міський' },
];

const two = (n: number) => String(n).padStart(2, '0');
export const km = (m: number) => (m / 1000).toFixed(1).replace('.', ',');
export const kmh = (mps: number) => (mps * 3.6).toFixed(1).replace('.', ',');
export const clock = (t: number) => `${new Date(t).getHours()}:${two(new Date(t).getMinutes())}`;
export function timer(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
export function duration(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return `${Math.max(0, Math.floor(ms / 1000))} с`;
  return min < 60 ? `${min} хв` : `${Math.floor(min / 60)} год ${min % 60} хв`;
}
export const day = (t: number) => `${new Date(t).getDate()} ${MONTHS_OF[new Date(t).getMonth()]}`;
export const month = (t: number) => {
  const d = new Date(t);
  const name = MONTHS[d.getMonth()];
  return `${name[0].toUpperCase()}${name.slice(1)} ${d.getFullYear()}`;
};
export function rideWord(n: number): string {
  const tail = n % 100 > 10 && n % 100 < 20 ? 0 : n % 10;
  return tail === 1 ? 'поїздка' : tail >= 2 && tail <= 4 ? 'поїздки' : 'поїздок';
}
/** Місце ще не визначаємо, тому назва за часом дня. */
export function rideTitle(r: { name: string | null; startedAt: number }): string {
  if (r.name) return r.name;
  const h = new Date(r.startedAt).getHours();
  return h >= 5 && h < 11 ? 'Ранкова поїздка' : h >= 11 && h < 17 ? 'Денна поїздка' : h >= 17 && h < 22 ? 'Вечірня поїздка' : 'Нічна поїздка';
}
