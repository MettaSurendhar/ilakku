import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Switch, View } from 'react-native';
import { buildPaper, listPaperLabels, listSubjects } from '../../../domain/paperBuilder';
import { profileTotals, sectionFor } from '../../../domain/profile';
import type { Difficulty, PaperMode, Question } from '../../../domain/types';
import { createSession, listProfiles, listQuestions, type StoredProfile } from '../../../data/repo';
import { markByVoice } from '../../../data/achievements';
import { track } from '../../../data/usage';
import { Body, Button, Card, Chip, H2, Loading, Row, Screen, useColors } from '../../../ui/kit';

const MODES: { mode: PaperMode; label: string; hint: string }[] = [
  { mode: 'topic_quiz', label: 'Quick quiz', hint: 'One subject, your choice of level and length.' },
  { mode: 'mixed_quiz', label: 'Mixed quiz', hint: 'Questions across every subject in the pattern.' },
  { mode: 'year_paper', label: 'Previous-year papers', hint: 'One previous-year paper, in its original order.' },
  { mode: 'full_mock', label: 'Full mock', hint: 'The full pattern: sections, counts, time and marking.' },
];
const LEVELS: (Difficulty | 'any')[] = ['any', 'easy', 'medium', 'hard'];
const COUNTS = [5, 10, 20, 50];

