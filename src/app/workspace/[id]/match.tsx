import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { applyKey, type LibraryDoc, listDocs, matchKey, paperQuestions } from '../../../data/library';
import { listQuestions } from '../../../data/repo';
import { listPaperLabels } from '../../../domain/paperBuilder';
import { useImports } from '../../../state/imports';
import { Body, Button, Card, Chip, EmptyState, H2, Loading, Notice, Row, Screen } from '../../../ui/kit';
import { openPage } from '../../../ui/QuestionCard';
import { HAS_SERVER } from '../../../features';

/** Joins an answer key to a question paper. Reached from either one. */
export default function Match() {
  const { id, doc: wantedDoc, paper: wantedPaper } = useLocalSearchParams<{ id: string; doc?: string; paper?: string }>();
  const db = useSQLiteContext();
  const { version } = useImports();
  const [keyDocs, setKeyDocs] = useState<LibraryDoc[] | null>(null);
  const [papers, setPapers] = useState<string[]>([]);
  const [choice, setChoice] = useState<{ doc: string; key: number } | null>(null);
  const [paper, setPaper] = useState<string | null>(wantedPaper ?? null);
  const [numbers, setNumbers] = useState<Awaited<ReturnType<typeof paperQuestions>>>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      const [docs, questions] = await Promise.all([listDocs(db, id), listQuestions(db, id)]);
      const keys = docs.filter((d) => d.kind === 'key' && d.keys.length);
      setKeyDocs(keys);
      const labels = listPaperLabels(questions);
      setPapers(labels);
      setPaper((p) => p ?? (labels.length === 1 ? labels[0] : null));
      const first = keys.find((k) => k.id === wantedDoc) ?? keys[0];
      setChoice((c) => c ?? (first ? { doc: first.id, key: 0 } : null));
    })();
  }, [db, id, wantedDoc, version]);
  useEffect(() => {
    if (paper) paperQuestions(db, id, paper).then(setNumbers);
  }, [db, id, paper, version]);

  const doc = keyDocs?.find((d) => d.id === choice?.doc);
  const key = doc?.keys[choice?.key ?? 0];
  const match = useMemo(() => (key && numbers.length ? matchKey(numbers, key) : null), [key, numbers]);
  const check = key?.check.filter((n) => numbers.some((x) => x.n === n)) ?? [];

  const apply = useCallback(async () => {
    if (!doc || !key || !paper) return;
    setBusy(true);
    try {
      setDone(await applyKey(db, doc, key, paper));
    } finally {
      setBusy(false);
    }
  }, [db, doc, key, paper]);

  if (!keyDocs) return <Loading kind="list" />;
  if (!keyDocs.length || !papers.length) {
    return (
      <Screen>
        <Card>
          <EmptyState
            icon="key-outline"
            title={keyDocs.length ? 'Now add the question paper' : 'Add the answer key'}
            text={keyDocs.length ? 'The key needs its paper.' : HAS_SERVER ? 'PDF or a clear photo. Or set answers one by one from Questions.' : 'Set answers one by one from Questions.'}
          >
            {HAS_SERVER && <Button title="Add a file" icon="add" onPress={() => router.push(`/workspace/${id}/import`)} />}
          </EmptyState>
        </Card>
      </Screen>
    );
  }
  if (done !== null) {
    return (
      <Screen>
        <Card>
          <EmptyState icon="checkmark-circle-outline" title={`${done} questions now have answers`} text={`“${paper}” can be scored like the real exam.`}>
            <Button title="Take this paper" icon="play" onPress={() => router.replace({ pathname: '/workspace/[id]/practice', params: { id, paper: paper! } })} />
            <Button title="Back to the library" kind="ghost" onPress={() => router.dismissTo({ pathname: '/workspace/[id]', params: { id, tab: 'library' } })} />
          </EmptyState>
        </Card>
      </Screen>
    );
  }

  const good = match && match.matched / match.total >= 0.9;
  return (
    <Screen>
      <Card>
        <H2>Question paper</H2>
        <Row>
          {papers.map((p) => (
            <Chip key={p} label={p} selected={p === paper} onPress={() => setPaper(p)} />
          ))}
        </Row>
      </Card>
      <Card>
        <H2>Answer key</H2>
        <Body muted>Pick the matching subject</Body>
        <Row>
          {keyDocs.flatMap((d) =>
            d.keys.map((k, i) => (
              <Chip
                key={`${d.id}:${i}`}
                label={`${k.title || d.title}${d.keys.length > 1 ? `, page ${k.page}` : ''}`}
                selected={choice?.doc === d.id && choice.key === i}
                onPress={() => setChoice({ doc: d.id, key: i })}
              />
            )),
          )}
        </Row>
        {doc && key && <Button title="See the key’s page" kind="ghost" icon="reader-outline" onPress={() => openPage(doc.id, key.page)} />}
      </Card>

      {match && (
        <Notice tone={good ? 'success' : 'warn'}>
          <Body>
            {match.matched} of {match.total} questions have an answer in this key.
            {match.missing.length ? ` Missing: ${match.missing.slice(0, 12).join(', ')}${match.missing.length > 12 ? '…' : ''}.` : ''}
          </Body>
          {!good && <Body muted>Maybe a different paper or series?</Body>}
        </Notice>
      )}
      {match && match.doubtful.length > 0 && (
        <Notice tone="warn">{`Q${match.doubtful.join(', ')}: may be misread, so left for you to check (Questions → To check).`}</Notice>
      )}
      {check.length > 0 && (
        <Notice icon="eye-outline">{`Worth a look: Q${check.slice(0, 20).join(', ')}${check.length > 20 ? '…' : ''}`}</Notice>
      )}
      <Button title="Use these answers" loading={busy} disabled={!match?.matched} onPress={apply} />
    </Screen>
  );
}
