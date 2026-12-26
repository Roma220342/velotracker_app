import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, MainButton, Row } from '@/components/ui';
import { day, km } from '@/core/format';
import type { Repo } from '@/data/repo';
import { useData } from '@/data/store';
import { colors, space, type } from '@/theme';

const read = (r: Repo) => r.bikes();

export default function GarageScreen() {
  const router = useRouter();
  const bikes = useData(read);
  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <Text accessibilityRole="header" style={type.title}>Гараж</Text>
        {bikes.map((b) => (
          <Card key={b.id}>
            <Row title={b.name} detail={`Записано ${km(b.recordedM)} км з ${day(b.createdAt)}`} onPress={() => router.push({ pathname: '/bike/[id]', params: { id: b.id } })} />
          </Card>
        ))}
        <MainButton quiet={bikes.length > 0} label="Додати велосипед" onPress={() => router.push('/bike/new')} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  page: { padding: space.page, gap: space.l },
});
