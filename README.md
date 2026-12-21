# Exam Prep: build step 1

This is the first build step from *Exam Prep App: Original Brief, Understanding and Plan*. It covers workspaces, exam profiles, and the pattern-driven test engine. To prove the engine before ingestion exists, it runs on a hand-built demo question set.

Stack: Expo SDK 58, Expo Router, expo-sqlite, TypeScript.

## Run it

```bash
npm install
npx expo start          # then press a (Android) or i (iOS), or scan the QR code with Expo Go
npm test                # unit tests for the profiles, matcher, paper builder, scoring, clock and 2025 paper
npm run typecheck
```

## Try this flow

1. **Create workspace.** Give it a name and a description, for example "TNPSC Group 4 with GS, aptitude and General English". The app suggests the exam and you confirm it. For exams with prelims and mains, it asks which stage. Then you pick the language paper (General English or General Tamil), review the pattern and create the workspace.
2. On the workspace home of a Group 4 workspace, tap **Load 2025 Group 4 paper** to add the real 200-question paper with TNPSC's final key. **Load demo questions** adds 39 TNPSC-style questions in Demo Set A and Demo Set B.
3. Tap **Start practice** and pick a mode:
   - Topic quiz, with a subject and a level
   - Mixed quiz
   - Paper-wise (the 2025 paper, or the demo sets)
   - Full mock
4. During the test you get:
   - a timer that auto-submits when time runs out, and pauses while the app is closed or in the background
   - the marking shown for each section
   - an "Answer not known" option on TNPSC papers
   - mark for review, and a grid of all questions
   - answers saved as you go, so a test resumes from the workspace if the app closes
5. The result screen shows:
   - score, accuracy and time
   - the qualifying check
   - a breakdown by section
   - a review of each question with the correct answer, an explanation, the source, a trust badge and the time spent
6. **Exam pattern:** open a paper to edit the duration, question counts, marks, negative marking or the not-known option, or reset it to the default.

## Layout

```
src/
  domain/              pure TypeScript, no React or SQLite (unit-tested)
    types.ts           ExamProfile, Question, Paper, Response, results
    registry.ts        UPSC + TNPSC Groups 1–4, stages → profile keys, exam matcher
    profile.ts         validation, totals, question → section mapping
    paperBuilder.ts    topic / mixed / paper-wise / full mock, seeded shuffles, shortfalls
    clock.ts           test clock that pauses while the app is closed
    scoring.ts         single + multi-answer MCQ, fill-in-the-blank, negative marking,
                       not-known option, blank penalty, trust levels, qualifying checks
  data/
    db.ts              SQLite schema + versioned migrations
    repo.ts            workspaces, profiles, questions (deduplicated by content hash), sessions, attempts
    seed/profiles.ts   seed exam profiles
    seed/sampleQuestions.ts  demo questions
    seed/tnpscG4_2025.*      real TNPSC Group 4 paper, 12 July 2025
  app/                 Expo Router screens
  ui/kit.tsx           shared components and theme
```

## Plan principles this step puts in code

- **The pattern is data.** Tests read `ExamProfile` JSON. Adding an exam means adding a registry entry and a profile, with no changes to the engine.
- **No live AI during a test.** Papers are built only from questions already in the bank.
- **Trust levels:**
  - Questions with an answer key are scored.
  - Questions marked "derived from your books" are scored and carry a badge.
  - Unverified questions appear in tests but never count toward the score.
- **Sources cited.** Every review shows its source. The demo set cites general references; imported questions will cite your own file and page.
- **Partial banks behave honestly.** When the bank is short of the real pattern, the app says so, scales the time, and labels the pass-mark check as indicative.

## Seed exam patterns: check before release

Every seed profile has `source.verified: false` and shows a warning in the app until a person has checked it against the latest official Scheme of Examination.

| Paper | Values seeded |
| --- | --- |
| TNPSC Group 4 / Group 3 | 100 language (Part A) + 75 GS + 25 aptitude; 1.5 marks each; 300 marks, 3 h; no negative marking; qualifying 90 |
| TNPSC Group 2 / 2A prelims | Same structure, with GS at degree standard |
| TNPSC Group 1 prelims | 175 GS + 25 aptitude; 300 marks, 3 h |
| UPSC GS Paper I | 100 questions, 200 marks, 2 h; one-third of the marks deducted per wrong answer |
| UPSC CSAT | 80 questions, 200 marks, 2 h; one-third negative; qualifying 33% |

Points to confirm:
- the "Answer not known" option and any penalty for leaving a question blank on TNPSC papers
- whether Part A of TNPSC papers has its own minimum mark
- the Group 3 pattern
- mains stages, which are listed in the registry but not seeded, because descriptive grading arrives in step 7

## The 2025 Group 4 paper

The paper was transcribed from TNPSC's scanned PDF and uses its **final** answer key, which differs from the answers ticked on the question paper for ten questions. In the final key, five questions accept any option.

- Subjects and difficulty levels are our own labels, not TNPSC's.
- Only the English text of the General Studies and aptitude questions is included.
- Underlined words are shown in [square brackets]. The figures in Q151 and Q189 are described in words.
- TNPSC does not publish explanations, so the review shows the answer and source only.

Sources: [question paper](https://tnpsc.gov.in/Tentative/Document/07_2025_GENEARAL_ENGLISH_GS.pdf), [final key](https://www.tnpsc.gov.in/Document/Answerkeyfinalresult/07_2025_CCSE_IV_FINAL_ANSWER_KEY.pdf). Check TNPSC's terms before you publish an app that includes its papers.

## Groq API key

Nothing in the app calls an AI model yet. For the import server in step 2, copy `.env.example` to `.env.local` and set `GROQ_API_KEY` and `GROQ_MODEL`. Keep the key on the server: anything named `EXPO_PUBLIC_...` is readable inside the installed app.

## What comes next (plan §3.12)

- **Step 2:** document import (PDF, PPT/PPTX, Word) through the system file picker, and an ingestion worker on the server that runs extract, OCR, clean, chunk and embed, with a review screen. The `documents` table already exists.
- **Step 3:** parsing papers into questions, matching answer keys, and filling `trust` and `source.year`. Paper-wise mode then lists real years automatically.
- **Step 4:** explanations with citations from your own books using RAG, and a gold set of 100 hand-checked questions.

Decisions recorded for this build: a server is used for ingestion, English comes first with Tamil later, and answers derived from your books count toward the score with a badge.
