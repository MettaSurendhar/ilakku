import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, Switch, View } from 'react-native';
import { pickAndRestore, shareBackup } from '../data/backup';
import { deleteWorkspace, getWorkspace, listProfiles, type StoredProfile, type Workspace } from '../data/repo';
import { checkServer, serverUrl } from '../data/server';
import { profileTotals } from '../domain/profile';
import { listActiveDocs, type LibraryDoc } from '../data/library';
import { useImports } from '../state/imports';
import { useSettings } from '../state/settings';
import { Body, Button, Card, Chip, Field, H2, Icon, ListRow, Notice, ProgressBar, Row, RowGroup, Screen, SectionTitle, Text, useColors } from '../ui/kit';
import { THEMES } from '../ui/themes';
import { speak } from '../voice/speech';
import { track } from '../data/usage';
import { RELEASE, VERSION_NAME } from '../release';
import { checkForUpdates } from '../ui/UpdatePrompt';

const RATES = [
  { v: 0.8, label: 'Slow' },
  { v: 1, label: 'Normal' },
  { v: 1.2, label: 'Fast' },
  { v: 1.4, label: 'Faster' },
];

export default function SettingsScreen() {
  const { workspace } = useLocalSearchParams<{ workspace?: string }>();
  const db = useSQLiteContext();
  const { settings, update } = useSettings();
  const colors = useColors();
  const [ws, setWs] = useState<Workspace | null>(null);
  const [profiles, setProfiles] = useState<StoredProfile[]>([]);
  const [server, setServerState] = useState<{ ok: boolean; text: string } | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [url, setUrl] = useState(settings.serverUrl ?? '');
  const [token, setToken] = useState(settings.serverToken ?? '');
  const [busy, setBusy] = useState<'save' | 'restore' | null>(null);
  const [checking, setChecking] = useState(false);

  // Opens the update popup when there is something newer; otherwise says so.
  const checkUpdates = async () => {
    setChecking(true);
    const result = await checkForUpdates();
    setChecking(false);
    track('update_checked', { result });
    if (result === 'latest') Alert.alert('You’re up to date', `Ilakku ${VERSION_NAME} is the newest version.`);
    if (result === 'offline') Alert.alert('Couldn’t check for updates', 'Check your internet and try again. If the server was idle, it can take a minute to wake up.');
  };
  const { version, offline } = useImports();
  const [imports, setImports] = useState<LibraryDoc[]>([]);
  useEffect(() => {
    listActiveDocs(db).then(setImports);
  }, [db, version]);

  useEffect(() => {
    if (!workspace) return;
    getWorkspace(db, workspace).then(setWs);
    listProfiles(db, workspace).then(setProfiles);
  }, [db, workspace]);

  // Shows "Checking…" from the tap or the save that starts a check; the effect only asks the server.
  const probe = useCallback(() => {
    checkServer().then(
      (h) => setServerState({ ok: true, text: h.ai ? 'Connected' : 'Connected, but no Groq key: books only' }),
      (e) => setServerState({ ok: false, text: e.message }),
    );
  }, []);
  useEffect(probe, [probe, settings.serverUrl, settings.serverToken]);
  const test = () => {
    setServerState(null);
    probe();
  };

  const run = async (what: 'save' | 'restore') => {
    setBusy(what);
    try {
      if (what === 'save') {
        await shareBackup(db);
        track('backup_saved');
      } else {
        const n = await pickAndRestore(db);
        if (n) track('backup_restored', { workspaces: n });
        if (n !== null) Alert.alert(n ? 'Backup restored' : 'Nothing new to restore', n ? `${n} workspace${n === 1 ? '' : 's'} added.` : 'Every workspace in this backup is already on this phone.');
      }
    } catch (e) {
      Alert.alert(what === 'save' ? 'The backup could not be made' : 'The backup could not be restored', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const confirmDelete = () =>
    ws &&
    Alert.alert(`Delete “${ws.name}”?`, 'Its questions, files, tests and progress will be deleted. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteWorkspace(db, ws.id);
          router.dismissTo('/');
        },
      },
    ]);

  return (
    <Screen>
      {imports.length > 0 && (
        <>
          <SectionTitle title="Imports in progress" />
          <RowGroup>
            {imports.map((d) => (
              <ListRow
                key={d.id}
                icon={d.status === 'paused' ? 'pause-circle-outline' : 'cloud-upload-outline'}
                title={d.title}
                onPress={() => router.push(`/document/${d.id}`)}
                detail={
                  <View style={{ gap: 6 }}>
                    <Body muted>{offline ? 'Server offline' : d.status === 'paused' ? 'Paused: daily limit' : `${d.message ?? 'Reading'} · ${Math.round(d.progress * 100)}%`}</Body>
                    <ProgressBar value={d.progress} tone={d.status === 'paused' || offline ? 'warn' : 'primary'} label={`${d.title} import`} />
                  </View>
                }
              />
            ))}
          </RowGroup>
        </>
      )}
      {profiles.length > 0 && (
        <>
          <SectionTitle title="Exam pattern" />
          <RowGroup>
            {profiles.map((p) => {
              const t = profileTotals(p.profile);
              return (
                <ListRow
                  key={p.id}
                  icon="options-outline"
                  title={p.profile.paper}
                  detail={`${t.questions} questions, ${t.marks} marks, ${p.profile.duration_min} min${p.edited ? ' · edited' : ''}`}
                  onPress={() => router.push(`/workspace/${p.workspace_id}/profile/${p.id}`)}
                />
              );
            })}
          </RowGroup>
        </>
      )}

      <Card>
        <H2>Theme</H2>
        <ThemePicker />
        <H2>Light or dark</H2>
        <Row>
          {(['system', 'light', 'dark'] as const).map((t) => (
            <Chip key={t} label={{ system: 'Phone setting', light: 'Light', dark: 'Dark' }[t]} selected={settings.theme === t} onPress={() => update({ theme: t })} />
          ))}
        </Row>
        <ListRow
          icon="help-circle-outline"
          title="Show the guide again"
          onPress={() => {
            update({ toursDone: [] });
            router.dismissTo('/');
          }}
        />
      </Card>

      <Card>
        <H2>Reading voice</H2>
        <Row>
          {RATES.map((r) => (
            <Chip
              key={r.v}
              label={r.label}
              selected={settings.voiceRate === r.v}
              onPress={() => {
                update({ voiceRate: r.v });
                speak('This is how questions will sound.', { rate: r.v });
              }}
            />
          ))}
        </Row>
        <Body muted>No Tamil voice? Add one in the phone’s text-to-speech settings.</Body>
      </Card>

      <Card>
        <H2>Import and AI server</H2>
        <Notice tone={server ? (server.ok ? 'success' : 'warn') : 'neutral'}>{server?.text ?? 'Checking…'}</Notice>
        <Row>
          <Button title="Check again" kind="secondary" onPress={test} />
          <Button title={advanced ? 'Hide address' : 'Change address'} kind="ghost" onPress={() => setAdvanced(!advanced)} />
        </Row>
        {advanced && (
          <>
            <Field label="Server address" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder={serverUrl() ?? 'https://'} hint="Leave empty to use the computer running Expo." />
            <Field label="Access token" value={token} onChangeText={setToken} autoCapitalize="none" autoCorrect={false} secureTextEntry />
            <Button title="Save address" onPress={() => {
                setServerState(null);
                update({ serverUrl: url.trim() || null, serverToken: token.trim() || null });
              }} />
          </>
        )}
      </Card>

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <H2>Share anonymous usage</H2>
            <Body muted>Which features are used, and the phone’s make, model and Android version, with a random id. Never your name, answers or questions.</Body>
          </View>
          <Switch value={settings.shareUsage} onValueChange={(on) => update({ shareUsage: on })} accessibilityLabel="Share anonymous usage" trackColor={{ true: colors.primary, false: colors.border }} thumbColor={colors.card} />
        </View>
        <ListRow icon="shield-checkmark-outline" title="Privacy" detail="What stays on this phone, and what is sent" onPress={() => router.push('/privacy')} />
      </Card>

      <Card>
        <H2>Backup</H2>
        <Body muted>Your data lives only on this phone.</Body>
        <Button title="Save a backup" icon="share-outline" kind="secondary" loading={busy === 'save'} disabled={!!busy} onPress={() => run('save')} />
        <Button title="Restore from a backup" icon="download-outline" kind="ghost" loading={busy === 'restore'} disabled={!!busy} onPress={() => run('restore')} />
      </Card>

      <Card>
        <ListRow
          icon="refresh-outline"
          title="Check for updates"
          detail={checking ? 'Checking…' : `You have Ilakku ${VERSION_NAME} (release ${RELEASE})`}
          onPress={checking ? undefined : checkUpdates}
        />
      </Card>

      {ws && <Button title="Delete this workspace" kind="danger" onPress={confirmDelete} />}
    </Screen>
  );
}

