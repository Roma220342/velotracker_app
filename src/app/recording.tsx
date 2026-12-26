import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, MainButton, Stat, TextButton } from '@/components/ui';
import { useNow } from '@/components/use-now';
import { clock, km, kmh, timer } from '@/core/format';
import { metrics, movingMs, RULES, shouldAsk, type RecorderState } from '@/core/recorder';
import type { Repo } from '@/data/repo';
import { useData, write } from '@/data/store';
import { checkClock, finishRide } from '@/recording/recording';
import { colors, space, type } from '@/theme';

const read = (r: Repo) => r.active();

function status(s: RecorderState, now: number): string {
  if (s.phase === 'paused') return s.mode === 'gps' ? 'Пауза · запис відновиться, коли поїдеш' : 'Пауза';
  if (s.mode === 'time') return 'Записуємо лише час';
  if (!s.last) return 'Час іде · шукаємо GPS';
  if (now - s.last.t > RULES.gapAfterMs) return `Сигнал втрачено о ${clock(s.last.t)}`;
  return s.stoppedAt ? `Стоїмо з ${clock(s.stoppedAt)}` : 'GPS є';
}

export default function RecordingScreen() {
  const router = useRouter();
  const active = useData(read, true);
  const now = useNow(active !== null);
  const id = useRef(active?.id);

  useEffect(() => void checkClock(), [now]);
  // Поїздка збереглась сама або її вже завершено: показуємо підсумок того самого запису.
  useEffect(() => {
    if (active) id.current = active.id;
    else if (id.current) router.replace({ pathname: '/ride/[id]', params: { id: id.current, done: '1' } });
    else router.back();
  }, [active, router]);

  if (!active) return <View style={styles.screen} />;
  const s = active.state;
  const m = metrics(s, now);
  const paused = s.phase === 'paused';
  const fresh = s.last !== null && now - s.last.t < 5000;
  const speed = paused || s.stoppedAt ? 0 : fresh ? s.last!.speed : null;
  const time = s.mode === 'gps' && !s.points ? now - active.startedAt : movingMs(s, now);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <Text accessibilityLiveRegion="polite" style={[type.strong, styles.center]}>{status(s, now)}</Text>
        <Text style={type.small}>{active.bikeName ?? 'Без велосипеда'}</Text>
      </View>

      {s.mode === 'gps' ? (
        <View accessible accessibilityLabel={`Швидкість: ${speed === null ? 'невідома' : `${kmh(speed)} кілометрів на годину`}`} style={styles.speed}>
          <Text adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.2} style={type.hero}>{speed === null ? '–' : kmh(speed)}</Text>
          <Text style={type.body}>км/год</Text>
        </View>
      ) : <View style={styles.speed} />}

      <View style={styles.stats}>
        {s.mode === 'gps' ? <Stat value={m.distanceM === null ? '–' : km(m.distanceM)} unit="км" label="Дистанція" /> : null}
        <Stat value={timer(time)} label={s.mode === 'gps' ? 'Час у русі' : 'Тривалість'} />
      </View>

      {shouldAsk(s, now) ? (
        <Card>
          <Text style={type.strong}>Стоїш із {clock(s.stoppedAt ?? s.pausedAt ?? now)}. Завершити поїздку?</Text>
          <TextButton label="Ще їду" onPress={() => write((r) => r.stillRiding(Date.now()))} />
        </Card>
      ) : null}

      <View style={styles.actions}>
        {paused || shouldAsk(s, now) ? <MainButton quiet label="Завершити" onPress={() => void finishRide()} /> : null}
        <MainButton label={paused ? 'Продовжити' : 'Пауза'} onPress={() => write((r) => (paused ? r.resume(Date.now()) : r.pause(Date.now())))} />
        <TextButton label="Згорнути" onPress={() => router.back()} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.page, gap: space.l },
  top: { alignItems: 'center', gap: space.xs, paddingTop: space.l },
  speed: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: space.l },
  actions: { gap: space.m },
  center: { textAlign: 'center' },
});
