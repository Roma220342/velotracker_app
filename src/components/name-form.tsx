import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { MainButton } from '@/components/ui';
import { colors, space, type } from '@/theme';

export function NameForm({ options, label, name, onName, onSave, children }: {
  options: { label: string; selected: boolean; onPress: () => void }[];
  label: string; name: string; onName: (v: string) => void; onSave: () => void; children?: ReactNode;
}) {
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
      <View style={styles.options}>
        {options.map((o) => (
          <Pressable key={o.label} accessibilityRole="button" accessibilityState={{ selected: o.selected }} onPress={o.onPress}
            style={[styles.option, { backgroundColor: o.selected ? colors.main : colors.quiet }]}>
            <Text style={[type.strong, { color: o.selected ? colors.onMain : colors.text }]}>{o.label}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={colors.text2} value={name} onChangeText={onName} returnKeyType="done" style={[type.body, styles.input]} />
      {children}
      <MainButton label="Зберегти" disabled={!name.trim()} onPress={onSave} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: space.page, gap: space.xl },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  option: { minHeight: 48, borderRadius: 16, borderCurve: 'continuous', justifyContent: 'center', paddingHorizontal: space.l },
  input: { minHeight: 56, borderRadius: 16, borderCurve: 'continuous', backgroundColor: colors.card, paddingHorizontal: space.l },
});
