import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, MainButton, Row, Stat, TextButton } from '@/components/ui';
import { clock, day, duration, km, kmh, rideTitle } from '@/core/format';
import type { Repo } from '@/data/repo';
import { useData, write } from '@/data/store';
import { reopenRide } from '@/recording/recording';
import { space, type } from '@/theme';

/** Підсумок одразу після фінішу (`done`) і деталі з Журналу: один запис, один екран. */
export default function RideDetails() {
  const router = useRouter();
  const { id, done } = useLocalSearchParams<{ id: string; done?: string }>();
  const { ride, bikes } = useData((r: Repo) => ({ ride: r.ride(id), bikes: r.bikes() }));
  if (!ride) return null;

  const leave = () => router.dismissTo(done ? '/' : '/journal');
  // Набір висоти, коли він помітний, інакше середня швидкість (RESEARCH.md 12).
  const hilly = ride.climbM !== null && ride.climbM >= 100;
  const average = ride.distanceM && ride.movingMs ? ride.distanceM / (ride.movingMs / 1000) : null;

  const chooseBike = () => {
    if (!bikes.length) return router.push('/bike/new');
    Alert.alert('Велосипед', undefined, [
      ...bikes.map((b) => ({ text: b.name, onPress: () => write((r) => r.setRideBike(id, b.id)) })),
      { text: 'Скасувати', style: 'cancel' as const },
    ]);
  };
  const remove = () =>
    Alert.alert('Видалити поїздку?', ride.bikeName && ride.distanceM ? `Пробіг «${ride.bikeName}» зменшиться на ${km(ride.distanceM)} км. Повернути поїздку не вийде.` : 'Повернути її не вийде.', [
      { text: 'Скасувати', style: 'cancel' },
      { text: 'Видалити', style: 'destructive', onPress: () => { leave(); write((r) => r.deleteRide(id)); } },
    ]);
  const rename = () => Alert.prompt('Назва поїздки', undefined, (name) => write((r) => r.renameRide(id, name)), 'plain-text', ride.name ?? '');
  const goOn = async () => {
    if (await reopenRide(id)) router.replace('/recording');
    else Alert.alert('Уже йде інший запис', 'Спершу заверши його.');
  };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: done ? 'Збережено на iPhone' : '' }} />
      <View>
        <Text style={type.title}>{rideTitle(ride)}</Text>
        <Text style={type.small}>
          {day(ride.startedAt)}, {clock(ride.startedAt)}{ride.endedAt ? `–${clock(ride.endedAt)}` : ''}
        </Text>
      </View>
      <View style={styles.stats}>
        <Stat value={ride.distanceM === null ? 'Невідомо' : km(ride.distanceM)} unit={ride.distanceM === null ? undefined : 'км'} label="Дистанція" />
        <Stat value={ride.movingMs === null ? 'Невідомо' : duration(ride.movingMs)} label={ride.distanceM === null ? 'Тривалість' : 'У русі'} />
      </View>
      {hilly || average ? (
        <View style={styles.stats}>
          {hilly ? <Stat value={String(Math.round(ride.climbM!))} unit="м" label="Набір висоти" /> : null}
          {average ? <Stat value={kmh(average)} unit="км/год" label="Середня швидкість" /> : null}
        </View>
      ) : null}
      {ride.gapMs > 0 ? <Text style={type.small}>GPS зникав на {duration(ride.gapMs)}. Цей відрізок у дистанцію не входить.</Text> : null}
      {ride.auto === 1 ? <Text style={type.small}>Збережено автоматично після 40 хв стоянки.</Text> : null}
      {ride.auto === 2 && ride.endedAt ? <Text style={type.small}>Запис перервався о {clock(ride.endedAt)}. Збережено все до цього моменту.</Text> : null}
      <Card>
        <Row title={ride.bikeName ?? 'Без велосипеда'} detail={ride.bikeName ? 'Змінити велосипед' : 'Додати до велосипеда'} onPress={chooseBike} />
      </Card>
      {done ? <MainButton label="Готово" onPress={leave} /> : null}
      <View>
        {done ? <TextButton label="Продовжити поїздку" onPress={goOn} /> : null}
        <TextButton label="Змінити назву" onPress={rename} />
        <TextButton danger label="Видалити поїздку" onPress={remove} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: space.page, gap: space.xl },
  stats: { flexDirection: 'row', gap: space.l },
});
