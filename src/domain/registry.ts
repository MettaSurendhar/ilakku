import type { Stage } from './types';

// The exam registry lists which exams and stages the app knows about and
// which seed profiles each stage uses. Adding an exam = adding an entry here
// plus its profiles. A stage with no profile keys is known but not seeded yet.

export interface RegistryStage {
  stage: Stage;
  label: string;
  profileKeys: string[];
  /** Shown when the stage has no seeded profile. */
  pendingNote?: string;
}

export interface RegistryExam {
  id: string;
  name: string;
  body: 'UPSC' | 'TNPSC' | 'Banking' | 'Other';
  aliases: string[];
  stages: RegistryStage[];
}

const DESCRIPTIVE_PENDING =
  'Descriptive mains papers need AI rubric grading, which arrives in a later build step. You can still practise the objective stage now.';

export const EXAM_REGISTRY: RegistryExam[] = [
  {
    id: 'upsc_cse',
    name: 'UPSC Civil Services (CSE)',
    body: 'UPSC',
    aliases: ['upsc', 'ias', 'ips', 'civil services', 'cse', 'csat'],
    stages: [
      { stage: 'prelims', label: 'Prelims (GS I + CSAT)', profileKeys: ['upsc_cse_prelims_gs1', 'upsc_cse_prelims_csat'] },
      { stage: 'mains', label: 'Mains (descriptive)', profileKeys: [], pendingNote: DESCRIPTIVE_PENDING },
    ],
  },
  {
    id: 'tnpsc_g1',
    name: 'TNPSC Group 1',
    body: 'TNPSC',
    aliases: ['group 1', 'group i', 'group-1', 'group one', 'ccse-i', 'ccse 1', 'deputy collector'],
    stages: [
      { stage: 'prelims', label: 'Prelims', profileKeys: ['tnpsc_g1_prelims'] },
      { stage: 'mains', label: 'Mains (descriptive)', profileKeys: [], pendingNote: DESCRIPTIVE_PENDING },
    ],
  },
  {
    id: 'tnpsc_g2',
    name: 'TNPSC Group 2 / 2A',
    body: 'TNPSC',
    aliases: ['group 2', 'group ii', 'group-2', 'group 2a', 'group iia', 'group two', 'ccse-ii', 'ccse 2'],
    stages: [
      { stage: 'prelims', label: 'Prelims', profileKeys: ['tnpsc_g2_prelims'] },
      { stage: 'mains', label: 'Mains (descriptive)', profileKeys: [], pendingNote: DESCRIPTIVE_PENDING },
    ],
  },
  {
    id: 'tnpsc_g3',
    name: 'TNPSC Group 3',
    body: 'TNPSC',
    aliases: ['group 3', 'group iii', 'group-3', 'group three'],
    stages: [{ stage: 'written', label: 'Written exam', profileKeys: ['tnpsc_g3_written'] }],
  },
  {
    id: 'tnpsc_g4',
    name: 'TNPSC Group 4',
    body: 'TNPSC',
    aliases: ['group 4', 'group iv', 'group-4', 'group four', 'group v', 'ccse-iv', 'ccse 4', 'vao'],
    stages: [{ stage: 'written', label: 'Written exam', profileKeys: ['tnpsc_g4_written'] }],
  },
];

const bank = (id: string, name: string, aliases: string[]): RegistryExam => ({
  id,
  name,
  body: 'Banking',
  aliases,
  stages: [
    { stage: 'prelims', label: 'Prelims', profileKeys: [`${id}_prelims`] },
    { stage: 'mains', label: 'Mains', profileKeys: [], pendingNote: 'Mains is not set up yet. Practise prelims now, or build the mains pattern in an “Other exam” workspace.' },
  ],
});

EXAM_REGISTRY.push(
  bank('ibps_po', 'IBPS PO', ['ibps po', 'ibps probationary officer', 'probationary officer', 'bank po']),
  bank('ibps_clerk', 'IBPS Clerk', ['ibps clerk', 'bank clerk', 'clerk']),
  bank('sbi_po', 'SBI PO', ['sbi po', 'sbi probationary officer']),
  bank('sbi_clerk', 'SBI Clerk', ['sbi clerk', 'junior associate', 'sbi ja']),
  {
    id: 'custom',
    name: 'Other exam',
    body: 'Other',
    aliases: ['custom', 'other exam', 'ssc', 'rrb', 'railway', 'state psc'],
    stages: [{ stage: 'written', label: 'Exam', profileKeys: ['custom_blank'] }],
  },
);

export function getExam(id: string): RegistryExam | undefined {
  return EXAM_REGISTRY.find((e) => e.id === id);
}

export interface ExamMatch {
  examId: string;
  score: number;
}

/**
 * Suggests exams for a workspace name and description. This is the keyword
 * version; an LLM matcher can replace it later behind the same signature.
 * The user always confirms the choice.
 */
export function matchExam(text: string): ExamMatch[] {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ')} `;
  const mentionsTnpsc = /\btnpsc\b|tamil nadu/.test(t);
  const mentionsUpsc = /\bupsc\b/.test(t);
  const matches: ExamMatch[] = [];
  for (const exam of EXAM_REGISTRY) {
    let score = 0;
    for (const alias of exam.aliases) {
      const re = new RegExp(`(^|[^a-z0-9])${alias.replace(/[-]/g, '[- ]?')}([^a-z0-9]|$)`);
      if (re.test(t)) score += alias.length > 4 ? 3 : 2;
    }
    if (exam.body === 'TNPSC' && mentionsTnpsc) score += 1;
    if (exam.body === 'UPSC' && mentionsUpsc) score += 2;
    if (score > 0) matches.push({ examId: exam.id, score });
  }
  return matches.sort((a, b) => b.score - a.score);
}
