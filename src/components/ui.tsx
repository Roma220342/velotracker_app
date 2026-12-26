import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, space, type } from '@/theme';

export function Icon({ name, size = 22, color = colors.text }: { name: SFSymbol; size?: number; color?: string }) {
  return <SymbolView name={name} size={size} tintColor={color} />;
}

/** Головна кнопка: наша, не системна, за зразком Bridge. */
export function MainButton({ label, onPress, quiet, disabled, style }: {
  label: string; onPress: () => void; quiet?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        onPress();
      }}
      style={({ pressed }) => [styles.button, { backgroundColor: quiet ? colors.quiet : colors.main, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 }, style]}
    >
      <Text maxFontSizeMultiplier={1.4} style={[type.heading, styles.center, { color: quiet ? colors.text : colors.onMain }]}>{label}</Text>
    </Pressable>
  );
}

export function TextButton({ label, onPress, danger }: { label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.textButton, { opacity: pressed ? 0.5 : 1 }]}>
      <Text style={[type.strong, styles.center, { color: danger ? colors.danger : colors.main }]}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Row({ title, detail, onPress, right }: { title: string; detail?: string; onPress?: () => void; right?: ReactNode }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={styles.grow}>
        <Text style={type.strong}>{title}</Text>
        {detail ? <Text style={type.small}>{detail}</Text> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron.right" size={14} color={colors.text2} /> : null)}
    </Pressable>
  );
}

export function Stat({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value} ${unit ?? ''}`} style={styles.grow}>
      <Text adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={1.4} style={type.number}>
        {value}
        {unit ? <Text style={type.small}> {unit}</Text> : null}
      </Text>
      <Text style={type.small}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 64, borderRadius: radius.button, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.l },
  textButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.m },
  card: { backgroundColor: colors.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, gap: space.m },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.m },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
});
