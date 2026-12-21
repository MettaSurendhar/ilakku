import { router, Stack, Tabs, useLocalSearchParams } from 'expo-router';
import React from 'react';
import type { ColorValue } from 'react-native';
import { useWorkspace, WorkspaceProvider } from '../../../../state/workspace';
import { Icon, IconButton, Loading, type IconName, useColors } from '../../../../ui/kit';

const tab = (title: string, icon: IconName, active: IconName) => ({
  title,
  tabBarIcon: ({ color, focused }: { color: ColorValue; focused: boolean }) => <Icon name={focused ? active : icon} size={24} color={color} />,
});

export default function WorkspaceTabs() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <WorkspaceProvider id={id} fallback={<Loading />}>
      <Header />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
          tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
          sceneStyle: { backgroundColor: colors.bg },
        }}
      >
        <Tabs.Screen name="index" options={tab('Practise', 'pencil-outline', 'pencil')} />
        <Tabs.Screen name="library" options={tab('Library', 'library-outline', 'library')} />
        <Tabs.Screen name="questions" options={tab('Questions', 'list-outline', 'list')} />
        <Tabs.Screen name="progress" options={tab('Progress', 'stats-chart-outline', 'stats-chart')} />
      </Tabs>
    </WorkspaceProvider>
  );
}

function Header() {
  const { ws } = useWorkspace();
  return (
    <Stack.Screen
      options={{ title: ws.name, headerRight: () => <IconButton name="settings-outline" label="Settings" onPress={() => router.push({ pathname: '/settings', params: { workspace: ws.id } })} /> }}
    />
  );
}
