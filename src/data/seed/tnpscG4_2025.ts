import type { Difficulty, Question } from '../../domain/types';
import data from './tnpscG4_2025.json';

// The real TNPSC Group 4 paper of 12 July 2025 (General English with General
// Studies), transcribed from TNPSC's scanned PDF, with TNPSC's final answer key.
// - Subjects and difficulty are our own labels; TNPSC does not publish them.
// - Underlined words are shown in [square brackets].
// - The figures in Q151 (dice) and Q189 (field book) are described in words.
// - Part B and C are printed in English and Tamil; only the English is included.

const PAPER_URL = 'https://tnpsc.gov.in/Tentative/Document/07_2025_GENEARAL_ENGLISH_GS.pdf';

export const G4_2025_LABEL = 'TNPSC Group 4 2025 (General English)';

interface Row {
  n: number;
  subject: string;
  difficulty: string;
  stem: string;
  options: string[];
  /** Accepted options in the final key, e.g. "C", "BC" or "ABCD". */
  key: string;
}

function keyNote(key: string): string | undefined {
  if (key.length === 4) return "TNPSC's final key accepts any option for this question.";
  if (key.length > 1) return `TNPSC's final key accepts more than one answer: ${key.split('').join(' or ')}.`;
  return undefined;
}

export const G4_2025_QUESTIONS: Question[] = (data as Row[]).map((r) => ({
  id: `tnpsc-g4-2025-ge-${r.n}`,
  type: 'mcq_single',
  stem: r.stem,
  options: r.options,
  correct_options: r.key.split('').map((k) => 'ABCD'.indexOf(k)),
  trust: 'key_provided',
  source: { kind: 'pyq', paper_label: G4_2025_LABEL, year: 2025, q_no: r.n },
  subject: r.subject,
  difficulty: r.difficulty as Difficulty,
  explanation: keyNote(r.key),
  citation: { kind: 'web', title: 'TNPSC Group 4 question paper and final key', locator: `Q${r.n}`, date: '12 July 2025', url: PAPER_URL },
}));
