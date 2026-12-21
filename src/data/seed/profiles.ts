import type { ExamProfile, SyllabusSubject } from '../../domain/types';

// Seed exam profiles. Every value here must be confirmed against the latest
// official Scheme of Examination before release (source.verified stays false
// until a person has done that). Users can edit any profile in the app.

const TNPSC_SCHEME_URL = 'https://tnpsc.gov.in/English/scheme.html';

export const TNPSC_GS_SUBJECTS = [
  'General Science',
  'Current Events',
  'Geography',
  'History & Culture of India',
  'Indian Polity',
  'Indian Economy',
  'Indian National Movement',
  'History, Culture & Heritage of Tamil Nadu',
  'Development Administration in Tamil Nadu',
];
export const APTITUDE = 'Aptitude & Mental Ability';
export const LANGUAGE_SUBJECTS = ['General English', 'General Tamil'];

const tnpscGsSyllabus: SyllabusSubject[] = [
  { subject: 'General Science', units: ['Physics', 'Chemistry', 'Biology', 'Scientific knowledge and temper'] },
  { subject: 'Current Events', units: ['National and state events', 'Awards and personalities', 'Sports', 'Science and technology'] },
  { subject: 'Geography', units: ['Earth and universe', 'Indian geography', 'Tamil Nadu geography', 'Environment and disasters'] },
  { subject: 'History & Culture of India', units: ['Indus valley civilisation', 'Ancient and medieval India', 'Culture and heritage'] },
  { subject: 'Indian Polity', units: ['Constitution', 'Fundamental rights and duties', 'Union and state government', 'Local government'] },
  { subject: 'Indian Economy', units: ['Economic planning', 'Banking and finance', 'Taxation', 'Welfare schemes'] },
  { subject: 'Indian National Movement', units: ['Early uprisings', 'Gandhian era', 'Role of Tamil Nadu in the freedom struggle'] },
  { subject: 'History, Culture & Heritage of Tamil Nadu', units: ['Sangam age', 'Thirukkural', 'Social reform movements', 'Temples and art'] },
  { subject: 'Development Administration in Tamil Nadu', units: ['Social justice', 'Welfare schemes', 'Education and health'] },
];
const aptitudeSyllabus: SyllabusSubject = {
  subject: APTITUDE,
  units: ['Simplification', 'Percentage', 'HCF and LCM', 'Ratio and proportion', 'Interest', 'Time and work', 'Number series', 'Logical reasoning'],
};
const languageSyllabus: SyllabusSubject[] = [
  { subject: 'General English', units: ['Grammar', 'Vocabulary', 'Comprehension', 'Literature'] },
  { subject: 'General Tamil', units: ['Grammar', 'Vocabulary', 'Literature', 'Comprehension'] },
];

/** TNPSC objective papers built as Part A language + Part B GS + aptitude. */
function tnpscLanguageGsAptitude(opts: {
  key: string;
  exam_id: string;
  exam_name: string;
  stage: ExamProfile['stage'];
  paper: string;
  standard: string;
  partAMin?: number;
  scheme?: { url: string; note: string };
}): ExamProfile {
  return {
    key: opts.key,
    exam_id: opts.exam_id,
    exam_name: opts.exam_name,
    stage: opts.stage,
    paper: opts.paper,
    duration_min: 180,
    sections: [
      {
        id: 'part_a_language',
        name: 'Part A: General Tamil / General English',
        type: 'mcq_single',
        count: 100,
        marks_per_q: 1.5,
        negative_fraction: 0,
        options: 4,
        subjects: [LANGUAGE_SUBJECTS[0]],
        subject_choice: LANGUAGE_SUBJECTS,
        min_qualifying_marks: opts.partAMin,
        note: 'Tamil Eligibility-cum-Scoring Test (Type 2 paper) or General English (Type 1 paper). Check whether a separate minimum applies to Part A in the current notification.',
      },
      {
        id: 'part_b_gs',
        name: `Part B: General Studies (${opts.standard})`,
        type: 'mcq_single',
        count: 75,
        marks_per_q: 1.5,
        negative_fraction: 0,
        options: 4,
        subjects: TNPSC_GS_SUBJECTS,
      },
      {
        id: 'part_b_aptitude',
        name: 'Part B: Aptitude & Mental Ability (SSLC)',
        type: 'mcq_single',
        count: 25,
        marks_per_q: 1.5,
        negative_fraction: 0,
        options: 4,
        subjects: [APTITUDE],
      },
    ],
    not_known_option: true,
    unanswered_penalty: 0,
    qualifying: { total_min_marks: 90, counts_for_merit: true },
    languages: ['en', 'ta'],
    syllabus: [...languageSyllabus, ...tnpscGsSyllabus, aptitudeSyllabus],
    source: {
      url: opts.scheme?.url ?? TNPSC_SCHEME_URL,
      note: opts.scheme?.note ?? '200 questions, 300 marks, 3 hours, no negative marking; minimum qualifying 90 marks. "Answer not known" option and any blank-answer penalty must be confirmed from the latest notification.',
      verified: false,
    },
  };
}

