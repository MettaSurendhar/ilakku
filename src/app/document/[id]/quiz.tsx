import { useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useState } from 'react';
import { type DocPage, getDoc, type LibraryDoc, listPages } from '../../../data/library';
import { listProfiles } from '../../../data/repo';
import { quizFromPages } from '../../../data/study';
import type { Difficulty } from '../../../domain/types';
import { useStartTest } from '../../../state/useStartTest';
import { Body, Button, Card, Chip, Field, H2, Loading, Notice, Row, Screen } from '../../../ui/kit';

export default function MakeQuiz() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [doc, setDoc] = useState<LibraryDoc | null>(null);
  const [pages, setPages] = useState<DocPage[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [count, setCount] = useState(5);
  const [level, setLevel] = useState<Difficulty | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { start, starting } = useStartTest(doc?.workspace_id ?? '');

  useEffect(() => {
    (async () => {
      const d = await getDoc(db, id);
      if (!d) return;
      const [p, profiles] = await Promise.all([listPages(db, id), listProfiles(db, d.workspace_id)]);
      setPages(p);
      setSubjects([...new Set(profiles.flatMap((x) => x.profile.sections.flatMap((s) => s.subjects ?? [])))]);
      const first = d.last_page ?? p.find((x) => x.text.length > 300)?.page ?? 1;
      setFrom(String(first));
      setTo(String(Math.min(first + 2, p[p.length - 1]?.page ?? first)));
      setDoc(d);
    })();
  }, [db, id]);
  if (!doc) return <Loading />;

  const chosen = pages.filter((p) => p.page >= Number(from) && p.page <= Number(to));
  const words = chosen.reduce((n, p) => n + p.text.length, 0);
  const problem = !chosen.length ? `Choose ${doc.unit}s between ${pages[0]?.page ?? 1} and ${pages[pages.length - 1]?.page ?? 1}.` : words < 200 ? `These ${doc.unit}s have too little text for a quiz.` : null;

  const make = async () => {
    setBusy(true);
    setError(null);
    try {
      const ids = await quizFromPages(db, doc, chosen, { count, difficulty: level, subjects });
      await start(ids, `Quiz: ${doc.title}`, { replace: true });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Body muted>AI writes questions from “{doc.title}”. Each one must quote the page that proves its answer, and you can open that page from the review.</Body>
      <Card>
        <H2>{doc.unit[0].toUpperCase() + doc.unit.slice(1)}s</H2>
        <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
          <FieldBox><Field label="From" value={from} onChangeText={(v) => setFrom(v.replace(/\D/g, ''))} keyboardType="number-pad" /></FieldBox>
          <FieldBox><Field label="To" value={to} onChangeText={(v) => setTo(v.replace(/\D/g, ''))} keyboardType="number-pad" /></FieldBox>
        </Row>
        {problem ? <Notice tone="warn">{problem}</Notice> : chosen.length > 3 ? <Body muted>3 of these {chosen.length} {doc.unit}s are used at a time. Choose a shorter range to cover a topic fully.</Body> : null}
      </Card>
      <Card>
        <H2>Questions</H2>
        <Row>
          {[3, 5, 8, 10].map((c) => (
            <Chip key={c} label={String(c)} selected={c === count} onPress={() => setCount(c)} />
          ))}
        </Row>
        <H2>Level</H2>
        <Row>
          <Chip label="Any" selected={!level} onPress={() => setLevel(undefined)} />
          {(['easy', 'medium', 'hard'] as const).map((l) => (
            <Chip key={l} label={l[0].toUpperCase() + l.slice(1)} selected={l === level} onPress={() => setLevel(l)} />
          ))}
        </Row>
      </Card>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button title={busy ? 'Writing questions…' : 'Make the quiz'} icon="sparkles-outline" loading={busy || starting} disabled={!!problem} onPress={make} />
    </Screen>
  );
}

const FieldBox = ({ children }: { children: React.ReactNode }) => <Card style={{ flex: 1, padding: 0, borderWidth: 0 }}>{children}</Card>;
