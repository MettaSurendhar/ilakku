// Core domain types. Everything about how an exam is conducted lives in
// ExamProfile data, never in code, so new exams are added as JSON only.

export type QuestionType =
  | 'mcq_single'
  | 'mcq_multi'
  | 'fill_blank'
  | 'short_answer'
  | 'long_answer';

export type Stage = 'prelims' | 'mains' | 'written' | 'interview';

/** How a multi-answer MCQ is marked. */
export type MultiCorrectRule =
  /** Full marks only when the chosen set equals the correct set; otherwise negative. */
  | 'all_or_nothing'
  /** Proportional credit if no wrong option is chosen; any wrong option gives negative. */
  | 'partial_no_wrong';

export interface SectionRule {
  id: string;
  name: string;
  type: QuestionType;
  count: number;
  marks_per_q: number;
  /** Fraction of marks_per_q deducted for a wrong answer (UPSC prelims: 1/3). 0 = none. */
  negative_fraction: number;
  options?: number;
  multi_correct_rule?: MultiCorrectRule;
  /** Bank subjects that feed this section. Omit to accept any subject of the right type. */
  subjects?: string[];
  /**
   * Alternatives of which a candidate takes only one (General Tamil or General
   * English). `subjects` then holds the chosen one.
   */
  subject_choice?: string[];
  min_qualifying_marks?: number;
  note?: string;
}

export interface SyllabusSubject {
  subject: string;
  units: string[];
}

export interface ExamProfile {
  /** Stable key of the seed profile, e.g. "tnpsc_g4_written". */
  key: string;
  exam_id: string;
  exam_name: string;
  stage: Stage;
  /** Paper name when a stage has several papers (UPSC prelims GS I and CSAT). */
  paper: string;
  duration_min: number;
  sections: SectionRule[];
  /** Adds an "Answer not known" choice to every MCQ, as on TNPSC OMR sheets. */
  not_known_option?: boolean;
  /** Marks deducted for a question left completely blank. Default 0. */
  unanswered_penalty?: number;
  qualifying?: {
    total_min_marks?: number;
    percent_min?: number;
    counts_for_merit: boolean;
  };
  languages: string[];
  syllabus: SyllabusSubject[];
  source: { url?: string; note: string; verified: boolean };
}

export type TrustLevel = 'key_provided' | 'derived_grounded' | 'unverified';
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Citation {
  kind: 'book' | 'web' | 'news' | 'computed';
  title: string;
  /** Page, chapter, article number or section. */
  locator?: string;
  excerpt?: string;
  url?: string;
  date?: string;
  /** Imported file this comes from; the locator page opens in the reader. */
  document_id?: string;
  page?: number;
}

/** An AI explanation kept with the question. */
export interface AiExplanation {
  text: string;
  /** Pages of the user's own books it relied on. Empty when it came from general knowledge. */
  citations: { document_id: string; title: string; page: number }[];
  /** The AI doubts the official answer. */
  key_doubt?: boolean;
}

export interface QuestionSource {
  kind: 'pyq' | 'generated' | 'current_affairs' | 'sample' | 'manual';
  /** Label used by year-wise paper mode, e.g. "TNPSC Group 4 2024" or "Demo Set A". */
  paper_label?: string;
  year?: number;
  q_no?: number;
  /** Imported file and page the question was read from. */
  document_id?: string;
  page?: number;
}

/** One appearance of a question in a paper; repeated questions have several. */
export interface PaperAppearance {
  paper_label: string;
  year?: number;
  q_no?: number;
}

export interface Question {
  id: string;
  type: QuestionType;
  stem: string;
  options?: string[];
  /** Zero-based indexes of correct options (MCQ types). */
  correct_options?: number[];
  /** Accepted answers for fill-in-the-blank. */
  accepted_answers?: string[];
  /** Model answer or key points for descriptive types. */
  model_answer?: string;
  trust: TrustLevel;
  source: QuestionSource;
  /** Every paper this question appeared in. Filled from the bank; see appearancesOf. */
  appearances?: PaperAppearance[];
  subject: string;
  unit?: string;
  difficulty: Difficulty;
  explanation?: string;
  citation?: Citation;
  ai_explanation?: AiExplanation;
  /** Marks printed for a written-answer question. */
  marks?: number;
  /** The import may have misread it, so a key is not applied until a person has checked it. */
  doubtful?: boolean;
  /** When the user saved it for later; filled from the bank. */
  saved_at?: number;
}

export interface Response {
  selected?: number[];
  text?: string;
  not_known?: boolean;
  marked_for_review?: boolean;
  time_ms?: number;
}

export type ResultStatus =
  | 'correct'
  | 'partial'
  | 'wrong'
  | 'unanswered'
  | 'not_known'
  | 'pending_review';

export interface QuestionResult {
  question_id: string;
  section_id: string;
  status: ResultStatus;
  /** Marks this answer earns under the exam rules (can be negative). */
  marks: number;
  /** Max marks for this question. */
  max_marks: number;
  /** False for unverified questions and descriptive answers awaiting grading. */
  counted: boolean;
}

export type PaperMode = 'topic_quiz' | 'mixed_quiz' | 'full_mock' | 'year_paper' | 'custom';

export interface PaperItem {
  question_id: string;
  section_id: string;
}

export interface Shortfall {
  section_id: string;
  section_name: string;
  needed: number;
  available: number;
}

export interface Paper {
  mode: PaperMode;
  profile_key: string;
  title: string;
  duration_sec: number;
  items: PaperItem[];
  shortfalls: Shortfall[];
}

export interface SectionSummary {
  section_id: string;
  name: string;
  marks: number;
  max_marks: number;
  correct: number;
  partial: number;
  wrong: number;
  unanswered: number;
  not_known: number;
  pending_review: number;
  uncounted: number;
  min_qualifying_marks?: number;
  qualified?: boolean;
}

export interface SessionSummary {
  total_marks: number;
  max_marks: number;
  percent: number;
  accuracy: number;
  attempted: number;
  total_questions: number;
  sections: SectionSummary[];
  results: QuestionResult[];
  qualifying?: {
    rule: string;
    passed: boolean;
    /** True when the paper was a full mock with no shortfall; otherwise judged by percentage only. */
    exact: boolean;
  };
}
