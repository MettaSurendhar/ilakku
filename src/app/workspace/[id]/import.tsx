import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useState } from 'react';
import { createDoc, type DocKind } from '../../../data/library';
import { getWorkspace, listProfiles } from '../../../data/repo';
import { checkServer, uploadFile } from '../../../data/server';
import { chosenSubject } from '../../../domain/profile';
import { getExam } from '../../../domain/registry';
import { useImports } from '../../../state/imports';
import { Body, Button, Card, Chip, Field, H2, Icon, ListRow, Notice, ProgressBar, Row, RowGroup, Screen, useColors } from '../../../ui/kit';

const KINDS: { id: DocKind; title: string; detail: string; icon: 'document-text-outline' | 'key-outline' | 'book-outline' }[] = [
  { id: 'paper', title: 'Question paper', detail: 'Its questions become tests you can take', icon: 'document-text-outline' },
  { id: 'key', title: 'Answer key', detail: 'Gives a paper’s questions their official answers', icon: 'key-outline' },
  { id: 'book', title: 'Book, guide or notes', detail: 'Read, search, and make quizzes from it', icon: 'book-outline' },
];
const TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'image/jpeg',
  'image/png',
  'image/webp',
];

const nameToTitle = (file: string) => file.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
const findYear = (s: string) => /(?:^|\D)(20[0-3]\d|19[89]\d)(?!\d)/.exec(s)?.[1] ?? '';

export default function ImportFile() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { refresh } = useImports();
  const [kind, setKind] = useState<DocKind | null>(null);
  const [file, setFile] = useState<{ uri: string; name: string; size?: number } | null>(null);
  const [title, setTitle] = useState('');
  const [year, setYear] = useState('');
  const [tamil, setTamil] = useState(false);
  const [questionLang, setQuestionLang] = useState<'eng' | 'tam'>('eng');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [examName, setExamName] = useState('');
  const [server, setServer] = useState<'checking' | 'ok' | 'no_ai' | string>('checking');
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [ws, profiles] = await Promise.all([getWorkspace(db, id), listProfiles(db, id)]);
      setExamName(getExam(ws?.exam_id ?? '')?.name ?? 'this exam');
      setSubjects([...new Set(profiles.flatMap((p) => p.profile.sections.flatMap((s) => s.subjects ?? [])))]);
      if (profiles.some((p) => chosenSubject(p.profile) === 'General Tamil')) {
        setTamil(true);
        setQuestionLang('tam');
      }
    })();
  }, [db, id]);
  const check = () => {
    setServer('checking');
    checkServer().then(
      (h) => setServer(h.ai ? 'ok' : 'no_ai'),
      (e) => setServer(e.message),
    );
  };
  useEffect(check, []);

  const pick = async () => {
    setError(null);
    const r = await DocumentPicker.getDocumentAsync({ type: TYPES, copyToCacheDirectory: true });
    if (r.canceled) return;
    const a = r.assets[0];
    setFile({ uri: a.uri, name: a.name, size: a.size });
    if (!title) setTitle(nameToTitle(a.name));
    if (!year) setYear(findYear(a.name));
  };

  const upload = async () => {
    if (!kind || !file) return;
    setError(null);
    setProgress(0);
    try {
      const name = title.trim() || nameToTitle(file.name);
      const clash = await db.getFirstAsync('SELECT 1 FROM documents WHERE workspace_id = ? AND kind = ? AND title = ?', id, kind, name);
      if (clash) throw new Error('You already have a file with this name. Give this one a different name.');
      // A paper in Tamil still has English words and numbers, so both are read.
      const lang = tamil || questionLang === 'tam' ? 'tam+eng' : 'eng';
      const job = await uploadFile(file, { kind, lang, questionLang, subjects }, setProgress);
      const doc = await createDoc(db, { workspace_id: id, kind, file_name: file.name, title: name, lang, year: Number(year) || null, job_id: job.id });
      try {
        new File(file.uri).delete();
      } catch {
        // The picker's copy is in the cache, which the phone clears by itself.
      }
      refresh();
      router.replace(`/document/${doc}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setProgress(null);
    }
  };

  const busy = progress !== null;
  const blocked = server !== 'ok' && !(server === 'no_ai' && kind !== 'paper');

  return (
    <Screen>
      <Body muted>For {examName}. The file is read once, then only its text stays on this phone, with page numbers.</Body>

      {server === 'no_ai' && kind === 'paper' && <Notice tone="warn">Question papers need a Groq key on the server. Books work without one.</Notice>}
      {!['checking', 'ok', 'no_ai'].includes(server) && (
        <Notice tone="warn">
          <Body>{server}</Body>
          <Button title="Try again" kind="secondary" onPress={check} />
        </Notice>
      )}

      <H2>What are you adding?</H2>
      <RowGroup>
        {KINDS.map((k) => (
          <ListRow key={k.id} icon={k.icon} title={k.title} detail={k.detail} tone={kind === k.id ? 'primary' : 'neutral'} onPress={busy ? undefined : () => setKind(k.id)} right={<Icon name={kind === k.id ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={kind === k.id ? colors.primary : colors.border} label={kind === k.id ? 'Selected' : undefined} />} />
        ))}
      </RowGroup>

      {kind && (
        <>
          <Card>
            <H2>File</H2>
            {file ? <Body>{file.name}{file.size ? ` (${(file.size / 1048576).toFixed(1)} MB)` : ''}</Body> : <Body muted>PDF, Word (.docx), PowerPoint (.pptx), text, or a clear photo. Scanned pages are fine.</Body>}
            <Button title={file ? 'Choose another file' : 'Choose a file'} icon="folder-open-outline" kind={file ? 'secondary' : 'primary'} disabled={busy} onPress={pick} />
          </Card>

          {file && (
            <Card>
              <Field label="Name" value={title} onChangeText={setTitle} editable={!busy} hint={kind === 'paper' ? 'Shown in the list of papers, for example “TNPSC Group 4 2024”.' : undefined} />
              {kind !== 'book' && <Field label="Year (optional)" value={year} onChangeText={(v) => setYear(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" editable={!busy} />}
              {kind === 'paper' && (
                <>
                  <Body>Which language should the questions be in?</Body>
                  <Row>
                    <Chip label="English" selected={questionLang === 'eng'} onPress={() => setQuestionLang('eng')} />
                    <Chip label="தமிழ்" selected={questionLang === 'tam'} onPress={() => setQuestionLang('tam')} />
                  </Row>
                </>
              )}
              {kind !== 'key' && (
                <>
                  <Body>Does it have Tamil text?</Body>
                  <Row>
                    <Chip label="English only" selected={!tamil} onPress={() => setTamil(false)} />
                    <Chip label="Has Tamil" selected={tamil} onPress={() => setTamil(true)} />
                  </Row>
                </>
              )}
            </Card>
          )}
          {file && kind === 'paper' && (
            <Notice>
              {`Long scanned papers take a while on the free AI plan: about 1 minute for every 3 pages. You can use the app meanwhile.${questionLang === 'tam' ? ' Tamil scans can have small spelling slips, so look through the questions before you rely on them.' : ''}`}
            </Notice>
          )}
        </>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
      {busy && (
        <Card>
          <Body>{progress < 1 ? `Sending the file, ${Math.round(progress * 100)}%` : 'Almost done…'}</Body>
          <ProgressBar value={progress} label="Upload" />
        </Card>
      )}
      {file && kind && <Button title="Add to my library" loading={busy} disabled={blocked} onPress={upload} />}
    </Screen>
  );
}