export default function Practice() {
  const colors = useColors();
  const { id, paper: wanted, subject: wantedSubject, mode: wantedMode } = useLocalSearchParams<{ id: string; paper?: string; subject?: string; mode?: PaperMode; voice?: string }>();
  const [byVoice, setByVoice] = useState(useLocalSearchParams<{ voice?: string }>().voice === '1');
  const db = useSQLiteContext();
  const preset = !!(wanted || wantedMode);
  const [profiles, setProfiles] = useState<StoredProfile[] | null>(null);
  const [pool, setPool] = useState<Question[]>([]);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [mode, setMode] = useState<PaperMode>(wanted ? 'year_paper' : (wantedMode ?? 'topic_quiz'));
  const [subject, setSubject] = useState<string | null>(wantedSubject ?? null);
  const [level, setLevel] = useState<Difficulty | 'any'>('any');
  const [count, setCount] = useState(10);
  const [paperLabel, setPaperLabel] = useState<string | null>(wanted ?? null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    Promise.all([listProfiles(db, id), listQuestions(db, id)]).then(([p, q]) => {
      setProfiles(p);
      setPool(q);
      setProfileId(p[0]?.id ?? null);
    });
  }, [db, id]);

  const stored = profiles?.find((p) => p.id === profileId);
  const profile = stored?.profile;
  const fitting = useMemo(() => (profile ? pool.filter((q) => sectionFor(q, profile)) : []), [pool, profile]);
  const subjects = useMemo(() => (profile ? listSubjects(pool, profile) : []), [pool, profile]);
  const labels = useMemo(() => listPaperLabels(fitting), [fitting]);

  useEffect(() => {
    if (!profiles) return;
    if (subject && !subjects.includes(subject)) setSubject(null);
    if (!subject && subjects.length) setSubject(subjects[0]);
  }, [profiles, subjects, subject]);
  useEffect(() => {
    if (!paperLabel && labels.length) setPaperLabel(labels[0]);
  }, [labels, paperLabel]);

  if (!profiles) return <Loading />;
  if (!profile || !stored) {
    return (
      <Screen>
        <Body>This workspace has no objective exam pattern yet.</Body>
      </Screen>
    );
  }

  const start = async () => {
    setStarting(true);
    const paper = buildPaper(profile, pool, {
      mode,
      subject: subject ?? undefined,
      difficulty: level === 'any' ? undefined : level,
      count,
      paperLabel: paperLabel ?? undefined,
    });
    if (paper.items.length === 0) {
      setStarting(false);
      Alert.alert('No questions match', 'Try another subject or level, or add more questions to the bank.');
      return;
    }
    const go = async () => {
      const sid = await createSession(db, id, stored.id, profile, paper);
      if (byVoice) await markByVoice(db, sid);
      track('test_started', { mode, questions: paper.items.length, by_voice: byVoice });
      router.replace(byVoice ? `/session/${sid}?voice=1` : `/session/${sid}`);
    };
    if (paper.shortfalls.length) {
      const lines = paper.shortfalls.map((s) => `${s.section_name}: ${s.available} of ${s.needed}`).join('\n');
      Alert.alert(
        'Not enough questions yet',
        `The bank is short of the real pattern:\n${lines}\n\nThe test will use what is available, with time scaled to match. The pass mark check will be indicative only.`,
        [
          { text: 'Cancel', style: 'cancel', onPress: () => setStarting(false) },
          { text: 'Start anyway', onPress: go },
        ],
      );
    } else {
      await go();
    }
  };

  const t = profileTotals(profile);

  return (
    <Screen>
      {profiles.length > 1 && (
        <Card>
          <H2>Paper</H2>
          <Row>
            {profiles.map((p) => (
              <Chip key={p.id} label={p.profile.paper} selected={p.id === profileId} onPress={() => setProfileId(p.id)} />
            ))}
          </Row>
        </Card>
      )}

      <Stack.Screen options={{ title: MODES.find((m) => m.mode === mode)?.label ?? 'Practice' }} />
      {preset ? <Body muted>{MODES.find((m) => m.mode === mode)?.hint}</Body> : <Card>
        <H2>Mode</H2>
        {MODES.map((m) => (
          <Card
            key={m.mode}
            onPress={() => setMode(m.mode)}
            style={m.mode === mode ? { borderWidth: 2, borderColor: colors.primary } : undefined}
          >
            <Body style={{ fontWeight: '600' }}>{m.label}</Body>
            <Body muted>{m.hint}</Body>
          </Card>
        ))}
      </Card>}

      {mode === 'topic_quiz' && (
        <Card>
          <H2>Subject</H2>
          <Row>
            {subjects.map((s) => (
              <Chip key={s} label={s} selected={s === subject} onPress={() => setSubject(s)} />
            ))}
          </Row>
        </Card>
      )}

      {(mode === 'topic_quiz' || mode === 'mixed_quiz') && (
        <>
          <Card>
            <H2>Level</H2>
            <Row>
              {LEVELS.map((l) => (
                <Chip key={l} label={l === 'any' ? 'Any' : l[0].toUpperCase() + l.slice(1)} selected={l === level} onPress={() => setLevel(l)} />
              ))}
            </Row>
          </Card>
          <Card>
            <H2>Questions</H2>
            <Row>
              {COUNTS.map((c) => (
                <Chip key={c} label={String(c)} selected={c === count} onPress={() => setCount(c)} />
              ))}
            </Row>
          </Card>
        </>
      )}

      {mode === 'year_paper' && (
        <Card>
          <H2>Paper</H2>
          {labels.length === 0 ? (
            <Body muted>No papers yet. Import one from the Library.</Body>
          ) : (
            <Row>
              {labels.map((l) => (
                <Chip key={l} label={l} selected={l === paperLabel} onPress={() => setPaperLabel(l)} />
              ))}
            </Row>
          )}
        </Card>
      )}

      {mode === 'full_mock' && (
        <Card>
          <Body>
            {t.questions} questions · {t.marks} marks · {profile.duration_min} minutes, built section by section from your bank
            ({fitting.length} questions fit this pattern).
          </Body>
        </Card>
      )}

      <Card>
        <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <View style={{ flex: 1 }}>
            <H2>Take it by voice</H2>
            <Body muted>Hear each question, answer aloud</Body>
          </View>
          <Switch trackColor={{ true: colors.primary, false: colors.border }} thumbColor={colors.card} value={byVoice} onValueChange={setByVoice} accessibilityLabel="Take it by voice" />
        </Row>
      </Card>
      <Button
        title={starting ? 'Preparing…' : 'Start'}
        onPress={start}
        disabled={starting || (mode === 'year_paper' && !paperLabel) || (mode === 'topic_quiz' && !subject)}
      />
    </Screen>
  );
}
