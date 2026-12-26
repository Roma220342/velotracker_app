import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, Row, Stat, TextButton } from '@/components/ui';
import { day, km, rideWord } from '@/core/format';
import type { Part, Repo } from '@/data/repo';
import { useData, write } from '@/data/store';
import { space, type } from '@/theme';

function partDetail(p: Part): string {
  if (p.sinceServiceM === null) return 'Пробіг невідомий до першого ТО';
  const from = p.lastServiceAt === null ? 'після встановлення' : `після ТО ${day(p.lastServiceAt)}`;
  return `${km(p.sinceServiceM)} км ${from}`;
}

export default function BikeDetails() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bike, parts } = useData((r: Repo) => ({ bike: r.bikes().find((b) => b.id === id), parts: r.parts(id) }));
  const [undo, setUndo] = useState<{ service: string; part: string } | null>(null);
  if (!bike) return null;

  const service = (p: Part) => setUndo({ service: write((r) => r.service(p.id, Date.now())), part: p.name });
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
      <Stack.Screen options={{ title: bike.name }} />
      <View style={styles.stats}>
        <Stat value={km(bike.recordedM)} unit="км" label={`Записано з ${day(bike.createdAt)}`} />
        <Stat value={String(bike.rides)} label={rideWord(bike.rides)} />
      </View>
      <Card>
        <Text accessibilityRole="header" style={type.heading}>Деталі й ТО</Text>
        {parts.map((p) => (
          <Row key={p.id} title={p.name} detail={partDetail(p)} right={<TextButton label="Обслужено" onPress={() => service(p)} />} />
        ))}
        <TextButton label="Додати деталь" onPress={() => router.push({ pathname: '/part/new', params: { bikeId: id } })} />
      </Card>
      {undo ? (
        <Card>
          <Row title={`Записано ТО: ${undo.part}`} right={<TextButton label="Скасувати" onPress={() => { write((r) => r.undoService(undo.service)); setUndo(null); }} />} />
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: space.page, gap: space.xl },
  stats: { flexDirection: 'row', gap: space.l },
});
