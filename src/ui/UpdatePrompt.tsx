import { File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Updates from 'expo-updates';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { type AppRelease, getRelease } from '../data/server';
import { track } from '../data/usage';
import { RELEASE } from '../release';
import { useSettings } from '../state/settings';
import { Body, Button, H2, Icon, Notice, Text, useColors } from './kit';
import { LogoMark } from './Logo';
import { splashGone } from './Splash';

const DAY = 86_400_000;
// Android's flag that lets the installer read the downloaded file.
const GRANT_READ_URI = 1;

export type CheckResult = 'offered' | 'latest' | 'offline';
let check: (() => Promise<CheckResult>) | null = null;

/** "Check for updates" in Settings: opens the popup when a newer release exists, whatever "Later" said. */
export function checkForUpdates(): Promise<CheckResult> {
  return check ? check() : Promise.resolve('offline');
}

/**
 * Offers a newer release when the app opens: what's new, with Update and Later.
 * Update downloads it straight away: over the air when it can, otherwise the new APK into Android's installer.
 * An ordinary release waits for the first-time guide, and "Later" puts it off for a day.
 * A required release has no Later and can't be closed.
 */
export function UpdatePrompt() {
  const c = useColors();
  const { settings, ready, update } = useSettings();
  const [offer, setOffer] = useState<AppRelease | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const show = (r: AppRelease, how: 'open' | 'check') => {
    setProblem(null);
    setOffer(r);
    track('update_offered', { release: r.release, how, required: !!r.required });
  };

  useEffect(() => {
    check = async () => {
      try {
        const r = await getRelease();
        if (r.release <= RELEASE || !r.notes.length) return 'latest';
        show(r, 'check');
        return 'offered';
      } catch {
        return 'offline';
      }
    };
    return () => {
      check = null;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    splashGone
      .then(() => getRelease())
      .then((r) => {
        if (!live || r.release <= RELEASE || !r.notes.length) return;
        if (!r.required) {
          if (!settings.toursDone.includes('home')) return;
          const later = settings.updateLater;
          if (later && later.release === r.release && later.until > Date.now()) return;
        }
        show(r, 'open');
      })
      // No server, or offline: there is nothing to offer, and nothing to say about it.
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // Checked once each time the app opens, after the saved settings are read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (!offer) return null;
  const required = !!offer.required;

  const later = () => {
    track('update_later', { release: offer.release });
    update({ updateLater: { release: offer.release, until: Date.now() + DAY } });
    setOffer(null);
  };

  const install = async () => {
    setProblem(null);
    track('update_accepted', { release: offer.release });
    try {
      // Over the air: the new version downloads and the app restarts into it.
      if (Updates.isEnabled && !__DEV__) {
        setStep('Checking for the update…');
        const check = await Updates.checkForUpdateAsync().catch(() => null);
        if (check?.isAvailable) {
          setStep('Downloading the update…');
          await Updates.fetchUpdateAsync();
          setStep('Restarting…');
          await Updates.reloadAsync();
          return;
        }
      }
      // A new APK: downloaded here, then handed to Android's installer, which asks to confirm.
      if (offer.apk_url && Platform.OS === 'android') {
        setStep('Downloading the new version…');
        const file = await File.downloadFileAsync(offer.apk_url, new File(Paths.cache, `ilakku-${offer.release}.apk`), { idempotent: true });
        const uri = await getContentUriAsync(file.uri);
        setStep(null);
        await IntentLauncher.startActivityAsync('android.intent.action.VIEW', { data: uri, flags: GRANT_READ_URI, type: 'application/vnd.android.package-archive' });
        return;
      }
      if (offer.apk_url) {
        await Linking.openURL(offer.apk_url);
        setStep(null);
        return;
      }
      setStep(null);
      setProblem('This update isn’t ready for your phone yet. Try again a little later.');
    } catch (e) {
      setStep(null);
      setProblem(`The update could not be downloaded. Check your internet and try again.${e instanceof Error && __DEV__ ? ` (${e.message})` : ''}`);
    }
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={step || required ? () => undefined : later}>
      <View style={[styles.backdrop, { backgroundColor: c.scrim }]}>
        <View style={[styles.card, { backgroundColor: c.card, borderRadius: c.radius + 4 }, c.dark && { borderWidth: 1, borderColor: c.border }]} accessibilityViewIsModal>
          {/* The app's icon: the magenta இ on gold, the same in every theme. */}
          <View style={styles.badge} aria-hidden>
            <LogoMark size={42} ink="#B0164F" />
          </View>
          <H2>What’s new in {offer.version}</H2>
          <Body muted>{required ? 'This update is needed to keep using Ilakku.' : 'A new version of Ilakku is ready.'}</Body>
          <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ gap: 10, paddingVertical: 4 }}>
            {offer.notes.map((n, i) => (
              <View key={i} style={styles.point}>
                <Icon name="checkmark-circle" size={20} color={c.primary} />
                <Text style={[styles.pointText, { color: c.text }]}>{n}</Text>
              </View>
            ))}
          </ScrollView>
          {problem && <Notice tone="warn">{problem}</Notice>}
          {step ? (
            <View style={styles.working} accessibilityLiveRegion="polite">
              <ActivityIndicator color={c.primary} />
              <Text style={{ color: c.muted, fontSize: 15 }}>{step}</Text>
            </View>
          ) : (
            <View style={styles.actions}>
              {!required && <Button title="Later" kind="secondary" onPress={later} style={{ flex: 1 }} />}
              <Button title={problem ? 'Try again' : 'Update'} icon="download-outline" onPress={install} style={{ flex: 1 }} />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 20 },
  card: { padding: 20, gap: 12 },
  badge: { width: 56, height: 56, borderRadius: 14, backgroundColor: '#FFC93C', alignItems: 'center', justifyContent: 'center' },
  point: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  pointText: { flex: 1, fontSize: 16, lineHeight: 22 },
  working: { flexDirection: 'row', alignItems: 'center', gap: 12, justifyContent: 'center', paddingVertical: 12 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 4 },
});
