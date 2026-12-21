import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import React, { Suspense } from 'react';
import { migrate } from '../data/db';
import { ImportProvider } from '../state/imports';
import { SettingsProvider } from '../state/settings';
import { colors, Loading } from '../ui/kit';

export default function RootLayout() {
  return (
    <Suspense fallback={<Loading />}>
      <SQLiteProvider databaseName="examprep.db" onInit={migrate} useSuspense>
        <StatusBar style="dark" />
        <SettingsProvider>
        <ImportProvider>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerShadowVisible: false,
            headerTintColor: colors.text,
            headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="index" options={{ title: 'Exam Prep' }} />
          <Stack.Screen name="workspace/new" options={{ title: 'New workspace', presentation: 'modal' }} />
          <Stack.Screen name="workspace/[id]/(tabs)" options={{ title: '' }} />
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
        </ImportProvider>
        </SettingsProvider>
      </SQLiteProvider>
    </Suspense>
  );
}
