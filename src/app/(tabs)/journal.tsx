import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RideRow } from '@/components/ride-row';
import { Card, Icon, MainButton, Row } from '@/components/ui';
import { km, month, rideWord } from '@/core/format';
import { buildJournal, type JournalItem } from '@/core/journal';
import type { Repo } from '@/data/repo';
import { useData } from '@/data/store';
import { colors, space, type } from '@/theme';

const read = (r: Repo) => buildJournal(r.rides());

export default function JournalScreen() {
  const router = useRouter();
  const months = useData(read);
  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <Text accessibilityRole="header" style={type.title}>Журнал</Text>
        {months.length === 0 ? (
          <View style={styles.empty}>
            <Text style={[type.body, styles.center]}>Тут будуть твої поїздки</Text>
            <MainButton label="До поїздки" onPress={() => router.navigate('/')} />
          </View>
        ) : null}
        {months.map((m) => (
          <View key={m.key} style={styles.month}>
            <View>
              <Text accessibilityRole="header" style={type.heading}>{month(m.at)}</Text>
              <Text style={type.small}>{m.count} {rideWord(m.count)} · {km(m.distanceM)} км</Text>
            </View>
            {m.items.map((i) => <Item key={i.kind === 'ride' ? i.ride.id : i.key} item={i} />)}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function Item({ item }: { item: JournalItem }) {
  const [open, setOpen] = useState(false);
  if (item.kind === 'ride') return <Card><RideRow ride={item.ride} /></Card>;
  return (
    <Card>
      <Row
        title="Щоденні"
        detail={`${item.rides.length} ${rideWord(item.rides.length)} · ${km(item.distanceM)} км`}
        onPress={() => setOpen(!open)}
        right={<Icon name={open ? 'chevron.up' : 'chevron.down'} size={14} color={colors.text2} />}
      />
      {open ? item.rides.map((r) => <RideRow key={r.id} ride={r} />) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  page: { padding: space.page, gap: space.xl },
  month: { gap: space.m },
  empty: { paddingTop: 120, gap: space.xl },
  center: { textAlign: 'center' },
});
