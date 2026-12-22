import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { AtkinsonHyperlegible_700Bold } from '@expo-google-fonts/atkinson-hyperlegible/700Bold';
import { useFonts } from 'expo-font';
import * as SystemUI from 'expo-system-ui';
import React, { Suspense, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { migrate } from '../data/db';
import { ImportProvider } from '../state/imports';
import { SettingsProvider, useSettings } from '../state/settings';
import { Loading, palettes, ThemeProvider, useColors } from '../ui/kit';

export default function RootLayout() {
  return (
    <Suspense fallback={<Loading />}>
      <SQLiteProvider databaseName="examprep.db" onInit={migrate} useSuspense>
        <SettingsProvider>
          <Themed>
            <ImportProvider>
              <AppStack />
            </ImportProvider>
          </Themed>
        </SettingsProvider>
      </SQLiteProvider>
    </Suspense>
  );
}

/** Follows the phone's light or dark mode, unless a theme is chosen in Settings. */
function Themed({ children }: { children: React.ReactNode }) {
  // The name's font, chosen so I and l look different. Text falls back to the system font while it loads.
  useFonts({ AtkinsonHyperlegible_700Bold });
  const system = useColorScheme();
  const { settings } = useSettings();
  const scheme = settings.theme === 'system' ? (system === 'dark' ? 'dark' : 'light') : settings.theme;
  const colors = palettes[scheme];
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.bg).catch(() => undefined);
  }, [colors]);
  return (
    <ThemeProvider value={colors}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {children}
    </ThemeProvider>
  );
}

function AppStack() {
  const colors = useColors();
  return (
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerShadowVisible: false,
            headerTintColor: colors.text,
            headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="index" options={{ title: 'Ilakku' }} />
          <Stack.Screen name="workspace/new" options={{ title: 'New workspace', presentation: 'modal' }} />
          <Stack.Screen name="workspace/[id]/index" options={{ title: '' }} />
          <Stack.Screen name="workspace/[id]/import" options={{ title: 'Add a file', presentation: 'modal' }} />
          <Stack.Screen name="workspace/[id]/match" options={{ title: 'Add answers' }} />
          <Stack.Screen name="workspace/[id]/writing" options={{ title: 'Answer writing' }} />
          <Stack.Screen name="document/[id]/index" options={{ title: '' }} />
          <Stack.Screen name="document/[id]/read" options={{ title: '' }} />
          <Stack.Screen name="document/[id]/quiz" options={{ title: 'Make a quiz' }} />
          <Stack.Screen name="question/[id]/index" options={{ title: 'Question' }} />
          <Stack.Screen name="question/[id]/edit" options={{ title: 'Edit question', presentation: 'modal' }} />
          <Stack.Screen name="writing/[id]" options={{ title: 'Your answer' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="workspace/[id]/practice" options={{ title: 'Start practice' }} />
          <Stack.Screen name="workspace/[id]/profile/[profileId]" options={{ title: 'Exam pattern' }} />
          <Stack.Screen name="session/[id]/index" options={{ title: 'Test', gestureEnabled: false }} />
          <Stack.Screen name="session/[id]/result" options={{ title: 'Result' }} />
        </Stack>
  );
}
