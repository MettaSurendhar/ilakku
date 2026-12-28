import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import PagerView from '../../../ui/Pager';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabContext, type TabName } from '../../../state/tabs';
import { useWorkspace, WorkspaceProvider } from '../../../state/workspace';
import { Icon, IconButton, type IconName, Loading, makeStyles, Text, useColors } from '../../../ui/kit';
import Library from '../../../ui/tabs/Library';
import Practise from '../../../ui/tabs/Practise';
import Progress from '../../../ui/tabs/Progress';
import Questions from '../../../ui/tabs/Questions';
import { track } from '../../../data/usage';
import { useSettings } from '../../../state/settings';
import { ACHIEVEMENTS_TITLE } from '../../../ui/Personality';
import { Tour, type TourStep, useTourTarget } from '../../../ui/Tour';
import { HAS_SERVER } from '../../../features';

const TABS: { name: TabName; title: string; icon: IconName; active: IconName; Page: () => React.ReactElement }[] = [
  { name: 'practise', title: 'Practise', icon: 'pencil-outline', active: 'pencil', Page: Practise },
  { name: 'library', title: 'Library', icon: 'library-outline', active: 'library', Page: Library },
  { name: 'questions', title: 'Questions', icon: 'list-outline', active: 'list', Page: Questions },
  { name: 'progress', title: 'Progress', icon: 'stats-chart-outline', active: 'stats-chart', Page: Progress },
];

/** The workspace: four pages you can swipe between, or reach from the bar at the bottom. */
export default function WorkspaceScreen() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: TabName }>();
  return (
    <WorkspaceProvider id={id} fallback={<Loading />}>
      <Pages initial={Math.max(0, TABS.findIndex((t) => t.name === tab))} />
    </WorkspaceProvider>
  );
}

/** The first-time guide to an exam's four pages. The milestones keep the chosen theme's name for them. */
function guide(look: keyof typeof ACHIEVEMENTS_TITLE, library: boolean): TourStep[] {
  const steps = [
    { target: 'tab-practise', title: 'Practise', text: HAS_SERVER ? 'Quick quizzes, past papers, voice quizzes and full mock tests start here.' : 'Quick quizzes, past papers and full mock tests start here.' },
    { target: 'tab-library', title: 'Library', text: 'Add papers, answer keys and notes. Read them offline, or turn them into questions.' },
    { target: 'tab-questions', title: 'Questions', text: 'Every question in one place, with search and filters by subject.' },
    { target: 'tab-progress', title: 'Progress', text: `What you know now, your week, and your ${ACHIEVEMENTS_TITLE[look].toLowerCase()}.` },
  ];
  return steps.filter((s) => library || s.target !== 'tab-library');
}

function Pages({ initial }: { initial: number }) {
  const styles = useStyles();
  const { settings } = useSettings();
  const { ws, docs } = useWorkspace();
  // Files can't be added without the server, so the library shows only when a restored backup has some.
  const library = HAS_SERVER || docs.length > 0;
  const { bottom } = useSafeAreaInsets();
  const pager = useRef<PagerView>(null);
  const [page, setPage] = useState(initial);
  // Pages are built the first time they are shown, so opening a workspace stays quick.
  const [seen, setSeen] = useState(() => new Set([initial]));

  const show = useCallback((i: number) => {
    setPage(i);
    track('tab_opened', { tab: TABS[i].name });
    setSeen((s) => (s.has(i) ? s : new Set(s).add(i)));
  }, []);
  const go = useCallback(
    (name: TabName) => {
      const i = TABS.findIndex((t) => t.name === name);
      if (Platform.OS === 'web') show(i);
      else pager.current?.setPage(i);
    },
    [show],
  );
  // A link to another page of this workspace, such as "Back to the library".
  const [shownInitial, setShownInitial] = useState(initial);
  if (shownInitial !== initial) {
    setShownInitial(initial);
    setPage(initial);
    setSeen((s) => (s.has(initial) ? s : new Set(s).add(initial)));
  }
  useEffect(() => {
    if (Platform.OS !== 'web') pager.current?.setPageWithoutAnimation(initial);
    track('tab_opened', { tab: TABS[initial].name });
  }, [initial]);

  const pages = TABS.map(({ name, Page }, i) => (
    <View key={name} style={{ flex: 1 }} collapsable={false}>
      {seen.has(i) ? <Page /> : null}
    </View>
  ));

  return (
    <TabContext.Provider value={go}>
      <Stack.Screen
        options={{
          title: ws.name,
          headerRight: () => <IconButton name="settings-outline" label="Settings" onPress={() => router.push({ pathname: '/settings', params: { workspace: ws.id } })} />,
        }}
      />
      {Platform.OS === 'web' ? (
        <View style={{ flex: 1 }}>{pages[page]}</View>
      ) : (
        <PagerView ref={pager} style={{ flex: 1 }} initialPage={initial} onPageSelected={(e) => show(e.nativeEvent.position)}>
          {pages}
        </PagerView>
      )}
      <View style={[styles.bar, { paddingBottom: Math.max(bottom, 6) }]} accessibilityRole="tablist">
        {TABS.map((t, i) => (library || t.name !== 'library' ? <TabButton key={t.name} tab={t} on={i === page} onPress={() => go(t.name)} /> : null))}
      </View>
      <Tour name="exam" steps={guide(settings.look, library)} />
    </TabContext.Provider>
  );
}

function TabButton({ tab: t, on, onPress }: { tab: (typeof TABS)[number]; on: boolean; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const target = useTourTarget(`tab-${t.name}`);
  return (
    <Pressable
      ref={target}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={t.title}
      style={({ pressed }) => [styles.tab, pressed && { opacity: 0.6 }]}
    >
      {/* Always a background (transparent when off): on Android a colour added later can lose the rounded corners. */}
      <View style={[styles.pill, { backgroundColor: on ? colors.primarySoft : 'transparent' }]}>
        <Icon name={on ? t.active : t.icon} size={22} color={on ? colors.primary : colors.muted} />
      </View>
      <Text style={[styles.label, { color: on ? colors.primary : colors.muted }]}>{t.title}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  bar: { flexDirection: 'row', backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6 },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 48 },
  pill: { width: 56, height: 30, borderRadius: 15, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 12, fontWeight: '600' },
}));