export const SEED_PROFILES: ExamProfile[] = [
  tnpscLanguageGsAptitude({
    key: 'tnpsc_g4_written',
    exam_id: 'tnpsc_g4',
    exam_name: 'TNPSC Group 4 (CCSE-IV)',
    stage: 'written',
    paper: 'Single paper',
    standard: 'SSLC',
    partAMin: 60,
    scheme: {
      url: 'https://tnpsc.gov.in/static_pdf/syllabus/G4_Scheme_Revised_27012022.pdf',
      note: 'From TNPSC’s revised scheme of 27 January 2022: 200 questions, 300 marks, 3 hours, 90 marks to qualify. Part B is not marked unless Part A earns 40% (60 marks). Check the latest notification for changes, and for any penalty on blank answers.',
    },
  }),
  tnpscLanguageGsAptitude({
    key: 'tnpsc_g3_written',
    exam_id: 'tnpsc_g3',
    exam_name: 'TNPSC Group 3',
    stage: 'written',
    paper: 'Single paper',
    standard: 'SSLC',
  }),
  tnpscLanguageGsAptitude({
    key: 'tnpsc_g2_prelims',
    exam_id: 'tnpsc_g2',
    exam_name: 'TNPSC Group 2 / 2A (CCSE-II)',
    stage: 'prelims',
    paper: 'Preliminary paper',
    standard: 'Degree',
  }),
  {
    key: 'tnpsc_g1_prelims',
    exam_id: 'tnpsc_g1',
    exam_name: 'TNPSC Group 1 (CCSE-I)',
    stage: 'prelims',
    paper: 'Preliminary paper',
    duration_min: 180,
    sections: [
      {
        id: 'part_a_gs',
        name: 'Part A: General Studies (Degree)',
        type: 'mcq_single',
        count: 175,
        marks_per_q: 1.5,
        negative_fraction: 0,
        options: 4,
        subjects: TNPSC_GS_SUBJECTS,
      },
      {
        id: 'part_b_aptitude',
        name: 'Part B: Aptitude & Mental Ability (SSLC)',
        type: 'mcq_single',
        count: 25,
        marks_per_q: 1.5,
        negative_fraction: 0,
        options: 4,
        subjects: [APTITUDE],
      },
    ],
    not_known_option: true,
    unanswered_penalty: 0,
    qualifying: { counts_for_merit: false },
    languages: ['en', 'ta'],
    syllabus: [...tnpscGsSyllabus, aptitudeSyllabus],
    source: {
      url: TNPSC_SCHEME_URL,
      note: 'Qualifying screening test: 200 questions, 300 marks, 3 hours. Cut-off is set per recruitment.',
      verified: false,
    },
  },
  {
    key: 'upsc_cse_prelims_gs1',
    exam_id: 'upsc_cse',
    exam_name: 'UPSC Civil Services',
    stage: 'prelims',
    paper: 'General Studies Paper I',
    duration_min: 120,
    sections: [
      {
        id: 'gs1',
        name: 'General Studies Paper I',
        type: 'mcq_single',
        count: 100,
        marks_per_q: 2,
        negative_fraction: 1 / 3,
        options: 4,
        subjects: [...TNPSC_GS_SUBJECTS, 'Environment & Ecology'],
        note: 'Marking more than one option counts as a wrong answer.',
      },
    ],
    qualifying: { counts_for_merit: true },
    languages: ['en', 'hi'],
    syllabus: [
      { subject: 'Current Events', units: ['National and international importance'] },
      { subject: 'History & Culture of India', units: ['History of India'] },
      { subject: 'Indian National Movement', units: ['Freedom struggle'] },
      { subject: 'Geography', units: ['Indian and world geography'] },
      { subject: 'Indian Polity', units: ['Constitution, political system, Panchayati Raj, public policy, rights'] },
      { subject: 'Indian Economy', units: ['Economic and social development, poverty, inclusion, demographics'] },
      { subject: 'Environment & Ecology', units: ['Biodiversity and climate change'] },
      { subject: 'General Science', units: ['General science'] },
    ],
    source: {
      url: 'https://upsc.gov.in',
      note: '100 questions, 200 marks, 2 hours; one-third of the marks for a question deducted per wrong answer. Merit is decided on this paper.',
      verified: false,
    },
  },
  {
    key: 'upsc_cse_prelims_csat',
    exam_id: 'upsc_cse',
    exam_name: 'UPSC Civil Services',
    stage: 'prelims',
    paper: 'General Studies Paper II (CSAT)',
    duration_min: 120,
    sections: [
      {
        id: 'csat',
        name: 'CSAT',
        type: 'mcq_single',
        count: 80,
        marks_per_q: 2.5,
        negative_fraction: 1 / 3,
        options: 4,
        subjects: [APTITUDE, 'Comprehension', 'General English'],
      },
    ],
    qualifying: { percent_min: 33, counts_for_merit: false },
    languages: ['en', 'hi'],
    syllabus: [
      { subject: 'Comprehension', units: ['Reading comprehension', 'Interpersonal and communication skills'] },
      { subject: APTITUDE, units: ['Logical reasoning', 'Analytical ability', 'Decision making', 'Basic numeracy (Class X)', 'Data interpretation'] },
    ],
    source: {
      url: 'https://upsc.gov.in',
      note: '80 questions, 200 marks, 2 hours; one-third negative marking. Qualifying paper: minimum 33%.',
      verified: false,
    },
  },
];

