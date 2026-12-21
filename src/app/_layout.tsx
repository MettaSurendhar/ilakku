import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import React, { Suspense } from 'react';
import { migrate } from '../data/db';
import { colors, Loading } from '../ui/kit';

export default function RootLayout() {
  return (
    <Suspense fallback={<Loading />}>
      <SQLiteProvider databaseName="examprep.db" onInit={migrate} useSuspense>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.bg },
            headerShadowVisible: false,
            headerTintColor: colors.text,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="index" options={{ title: 'Workspaces' }} />
          <Stack.Screen name="workspace/new" options={{ title: 'New workspace', presentation: 'modal' }} />
          <Stack.Screen name="workspace/[id]/index" options={{ title: 'Workspace' }} />
          <Stack.Screen name="workspace/[id]/practice" options={{ title: 'Start practice' }} />
          <Stack.Screen name="workspace/[id]/profile/[profileId]" options={{ title: 'Exam pattern' }} />
          <Stack.Screen name="session/[id]/index" options={{ title: 'Test', gestureEnabled: false }} />
          <Stack.Screen name="session/[id]/result" options={{ title: 'Result' }} />
        </Stack>
      </SQLiteProvider>
    </Suspense>
  );
}
