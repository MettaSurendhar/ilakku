import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { profileTotals } from '../../domain/profile';
import { EXAM_REGISTRY, getExam, matchExam } from '../../domain/registry';
import type { Stage } from '../../domain/types';
import { getSeedProfile } from '../../data/seed/profiles';
import { createWorkspace } from '../../data/repo';
import { Body, Button, Card, Chip, colors, Field, H1, H2, Pill, Row, Screen } from '../../ui/kit';

type Step = 'details' | 'exam' | 'stage' | 'review';

export default function NewWorkspace() {
  const db = useSQLiteContext();
  const [step, setStep] = useState<Step>('details');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [examId, setExamId] = useState<string | null>(null);
  const [stages, setStages] = useState<Stage[]>([]);
  const [saving, setSaving] = useState(false);

  const suggestions = useMemo(() => matchExam(`${name} ${description}`), [name, description]);
  const exam = examId ? getExam(examId) : undefined;

  const goToExam = () => {
    // Pre-select the best match; the user confirms on the next screen.
    if (!examId && suggestions[0]) setExamId(suggestions[0].examId);
    setStep('exam');
  };

  const goToStage = () => {
    if (!exam) return;
    // Exams with a single stage skip the question.
    if (exam.stages.length === 1) {
      setStages([exam.stages[0].stage]);
      setStep('review');
    } else {
      setStages((s) => (s.length ? s : [exam.stages[0].stage]));
      setStep('stage');
    }
  };

  const toggleStage = (s: Stage) =>
    setStages((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  const chosenStages = exam?.stages.filter((s) => stages.includes(s.stage)) ?? [];
  const profileKeys = chosenStages.flatMap((s) => s.profileKeys);

  const create = async () => {
    if (!exam) return;
    setSaving(true);
    try {
      const id = await createWorkspace(db, {
        name: name.trim(),
        description: description.trim(),
        exam_id: exam.id,
        stages,
        profileKeys,
      });
      router.dismiss();
      router.push(`/workspace/${id}`);
    } catch (e) {
      setSaving(false);
      Alert.alert('Could not create the workspace', String(e));
    }
  };

  if (step === 'details') {
    return (
      <Screen>
        <H1>Name your workspace</H1>
        <Body muted>Describe what you are preparing for. The app uses this to suggest the exam.</Body>
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Group 4 – 2027 attempt" autoFocus />
        <Field
          label="Description"
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder="e.g. Preparing for TNPSC Group 4 with General Studies, aptitude and General English."
        />
        <Button title="Next" onPress={goToExam} disabled={!name.trim()} />
      </Screen>
    );
  }

  if (step === 'exam') {
    const suggested = new Set(suggestions.slice(0, 1).map((s) => s.examId));
    return (
      <Screen>
        <H1>Which exam?</H1>
        <Body muted>
          {suggestions.length
            ? 'We matched your description to the exam marked "Suggested". Confirm it or pick another.'
            : 'Pick the exam this workspace is for.'}
        </Body>
        {EXAM_REGISTRY.map((e) => (
          <Card
            key={e.id}
            onPress={() => setExamId(e.id)}
            style={examId === e.id ? { borderColor: colors.primary, borderWidth: 2 } : undefined}
          >
            <Row>
              <H2>{e.name}</H2>
              {suggested.has(e.id) && <Pill text="Suggested" tone="primary" />}
            </Row>
            <Body muted>{e.stages.map((s) => s.label).join(' · ')}</Body>
          </Card>
        ))}
        <Body muted>More exams (other state PSCs, SSC, banking) can be added later as new exam profiles.</Body>
        <Row>
          <Button title="Back" kind="secondary" onPress={() => setStep('details')} style={{ flex: 1 }} />
          <Button title="Next" onPress={goToStage} disabled={!exam} style={{ flex: 1 }} />
        </Row>
      </Screen>
    );
  }

  if (step === 'stage' && exam) {
    return (
      <Screen>
        <H1>Which stage are you preparing for?</H1>
        <Body muted>Pick one or both. Each stage has its own pattern, and the workspace gets ready for each one you choose.</Body>
        <Row>
          {exam.stages.map((s) => (
            <Chip key={s.stage} label={s.label} selected={stages.includes(s.stage)} onPress={() => toggleStage(s.stage)} />
          ))}
        </Row>
        {chosenStages
          .filter((s) => s.pendingNote)
          .map((s) => (
            <Card key={s.stage} style={{ backgroundColor: colors.warnSoft, borderColor: colors.warnSoft }}>
              <H2>{s.label}</H2>
              <Body>{s.pendingNote}</Body>
            </Card>
          ))}
        <Row>
          <Button title="Back" kind="secondary" onPress={() => setStep('exam')} style={{ flex: 1 }} />
          <Button title="Next" onPress={() => setStep('review')} disabled={!stages.length} style={{ flex: 1 }} />
        </Row>
      </Screen>
    );
  }

  // review
  return (
    <Screen>
      <H1>Check the exam pattern</H1>
      <Body muted>
        These rules drive every test in this workspace. You can edit them later from the workspace, for example when a new
        notification changes the pattern.
      </Body>
      {profileKeys.length === 0 && (
        <Card>
          <Body>No objective pattern is available for the stage you picked yet. Add the prelims stage to start practising now.</Body>
        </Card>
      )}
      {profileKeys.map((key) => {
        const p = getSeedProfile(key);
        if (!p) return null;
        const t = profileTotals(p);
        return (
          <Card key={key}>
            <H2>{p.paper}</H2>
            <Body muted>
              {t.questions} questions · {t.marks} marks · {p.duration_min} min
            </Body>
            {p.sections.map((s) => (
              <View key={s.id} style={{ gap: 2 }}>
                <Body>{s.name}</Body>
                <Body muted>
                  {s.count} × {s.marks_per_q} marks
                  {s.negative_fraction > 0 ? ` · −${+(s.marks_per_q * s.negative_fraction).toFixed(2)} per wrong answer` : ' · no negative marking'}
                </Body>
              </View>
            ))}
            {p.not_known_option && <Body muted>Includes an “Answer not known” option.</Body>}
            {!p.source.verified && (
              <Pill text="Check against the latest official notification" tone="warn" />
            )}
          </Card>
        );
      })}
      <Row>
        <Button title="Back" kind="secondary" onPress={() => setStep(exam && exam.stages.length > 1 ? 'stage' : 'exam')} style={{ flex: 1 }} />
        <Button title={saving ? 'Creating…' : 'Create workspace'} onPress={create} disabled={saving} style={{ flex: 1 }} />
      </Row>
    </Screen>
  );
}