// Bank prelims share one structure. Each section also has its own 20-minute limit in the
// real exam; the app times the paper as a whole.
export const BANK_SUBJECTS = ['English Language', 'Quantitative Aptitude', 'Reasoning Ability'];

function bankPrelims(key: string, exam_id: string, exam_name: string): ExamProfile {
  const section = (id: string, subject: string, count: number) => ({
    id, name: subject, type: 'mcq_single' as const, count, marks_per_q: 1, negative_fraction: 0.25, options: 5, subjects: [subject],
    note: 'Has its own 20-minute limit in the real exam.',
  });
  return {
    key, exam_id, exam_name, stage: 'prelims', paper: 'Preliminary exam', duration_min: 60,
    sections: [section('english', BANK_SUBJECTS[0], 30), section('quant', BANK_SUBJECTS[1], 35), section('reasoning', BANK_SUBJECTS[2], 35)],
    languages: ['en', 'hi'],
    syllabus: [
      { subject: BANK_SUBJECTS[0], units: ['Reading comprehension', 'Cloze test', 'Error spotting', 'Para jumbles', 'Fillers'] },
      { subject: BANK_SUBJECTS[1], units: ['Simplification', 'Number series', 'Data interpretation', 'Arithmetic', 'Quadratic equations'] },
      { subject: BANK_SUBJECTS[2], units: ['Puzzles and seating', 'Syllogism', 'Inequality', 'Coding-decoding', 'Blood relations', 'Direction sense'] },
    ],
    source: {
      note: 'Usual pattern: 100 questions, 100 marks, 60 minutes (20 per section), a quarter mark off per wrong answer. Check the current notification; patterns and cut-offs change each year.',
      verified: false,
    },
  };
}

SEED_PROFILES.push(
  bankPrelims('ibps_po_prelims', 'ibps_po', 'IBPS PO'),
  bankPrelims('ibps_clerk_prelims', 'ibps_clerk', 'IBPS Clerk'),
  bankPrelims('sbi_po_prelims', 'sbi_po', 'SBI PO'),
  bankPrelims('sbi_clerk_prelims', 'sbi_clerk', 'SBI Clerk'),
  {
    key: 'custom_blank',
    exam_id: 'custom',
    exam_name: 'My exam',
    stage: 'written',
    paper: 'Main paper',
    duration_min: 60,
    sections: [{ id: 'section_1', name: 'Section 1', type: 'mcq_single', count: 50, marks_per_q: 1, negative_fraction: 0, options: 4, subjects: ['General'] }],
    languages: ['en'],
    syllabus: [],
    source: { note: 'Your own pattern. Edit it to match the exam.', verified: false },
  },
);

export function getSeedProfile(key: string): ExamProfile | undefined {
  return SEED_PROFILES.find((p) => p.key === key);
}
