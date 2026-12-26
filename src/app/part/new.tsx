import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { NameForm } from '@/components/name-form';
import { write } from '@/data/store';
import { colors, space, type } from '@/theme';

const COMMON = ['Ланцюг', 'Касета', 'Гальмівні колодки', 'Покришки', 'Вилка', 'Амортизатор'];

export default function NewPart() {
  const router = useRouter();
  const { bikeId } = useLocalSearchParams<{ bikeId: string }>();
  const [name, setName] = useState('');
  const [fresh, setFresh] = useState(false);
  const save = () => {
    const now = Date.now();
    write((r) => r.addPart(bikeId, name, fresh ? now : null, now));
    router.back();
  };
  return (
    <NameForm options={COMMON.map((c) => ({ label: c, selected: c === name, onPress: () => setName(c) }))} label="Назва деталі" name={name} onName={setName} onSave={save}>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text style={type.strong}>Щойно встановлена</Text>
          <Text style={type.small}>Якщо ні, пробіг буде невідомий до першого ТО</Text>
        </View>
        <Switch accessibilityLabel="Щойно встановлена" value={fresh} onValueChange={setFresh} trackColor={{ true: colors.main }} />
      </View>
    </NameForm>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: space.m }, grow: { flex: 1 } });