/** One card per theme, each drawn in that theme's own colours and font. */
function ThemePicker() {
  const { settings, update } = useSettings();
  const colors = useColors();
  return (
    <View style={{ gap: 10 }} accessibilityRole="radiogroup">
      {THEMES.map((t) => {
        const p = colors.dark ? t.dark : t.light;
        const on = settings.look === t.id;
        return (
          <Pressable
            key={t.id}
            onPress={() => update({ look: t.id })}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${t.name}. ${t.about}`}
            style={({ pressed }) => [
              {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 14,
                borderRadius: p.radius,
                backgroundColor: p.bg,
                borderWidth: on ? 2 : 1,
                borderColor: on ? colors.primary : p.border,
              },
              pressed && { opacity: 0.8 },
            ]}
          >
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', width: 40, gap: 4 }}>
              {p.subjects.slice(0, 4).map((s, i) => (
                <View key={i} style={{ width: 18, height: 18, borderRadius: 6, backgroundColor: s.bar }} />
              ))}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: p.fontDisplay, fontWeight: '700', fontSize: 18, color: p.text }}>
                {t.name}
              </Text>
              <Text style={{ fontFamily: p.font, fontSize: 13, color: p.muted }}>{t.about}</Text>
            </View>
            {on && <Icon name="checkmark-circle" size={24} color={colors.primary} label="Chosen" />}
          </Pressable>
        );
      })}
    </View>
  );
}
