import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import React, { Suspense, useEffect, useState } from 'react';
import { useColorScheme, View } from 'react-native';
import { migrate } from '../data/db';
import { ImportProvider } from '../state/imports';
import { SettingsProvider, useSettings } from '../state/settings';
import { AlertHost } from '../ui/alert';
import { Loading, ThemeProvider, useColors } from '../ui/kit';
import { OneTab } from '../ui/OneTab';
import { Splash } from '../ui/Splash';
import { TourProvider } from '../ui/Tour';
import { UpdatePrompt } from '../ui/UpdatePrompt';
import { FONT_FAMILIES, paletteFor } from '../ui/themes';

// The phone's own splash stays until the app's splash covers the screen (src/ui/Splash.tsx).
SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [splash, setSplash] = useState(true);
  return (
    <View style={{ flex: 1 }}>
      <OneTab>
        <Suspense fallback={<Loading kind="plain" />}>
          <SQLiteProvider databaseName="examprep.db" onInit={migrate} useSuspense>
            <SettingsProvider>
              <Themed>
                <ImportProvider>
                  <TourProvider>
                    <AppStack />
                    <UpdatePrompt />
                    <AlertHost />
                  </TourProvider>
                </ImportProvider>
              </Themed>
            </SettingsProvider>
          </SQLiteProvider>
        </Suspense>
      </OneTab>
      {splash && <Splash onFinish={() => setSplash(false)} />}
    </View>
  );
}

/** Follows the phone's light or dark mode, unless a mode is chosen in Settings, in the chosen theme. */
function Themed({ children }: { children: React.ReactNode }) {
  // Every theme's fonts, each one family with a regular and a bold face so fontWeight picks the face.
  const [fontsLoaded, fontError] = useFonts(FONT_FAMILIES);
  const system = useColorScheme();
  const { settings } = useSettings();
  const scheme = settings.theme === 'system' ? (system === 'dark' ? 'dark' : 'light') : settings.theme;
  const colors = paletteFor(settings.look, scheme === 'dark');
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.bg).catch(() => undefined);
  }, [colors]);
  if (fontError) console.warn('Could not load the app font', fontError);
  return (
    <ThemeProvider value={colors}>
      <StatusBar style={colors.dark ? 'light' : 'dark'} />
      {fontsLoaded || fontError ? children : <Loading kind="plain" />}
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
            headerTitleStyle: { fontFamily: colors.fontDisplay, fontWeight: '700' },
            headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="index" options={{ title: 'Ilakku' }} />
          <Stack.Screen name="workspace/new" options={{ title: 'New exam', presentation: 'modal' }} />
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
          <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
          <Stack.Screen name="workspace/[id]/practice" options={{ title: 'Start practice' }} />
          <Stack.Screen name="workspace/[id]/achievements" options={{ title: '' }} />
          <Stack.Screen name="workspace/[id]/profile/[profileId]" options={{ title: 'Exam pattern' }} />
          <Stack.Screen name="session/[id]/index" options={{ title: 'Test', gestureEnabled: false }} />
          <Stack.Screen name="session/[id]/result" options={{ title: 'Result' }} />
        </Stack>
  );
}
