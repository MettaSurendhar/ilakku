import React, { useState } from 'react';
import { View } from 'react-native';
import { useVoiceInput } from '../voice/useVoiceInput';
import { Button, Chip, formatDuration, Notice, Row, space } from './kit';

/** Speaks text into a field. The language is chosen, because recognition is better when it is known. */
export function DictateButton({ onText, title = 'Speak your answer' }: { onText: (text: string) => void; title?: string }) {
  const [lang, setLang] = useState<'eng' | 'tam'>('eng');
  const [problem, setProblem] = useState<string | null>(null);
  const voice = useVoiceInput({ lang, onText, onProblem: setProblem });
  const listening = voice.state === 'listening';
  return (
    <View style={{ gap: space(2) }}>
      <Row>
        <Button
          title={listening ? `Stop  ${formatDuration(voice.seconds)}` : voice.state === 'working' ? 'Writing it down…' : title}
          icon={listening ? 'stop' : 'mic-outline'}
          kind={listening ? 'danger' : 'secondary'}
          loading={voice.state === 'working'}
          onPress={() => {
            setProblem(null);
            if (listening) voice.stop();
            else voice.start();
          }}
          style={{ flexGrow: 1 }}
        />
        <Chip label="English" selected={lang === 'eng'} onPress={() => setLang('eng')} />
        <Chip label="தமிழ்" selected={lang === 'tam'} onPress={() => setLang('tam')} />
      </Row>
      {problem && <Notice tone="warn">{problem}</Notice>}
    </View>
  );
}
