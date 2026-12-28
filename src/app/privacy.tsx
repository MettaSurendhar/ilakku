import React from 'react';
import { View } from 'react-native';
import { Body, Card, H2, Screen } from '../ui/kit';
import { HAS_SERVER } from '../features';

interface Section {
  title: string;
  points: string[];
}

// The same points as PRIVACY.md and the privacy section of the download page; change all three together.
const PHONE: Section[] = [
  {
    title: 'On your phone',
    points: [
      'Your exams, questions, answers, tests, notes and progress are kept only on this phone.',
      'Uninstalling the app can delete them. Save a backup in Settings to keep them or move them to a new phone.',
    ],
  },
  {
    title: 'Anonymous usage',
    points: [
      'The app sends which features are used and how long, for example “started a quiz” or “opened the library”.',
      'With it: a random id made on this phone, the phone’s make, model and Android version, the app version, theme, language and time zone.',
      'Never your name, phone number, contacts, location, answers, questions or files.',
      'The server stores only a one-way code of the random id. Records are deleted after a year.',
    ],
  },
  {
    title: 'Imports, AI and voice',
    points: [
      'When you import a file, ask for an explanation, mark an answer or answer by voice, that file, text or recording goes to the Ilakku server and to Groq, the AI service it uses.',
      'Uploaded files are deleted from the server once read; import results are kept until your phone has copied them, and at most 7 days.',
      'Voice recordings are turned into text and not kept.',
      'These requests carry the random id, so the server can share the free AI fairly: each phone gets a number of AI answers, voice answers and imports a day. Only counts are kept, in memory, for a day.',
    ],
  },
  {
    title: 'Updates',
    points: ['When the app opens, it asks the server whether a newer version is out. Updates come from Expo, which delivers them.'],
  },
];

// The web version never contacts the server, so it has less to say.
const WEB: Section[] = [
  {
    title: 'In this browser',
    points: [
      'Your exams, questions, answers, tests, notes and progress are kept only in this browser, on this device.',
      'Clearing the browser’s data deletes them, and some browsers clear sites you haven’t opened for a while. Save a backup in Settings to keep them.',
    ],
  },
  {
    title: 'What is sent',
    points: [
      'The web version sends no usage records, answers or files.',
      'As with any website, the company that hosts it sees the request when the page loads.',
    ],
  },
];
const SECTIONS = HAS_SERVER ? PHONE : WEB;

export default function Privacy() {
  return (
    <Screen>
      {SECTIONS.map((s) => (
        <Card key={s.title}>
          <H2>{s.title}</H2>
          <View style={{ gap: 8 }}>
            {s.points.map((p) => (
              <Body key={p} muted>
                • {p}
              </Body>
            ))}
          </View>
        </Card>
      ))}
    </Screen>
  );
}
