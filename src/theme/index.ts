/**
 * Єдине місце для кольорів, шрифту й розмірів. Значення з RESEARCH.md 19: це ПРОПОЗИЦІЯ, Роман її ще не затвердив.
 * Змінити вигляд = змінити цей файл.
 */
import type { TextStyle } from 'react-native';

export const colors = {
  bg: '#F6F1E7',
  card: '#FFFDF8',
  text: '#2F3B37',
  text2: '#626B66',
  main: '#24524A',
  onMain: '#FFFFFF',
  quiet: '#E9E2D3',
  line: '#E3DBCB',
  danger: '#A23B2A',
} as const;

const rounded = (fontSize: number, fontWeight: TextStyle['fontWeight']): TextStyle => ({
  fontFamily: 'ui-rounded', fontSize, fontWeight, fontVariant: ['tabular-nums'], color: colors.text,
});
export const type = {
  hero: rounded(104, '700'),
  number: rounded(34, '700'),
  title: rounded(28, '700'),
  heading: rounded(20, '700'),
  body: { fontSize: 17, color: colors.text } satisfies TextStyle,
  strong: { fontSize: 17, fontWeight: '600', color: colors.text } satisfies TextStyle,
  small: { fontSize: 15, color: colors.text2 } satisfies TextStyle,
} as const;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, page: 20 } as const;
export const radius = { card: 24, button: 24 } as const;
