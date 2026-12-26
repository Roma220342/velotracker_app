import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RideRow } from '@/components/ride-row';
import { Card, Icon, MainButton, TextButton } from '@/components/ui';
import { km } from '@/core/format';
import type { Repo } from '@/data/repo';
import { useData, write } from '@/data/store';
import { startRide, startTimeOnly } from '@/recording/recording';
import { colors, space, type } from '@/theme';

const read = (r: Repo) => ({ bikes: r.bikes(), selected: r.selectedBikeId(), last: r.lastRide(), active: r.active() });

export default function RideScreen() {
  const router = useRouter();
  const { bikes, selected, last, active } = useData(read);
  const starting = useRef(false);
  const index = Math.max(0, bikes.findIndex((b) => b.id === selected));
  const bike = bikes.at(index);

  const start = async () => {
    if (starting.current) return;
    starting.current = true;
    try {
      const result = await startRide(bike?.id ?? null);
      if (result === 'denied') {
        Alert.alert('Маршрут недоступний', 'Без геопозиції можна записати лише час. Дистанція залишиться невідомою.', [
          { text: 'Відкрити налаштування', onPress: () => void Linking.openSettings() },
          { text: 'Записати лише час', onPress: () => { startTimeOnly(bike?.id ?? null); router.push('/recording'); } },
          { text: 'Скасувати', style: 'cancel' },
        ]);
        return;
      }
      router.push('/recording');
      if (result === 'gps-failed') Alert.alert('GPS не запустився', 'Час іде, але маршрут поки не пишеться. Перевір, чи увімкнено геолокацію.');
    } finally {
      starting.current = false;
    }
  };
  const turn = (by: number) => write((r) => r.selectBike(bikes[(index + by + bikes.length) % bikes.length].id));

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.bike}>
          <Icon name="bicycle" size={120} color={colors.main} />
          {bike ? (
            <View style={styles.names}>
              {bikes.length > 1 ? <Turn label="Попередній велосипед" icon="chevron.left" onPress={() => turn(-1)} /> : null}
              <View style={styles.name}>
                <Text style={[type.title, styles.center]}>{bike.name}</Text>
                <Text style={type.small}>
                  {bikes.length > 1 ? `${index + 1} із ${bikes.length} · ` : ''}записано {km(bike.recordedM)} км
                </Text>
              </View>
              {bikes.length > 1 ? <Turn label="Наступний велосипед" icon="chevron.right" onPress={() => turn(1)} /> : null}
            </View>
          ) : (
            <View style={styles.name}>
              <Text style={[type.small, styles.center]}>Велосипед можна додати після поїздки</Text>
              <TextButton label="Додати велосипед" onPress={() => router.push('/bike/new')} />
            </View>
          )}
        </View>

        <MainButton label={active ? 'Повернутися до запису' : 'Почати'} onPress={active ? () => router.push('/recording') : start} />

        {last ? (
          <Card>
            <RideRow ride={last} />
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Turn({ icon, label, onPress }: { icon: 'chevron.left' | 'chevron.right'; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.turn}>
      <Icon name={icon} color={colors.text2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  page: { flexGrow: 1, padding: space.page, gap: space.xl },
  bike: { flexGrow: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center', gap: space.xl },
  names: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1, alignItems: 'center', gap: space.xs },
  center: { textAlign: 'center' },
  turn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
