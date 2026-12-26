import { Stack, type NativeStackNavigationOptions } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { ensureGps } from '@/recording/recording';
import { colors } from '@/theme';

const sheet: NativeStackNavigationOptions = { presentation: 'formSheet', sheetGrabberVisible: true, sheetAllowedDetents: [0.65, 1], headerShown: true } satisfies NativeStackNavigationOptions;

export default function RootLayout() {
  useEffect(() => void ensureGps(), []);
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.main, headerTitleStyle: { color: colors.text }, headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.bg }, contentStyle: { backgroundColor: colors.bg }, headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="recording" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="ride/[id]" options={{ title: '' }} />
        <Stack.Screen name="bike/[id]" options={{ title: '' }} />
        <Stack.Screen name="bike/new" options={{ ...sheet, title: 'На чому їздиш?' }} />
        <Stack.Screen name="part/new" options={{ ...sheet, title: 'Нова деталь' }} />
      </Stack>
    </>
  );
}
