import { useFocusEffect } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, Switch, View } from 'react-native';
import { getSetting, setSetting } from '../data/library';
import { type AppRelease, getRelease, getUsageCsv, getUsageLog, getUsageTotals, publishRelease, setUsageCounted, type UsageLog, type UsageTotals } from '../data/server';
import { getInstallId, track } from '../data/usage';
import { RELEASE, VERSION_NAME } from '../release';
import { Body, Button, Card, Field, H2, makeStyles, Notice, Screen, space, Text, useColors } from '../ui/kit';

/**
 * Usage of the app across every phone. Anyone sees the few public totals once enough people use
 * it; the owner opens the full log with the usage key, which stays on this phone.
 */
export default function UsageScreen() {
  const db = useSQLiteContext();
  const c = useColors();
  const [totals, setTotals] = useState<UsageTotals | null>(null);
  const [log, setLog] = useState<UsageLog | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'open' | 'csv' | null>(null);
  const [counted, setCounted] = useState(true);

  const open = useCallback(
    async (k: string) => {
      setBusy('open');
      setError(null);
      try {
        setLog(await getUsageLog(k));
        setKey(k);
        await setSetting(db, 'usage_key', k);
      } catch (e) {
        setLog(null);
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(null);
      }
    },
    [db],
  );

  useFocusEffect(
    useCallback(() => {
      getUsageTotals().then(setTotals, (e) => setError(e.message));
      getSetting(db, 'usage_counted').then((v) => setCounted(v !== '0'));
      getSetting(db, 'usage_key').then((k) => {
        if (k) open(k);
      });
    }, [db, open]),
  );

  const toggleCounted = async (on: boolean) => {
    setCounted(on);
    await setSetting(db, 'usage_counted', on ? '1' : '0');
    const id = getInstallId();
    if (id) setUsageCounted(id, on).catch((e) => setError(e.message));
  };

  const exportCsv = async () => {
    if (!key) return;
    setBusy('csv');
    try {
      const file = new File(Paths.cache, `ilakku-usage-${new Date().toISOString().slice(0, 10)}.csv`);
      if (file.exists) file.delete();
      await file.write(await getUsageCsv(key));
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Save the usage log' });
      track('usage_exported');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      {error && <Notice tone="warn">{error}</Notice>}

      {!log && (
        <Card>
          <H2>People using Ilakku</H2>
          {totals?.ready ? (
            <Body>
              {totals.installs?.toLocaleString('en-IN')} installs · {totals.activeWeek?.toLocaleString('en-IN')} active this week
            </Body>
          ) : (
            <Body muted>{totals ? `The numbers show once ${totals.showFrom} people use the app.` : 'Checking…'}</Body>
          )}
        </Card>
      )}

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
          <View style={{ flex: 1, gap: 4 }}>
            <H2>Count this phone</H2>
            <Body muted>Turn off on your own test phones, so they stay out of the numbers.</Body>
          </View>
          <Switch value={counted} onValueChange={toggleCounted} accessibilityLabel="Count this phone" trackColor={{ true: c.primary, false: c.border }} thumbColor={c.card} />
        </View>
      </Card>

      {!log ? (
        <Card>
          <H2>Full usage log</H2>
          <Body muted>For the app’s owner. Enter the usage key set on the server.</Body>
          <Field label="Usage key" value={typed} onChangeText={setTyped} secureTextEntry autoCapitalize="none" autoCorrect={false} />
          <Button title="Open the log" loading={busy === 'open'} disabled={!typed.trim()} onPress={() => open(typed.trim())} />
        </Card>
      ) : (
        <Log log={log} onExport={exportCsv} exporting={busy === 'csv'} onForget={async () => {
          await setSetting(db, 'usage_key', null);
          setKey(null);
          setLog(null);
          setTyped('');
        }} />
      )}
      {log && key && <PublishRelease usageKey={key} />}
    </Screen>
  );
}

/**
 * The owner's one place to announce an update: every app that opens with an older release
 * shows these points with Update and Later.
 */
function PublishRelease({ usageKey }: { usageKey: string }) {
  const [live, setLive] = useState<AppRelease | null>(null);
  const [number, setNumber] = useState(String(RELEASE + 1));
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [apk, setApk] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'success' | 'warn'; text: string } | null>(null);

  useEffect(() => {
    getRelease().then((r) => {
      setLive(r);
      setNumber(String(Math.max(r.release, RELEASE) + 1));
    }, () => undefined);
  }, []);

  const points = notes.split('\n').map((n) => n.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);
  const ready = Number(number) >= 1 && name.trim() && points.length > 0;

  const publish = () =>
    Alert.alert(`Publish ${name.trim()}?`, `Every app below release ${number} will offer this update when it opens.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Publish',
        onPress: async () => {
          setBusy(true);
          setMessage(null);
          try {
            const r = await publishRelease(usageKey, { release: Number(number), version: name.trim(), notes: points, apk_url: apk.trim() || null });
            setLive(r);
            setMessage({ tone: 'success', text: `Release ${r.release} (${r.version}) is live.` });
            track('release_published', { release: r.release });
          } catch (e) {
            setMessage({ tone: 'warn', text: e instanceof Error ? e.message : String(e) });
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  return (
    <Card>
      <H2>Publish an update</H2>
      <Body muted>
        This phone runs release {RELEASE} ({VERSION_NAME}).{live?.release ? ` Live now: release ${live.release} (${live.version}).` : ' Nothing published yet.'}
      </Body>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      <Field label="Release number" value={number} onChangeText={setNumber} keyboardType="number-pad" hint="The same number as RELEASE in src/release.ts of the update you sent." />
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. 1.1" />
      <Field label="What’s new" value={notes} onChangeText={setNotes} multiline placeholder={'One point per line\nDark themes look better\nLoading screens'} />
      <Field label="APK link (optional)" value={apk} onChangeText={setApk} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://…" hint="Only when the update needs a new APK. Leave empty for an over-the-air update." />
      <Button title="Publish to every app" icon="megaphone-outline" loading={busy} disabled={!ready || busy} onPress={publish} />
    </Card>
  );
}

function Log({ log, onExport, exporting, onForget }: { log: UsageLog; onExport: () => void; exporting: boolean; onForget: () => void }) {
  const styles = useStyles();
  const tiles = [
    ['Installs', log.totalInstalls, 'all time'],
    ['Active today', log.active.today, 'last 24 hours'],
    ['This week', log.active.week, 'active, 7 days'],
    ['This month', log.active.month, 'active, 30 days'],
    ['Actions', log.events, 'last 30 days'],
    ['Time in app', `${(log.minutes / 60).toFixed(log.minutes < 600 ? 1 : 0)} h`, 'last 30 days'],
  ] as const;
  const pairs = (list: [string, number][]) => list.map(([label, value]) => ({ label, value }));
  return (
    <>
      <View style={styles.tiles}>
        {tiles.map(([label, value, sub]) => (
          <View key={label} style={styles.tile} accessible accessibilityLabel={`${label}: ${value}, ${sub}`}>
            <Text style={styles.muted}>{label}</Text>
            <Text style={styles.big}>{typeof value === 'number' ? value.toLocaleString('en-IN') : value}</Text>
            <Text style={styles.small}>{sub}</Text>
          </View>
        ))}
      </View>
      <Daily title="Active installs per day" rows={log.daily} field="active" unit="active" />
      <Daily title="New installs per day" rows={log.daily} field="new" unit="new" />
      <Ranked title="Features used, last 30 days" rows={log.features.map((f) => ({ label: f.name, value: f.uses, extra: `${f.installs} ${f.installs === 1 ? 'install' : 'installs'}` }))} />
      <Ranked title="Devices" rows={pairs(log.devices)} />
      <Ranked title="Android / iOS version" rows={pairs(log.os)} />
      <Ranked title="App version" rows={pairs(log.versions)} />
      <Ranked title="Theme in use" rows={pairs(log.themes)} />
      <Ranked title="Phone language" rows={pairs(log.locales)} />
      <Ranked title="Timezone" rows={pairs(log.timezones)} />
      <Card>
        <H2>Latest actions</H2>
        {log.recent.length === 0 && <Body muted>Nothing yet.</Body>}
        {log.recent.slice(0, 30).map((e, i) => (
          <View key={`${e.at}-${i}`} style={[styles.row, i > 0 && styles.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.strong}>{e.name.replace(/_/g, ' ')}</Text>
              <Text style={styles.small} numberOfLines={1}>
                {[Object.entries(e.props ?? {}).map(([k, v]) => `${k}: ${v}`).join(', '), e.device].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Text style={styles.small}>{new Date(e.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</Text>
          </View>
        ))}
      </Card>
      <Button title="Export CSV (90 days)" icon="share-outline" kind="secondary" loading={exporting} onPress={onExport} />
      <Button title="Forget the usage key on this phone" kind="ghost" onPress={onForget} />
    </>
  );
}

const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** One daily series as columns. Tap a column for its day and number; the table holds them all. */
function Daily({ title, rows, field, unit }: { title: string; rows: UsageLog['daily']; field: 'active' | 'new'; unit: string }) {
  const styles = useStyles();
  const c = useColors();
  const [picked, setPicked] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...rows.map((r) => r[field]));
  const total = rows.reduce((n, r) => n + r[field], 0);
  const shown = picked ?? rows.length - 1;
  return (
    <Card>
      <View style={styles.row}>
        <H2>{title}</H2>
        <Text style={styles.small}>{total.toLocaleString('en-IN')} in 30 days</Text>
      </View>
      <Text style={styles.muted} accessibilityLiveRegion="polite">
        {shortDay(rows[shown].day)}: <Text style={styles.strong}>{rows[shown][field]}</Text> {unit}
      </Text>
      <View style={styles.plot}>
        <Text style={styles.yMax}>{max}</Text>
        <View style={styles.cols}>
          {rows.map((r, i) => (
            <Pressable key={r.day} onPress={() => setPicked(i)} accessibilityRole="button" accessibilityLabel={`${shortDay(r.day)}: ${r[field]} ${unit}`} style={styles.col}>
              <View style={{ width: '100%', maxWidth: 24, height: `${r[field] ? Math.max(2, (r[field] / max) * 100) : 0}%`, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: c.primary, opacity: picked === null || picked === i ? 1 : 0.45 }} />
            </Pressable>
          ))}
        </View>
      </View>
      <View style={styles.row}>
        <Text style={styles.small}>{shortDay(rows[0].day)}</Text>
        <Text style={styles.small}>{shortDay(rows[rows.length - 1].day)}</Text>
      </View>
      <Button title={table ? 'Hide the table' : 'Show as a table'} kind="ghost" onPress={() => setTable(!table)} />
      {table &&
        rows.map((r) => (
          <View key={r.day} style={styles.row}>
            <Text style={styles.body}>{shortDay(r.day)}</Text>
            <Text style={styles.body}>{r[field]}</Text>
          </View>
        ))}
    </Card>
  );
}

/** A ranked list: label, a bar to scale, and the number. */
function Ranked({ title, rows }: { title: string; rows: { label: string; value: number; extra?: string }[] }) {
  const styles = useStyles();
  const c = useColors();
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Card>
      <H2>{title}</H2>
      {rows.length === 0 && <Body muted>Nothing yet.</Body>}
      {rows.slice(0, 12).map((r) => (
        <View key={r.label} style={{ gap: 4 }} accessible accessibilityLabel={`${r.label}: ${r.value}${r.extra ? `, ${r.extra}` : ''}`}>
          <View style={styles.row}>
            <Text style={[styles.body, { flex: 1 }]} numberOfLines={1}>
              {r.label}
            </Text>
            <Text style={styles.body}>
              {r.value.toLocaleString('en-IN')}
              {r.extra ? <Text style={styles.small}> · {r.extra}</Text> : null}
            </Text>
          </View>
          <View style={styles.track}>
            <View style={{ width: `${(r.value / max) * 100}%`, height: '100%', borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: c.primary }} />
          </View>
        </View>
      ))}
    </Card>
  );
}

const useStyles = makeStyles((c) => ({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3) },
  tile: { flexBasis: '47%', flexGrow: 1, backgroundColor: c.card, borderRadius: c.radius, borderWidth: Math.max(1, c.line), borderColor: c.lineColor, padding: space(3.5), gap: 2 },
  big: { fontSize: 28, fontWeight: '700', color: c.text, fontFamily: c.fontDisplay },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space(2) },
  divider: { borderTopWidth: 1, borderTopColor: c.border, paddingTop: space(2.5) },
  strong: { fontSize: 15, fontWeight: '700', color: c.text, fontFamily: c.font },
  body: { fontSize: 15, color: c.text, fontFamily: c.font },
  muted: { fontSize: 14, color: c.muted, fontFamily: c.font },
  small: { fontSize: 12, color: c.muted, fontFamily: c.font },
  plot: { height: 140, borderBottomWidth: 1, borderBottomColor: c.border, paddingLeft: 24, borderTopWidth: 1, borderTopColor: c.border },
  yMax: { position: 'absolute', left: 0, top: -8, fontSize: 11, color: c.muted, fontFamily: c.font },
  cols: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  col: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  track: { height: 8, borderRadius: 4, backgroundColor: c.subtle, overflow: 'hidden' },
}));
