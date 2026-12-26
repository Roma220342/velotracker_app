import { useRouter } from 'expo-router';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { Pressable, Text } from 'react-native';

import { useNow } from '@/components/use-now';
import { timer } from '@/core/format';
import { movingMs } from '@/core/recorder';
import type { Repo } from '@/data/repo';
import { useData } from '@/data/store';
import { colors, type } from '@/theme';

const readActive = (r: Repo) => r.active();

/** Карта й пошук зʼявляться, коли працюватимуть (рішення 22.12). */
export default function TabsLayout() {
  const active = useData(readActive);
  return (
    <NativeTabs tintColor={colors.main}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Поїздка</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="bicycle" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="journal">
        <NativeTabs.Trigger.Label>Журнал</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="book.fill" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="garage">
        <NativeTabs.Trigger.Label>Гараж</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="wrench.and.screwdriver.fill" />
      </NativeTabs.Trigger>
      {active ? (
        <NativeTabs.BottomAccessory>
          <RecordingStrip />
        </NativeTabs.BottomAccessory>
      ) : null}
    </NativeTabs>
  );
}

/** Смужка згорнутого запису над вкладками (iOS 26+). На старших iOS його показує «Поїздка». */
function RecordingStrip() {
  const router = useRouter();
  const active = useData(readActive, true);
  const now = useNow(active !== null);
  if (!active) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push('/recording')} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Text maxFontSizeMultiplier={1.4} style={type.strong}>
        {active.state.phase === 'paused' ? 'Пауза · Продовжити' : `Йде запис · ${timer(movingMs(active.state, now))}`}
      </Text>
    </Pressable>
  );
}
