import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { deleteDoc, getDoc, type LibraryDoc } from '../../../data/library';
import { deleteJob, retryJob } from '../../../data/server';
import { useImports } from '../../../state/imports';
import { Body, Button, Card, H1, ListRow, Loading, Notice, Pill, ProgressBar, Row, RowGroup, Screen } from '../../../ui/kit';
import { openPage } from '../../../ui/QuestionCard';

const KIND = { paper: 'Question paper', key: 'Answer key', book: 'Book or notes' };

export default function DocumentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { version, offline, refresh } = useImports();
  const [doc, setDoc] = useState<LibraryDoc | null>(null);
  const [toCheck, setToCheck] = useState(0);

  const load = useCallback(async () => {
    const d = await getDoc(db, id);
    setDoc(d);
    if (d?.kind === 'paper') {
      const r = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM questions WHERE document_id = ? AND trust = 'unverified'", id);
      setToCheck(r?.n ?? 0);
    }
  }, [db, id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useEffect(() => {
    load();
  }, [version, load]);

  if (!doc) return <Loading />;
  const waiting = doc.status === 'importing' || doc.status === 'paused';
  const unit = doc.unit;

  const resume = async () => {
    if (!doc.job_id) return;
    try {
      await retryJob(doc.job_id);
      await db.runAsync("UPDATE documents SET status = 'importing' WHERE id = ?", doc.id);
      await load();
      refresh();
    } catch (e) {
      Alert.alert('Could not continue', e instanceof Error ? e.message : String(e));
    }
  };

  const remove = async (withQuestions: boolean) => {
    if (doc.job_id) deleteJob(doc.job_id).catch(() => undefined);
    await deleteDoc(db, doc.id, withQuestions);
    refresh();
    router.back();
  };
  const confirmDelete = () =>
    Alert.alert(
      `Delete “${doc.title}”?`,
      doc.questions ? `Its text will be removed from this phone. Keep the ${doc.questions} questions made from it?` : 'Its text will be removed from this phone.',
      [
        { text: 'Cancel', style: 'cancel' },
        ...(doc.questions ? [{ text: 'Keep questions', onPress: () => remove(false) }] : []),
        { text: doc.questions ? 'Delete all' : 'Delete', style: 'destructive' as const, onPress: () => remove(true) },
      ],
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: KIND[doc.kind] }} />
      <H1>{doc.title}</H1>
      <Row>
        {doc.year ? <Pill text={String(doc.year)} /> : null}
        {doc.pages_total ? <Pill text={`${doc.pages_total} ${unit}${doc.pages_total === 1 ? '' : 's'}`} /> : null}
        {doc.questions > 0 && <Pill text={`${doc.questions} questions`} tone="primary" />}
      </Row>
      <Body muted>
        From “{doc.file_name}”, added {new Date(doc.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}
      </Body>

      {waiting && (
        <Card>
          <Body style={{ fontWeight: '600' }}>
            {doc.status === 'paused' ? 'Waiting for the free AI limit' : doc.message ?? 'Reading'}, {Math.round(doc.progress * 100)}%
          </Body>
          <ProgressBar value={doc.progress} tone={doc.status === 'paused' ? 'warn' : 'primary'} label="Import" />
          <Body muted>
            {doc.status === 'paused' && doc.retry_at
              ? `It continues by itself around ${new Date(doc.retry_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}, while the server is running.`
              : `You can leave this screen. ${doc.kind === 'paper' ? 'Questions appear as they are found.' : ''}`}
          </Body>
          {offline && <Notice tone="warn">The import server can’t be reached right now. Nothing is lost; this continues when it is back.</Notice>}
        </Card>
      )}
      {doc.status === 'failed' && (
        <Notice tone="danger">
          <Body>{doc.message ?? 'The import did not finish.'}</Body>
          {doc.job_id ? <Button title="Try again" kind="secondary" icon="refresh" onPress={resume} /> : <Button title="Import it again" kind="secondary" onPress={() => router.replace(`/workspace/${doc.workspace_id}/import`)} />}
        </Notice>
      )}

      {doc.kind === 'paper' && !waiting && toCheck > 0 && (
        <Notice tone="primary" icon="key-outline">
          <Body>{toCheck === doc.questions ? 'Add the answer key so this paper can be scored.' : `${toCheck} questions still have no confirmed answer.`}</Body>
          <Button title="Add answers" onPress={() => router.push({ pathname: '/workspace/[id]/match', params: { id: doc.workspace_id, paper: doc.title } })} />
        </Notice>
      )}
      {doc.kind === 'key' && doc.status === 'ready' && (
        <Notice tone="success">
          <Body>
            Found {doc.keys.reduce((n, k) => n + Object.keys(k.answers).length, 0)} answers{doc.keys.length > 1 ? ` in ${doc.keys.length} keys` : ''}.
          </Body>
          <Button title="Use this key" onPress={() => router.push({ pathname: '/workspace/[id]/match', params: { id: doc.workspace_id, doc: doc.id } })} />
        </Notice>
      )}

      <RowGroup>
        {doc.job_pages > 0 && (
          <ListRow
            icon="reader-outline"
            title={doc.last_page ? 'Continue reading' : 'Read'}
            detail={doc.last_page ? `From ${unit} ${doc.last_page}` : 'With search, larger text and read aloud'}
            onPress={() => openPage(doc.id, doc.last_page ?? undefined)}
          />
        )}
        {doc.kind === 'paper' && doc.questions > 0 && (
          <ListRow icon="play-outline" title="Take this paper" detail="In its original order" onPress={() => router.push({ pathname: '/workspace/[id]/practice', params: { id: doc.workspace_id, paper: doc.title } })} />
        )}
        {doc.kind === 'book' && doc.job_pages > 0 && (
          <ListRow icon="sparkles-outline" title="Make a quiz" detail="AI writes questions from the pages you choose" onPress={() => router.push(`/document/${doc.id}/quiz`)} />
        )}
        <ListRow icon="trash-outline" title="Delete" tone="danger" onPress={confirmDelete} right={<></>} />
      </RowGroup>
    </Screen>
  );
}
