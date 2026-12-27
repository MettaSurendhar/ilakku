import { Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { type DocPage, getDoc, type LibraryDoc, listPages, rememberPage } from '../../../data/library';
import { highlight, searchTerms } from '../../../domain/search';
import { toSpeech } from '../../../domain/voiceCommand';
import { useSettings } from '../../../state/settings';
import { Body, BottomBar, IconButton, Loading, makeStyles, ProgressBar, space, Text, TextInput, useColors } from '../../../ui/kit';
import { speak, stopSpeaking } from '../../../voice/speech';

const SIZES = [15, 17, 19, 22, 26];

export default function Reader() {
  const styles = useStyles();
  const colors = useColors();
  const { id, page: wanted, find: wantedFind } = useLocalSearchParams<{ id: string; page?: string; find?: string }>();
  const db = useSQLiteContext();
  const { settings, update } = useSettings();
  const [doc, setDoc] = useState<LibraryDoc | null>(null);
  const [pages, setPages] = useState<DocPage[] | null>(null);
  const [at, setAt] = useState(0);
  const [find, setFind] = useState(wantedFind ?? '');
  const [searching, setSearching] = useState(!!wantedFind);
  const [reading, setReading] = useState(false);
  const [jump, setJump] = useState('');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    (async () => {
      const [d, p] = await Promise.all([getDoc(db, id), listPages(db, id)]);
      const i = p.findIndex((x) => x.page === Number(wanted));
      setDoc(d);
      setPages(p);
      setAt(Math.max(0, i));
    })();
    return stopSpeaking;
  }, [db, id, wanted]);

  const page = pages?.[at];
  useEffect(() => {
    if (page) rememberPage(db, id, page.page);
  }, [db, id, page]);

  const terms = useMemo(() => searchTerms(find), [find]);
  const matches = useMemo(
    () => (terms.length && pages ? pages.flatMap((p, i) => (terms.every((t) => p.text.toLowerCase().includes(t)) ? [i] : [])) : []),
    [terms, pages],
  );

  const go = useCallback((i: number) => {
    stopSpeaking();
    setReading(false);
    setAt(i);
    setJump('');
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, []);

  // Reading aloud carries on to the next page until stopped.
  const readFrom = (i: number) => {
    const p = pages?.[i];
    if (!p) return setReading(false);
    setReading(true);
    speak(toSpeech(p.text) || 'This page has no text.', {
      rate: settings.voiceRate,
      onEnd: (finished) => {
        if (!finished || !pages?.[i + 1]) return setReading(false);
        setAt(i + 1);
        scroll.current?.scrollTo({ y: 0, animated: false });
        readFrom(i + 1);
      },
    });
  };

  if (!doc || !pages) return <Loading kind="text" />;
  if (!page) return <Body muted style={{ padding: space(5) }}>No pages have arrived yet. Check back in a moment.</Body>;
  const size = settings.readerSize;
  const step = (d: number) => update({ readerSize: SIZES[Math.min(SIZES.length - 1, Math.max(0, SIZES.indexOf(size) + d))] ?? 17 });
  const nextMatch = matches.find((i) => i > at) ?? matches[0];

  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <Stack.Screen
        options={{
          title: doc.title,
          headerRight: () => <IconButton name="search" label="Search in this file" selected={searching} onPress={() => setSearching((s) => !s)} />,
        }}
      />
      <ProgressBar value={(at + 1) / pages.length} label={`${doc.unit} ${page.page} of ${pages[pages.length - 1].page}`} />
      {searching && (
        <View style={styles.find}>
          <TextInput value={find} onChangeText={setFind} placeholder="Find in this file" placeholderTextColor={colors.muted} accessibilityLabel="Find in this file" autoFocus={!wantedFind} autoCorrect={false} returnKeyType="search" onSubmitEditing={() => nextMatch !== undefined && go(nextMatch)} style={styles.findInput} />
          <Text style={styles.small}>{terms.length ? `${matches.length} ${matches.length === 1 ? doc.unit : `${doc.unit}s`}` : ''}</Text>
          <IconButton name="chevron-down" label="Next match" disabled={nextMatch === undefined} onPress={() => nextMatch !== undefined && go(nextMatch)} />
          <IconButton
            name="close"
            label="Close search"
            onPress={() => {
              setFind('');
              setSearching(false);
            }}
          />
        </View>
      )}
      <ScrollView ref={scroll} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Text style={styles.small}>
          {doc.unit[0].toUpperCase() + doc.unit.slice(1)} {page.page}
          {page.scanned ? ' · read from a scan, so a few letters may be wrong' : ''}
        </Text>
        <Text selectable style={{ fontSize: size, lineHeight: size * 1.65, color: colors.text }}>
          {page.text.trim()
            ? highlight(page.text, terms).map((s, i) =>
                s.hit ? (
                  <Text key={i} style={styles.hit}>
                    {s.text}
                  </Text>
                ) : (
                  s.text
                ),
              )
            : 'This page has no text. It may be blank or a picture.'}
        </Text>
      </ScrollView>
      <BottomBar>
        <IconButton name="chevron-back" label="Previous page" disabled={at === 0} onPress={() => go(at - 1)} />
        <View style={styles.jump}>
          <TextInput
            value={jump}
            onChangeText={(v) => setJump(v.replace(/\D/g, ''))}
            placeholder={String(page.page)}
            placeholderTextColor={colors.text}
            keyboardType="number-pad"
            returnKeyType="go"
            accessibilityLabel={`Go to ${doc.unit}. Now on ${page.page}`}
            onSubmitEditing={() => {
              const i = pages.findIndex((p) => p.page >= Number(jump));
              if (jump) go(i < 0 ? pages.length - 1 : i);
            }}
            style={styles.jumpInput}
          />
          <Text style={styles.small}>of {doc.pages_total ?? pages.length}</Text>
        </View>
        <IconButton name="chevron-forward" label="Next page" disabled={at === pages.length - 1} onPress={() => go(at + 1)} />
        <View style={{ flex: 1 }} />
        <IconButton name="remove-circle-outline" label="Smaller text" disabled={size === SIZES[0]} onPress={() => step(-1)} />
        <IconButton name="add-circle-outline" label="Larger text" disabled={size === SIZES[SIZES.length - 1]} onPress={() => step(1)} />
        <IconButton
          name={reading ? 'stop-circle-outline' : 'volume-high-outline'}
          label={reading ? 'Stop reading aloud' : 'Read aloud'}
          selected={reading}
          onPress={() => {
            if (!reading) return readFrom(at);
            stopSpeaking();
            setReading(false);
          }}
        />
      </BottomBar>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  page: { padding: space(5), gap: space(3), maxWidth: 720, width: '100%', alignSelf: 'center' },
  small: { color: colors.muted, fontSize: 13 },
  hit: { backgroundColor: colors.highlight },
  find: { flexDirection: 'row', alignItems: 'center', paddingLeft: space(4), borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  findInput: { flex: 1, fontSize: 16, color: colors.text, minHeight: 48 },
  jump: { flexDirection: 'row', alignItems: 'center', gap: space(1) },
  jumpInput: { width: 60, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.border, textAlign: 'center', fontSize: 16, color: colors.text, paddingHorizontal: space(2) },
}));
