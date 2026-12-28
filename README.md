# Ilakku (இலக்கு)

A study app for UPSC, TNPSC and bank exams. Import previous-year papers, answer keys and books, then practise by the exam's real rules, by touch or by voice.

**Download (Android):** https://ilakku-app.onrender.com · For learners: [INSTALL.md](INSTALL.md), [FAQ.md](FAQ.md), [PRIVACY.md](PRIVACY.md).

Stack: Expo SDK 58, Expo Router, expo-sqlite, TypeScript. A small Node server on your computer reads files and calls Groq.

## Run it

```bash
npm install
cp .env.example .env.local   # then put your Groq keys in .env.local
npm run dev                  # starts the import server and Expo; scan the QR code with Expo Go
```

The phone and the computer must be on the same Wi-Fi. Use Node 22.13 or newer (`.nvmrc` pins 26).

```bash
npm test                # app logic
npm run test:server     # import server
npm run typecheck
```

`npm start` runs the app alone. Everything except importing, AI and voice answers works without the server.

## What it does

| Area | Features |
| --- | --- |
| **Practise** | Quick quiz, mixed quiz, previous-year papers, full mock, past mistakes, saved questions |
| **During a test** | Pausing timer, mark for review, save, list of all, marked or unanswered questions, answers saved as you go |
| **Voice** | Reads questions aloud, accepts spoken answers and commands, hands-free mode, dictation for written answers |
| **Library** | Import papers, keys and books (PDF, scans, Word, PowerPoint, text, photos), read, search, listen |
| **Answers** | Match a key to a paper; edit any question or set its answer yourself |
| **AI** | Explanations with links to pages in your own books, quizzes made from chosen pages, marking of written answers |
| **Progress** | Accuracy by subject, weak subjects, last 7 days, all tests |
| **Backup** | One file with everything, to restore on another phone |

Voice commands: "option B", or the option's own words, "next", "previous", "not known", "mark for review", "repeat", "go to question 12", "submit" (asks you to confirm by touch), "stop".

## How importing works

1. The phone sends the file to the server.
2. The server takes the text of each page. Scanned pages are read on your computer with Tesseract, in English and Tamil, at no cost.
3. For papers, AI finds the questions, options, subject and difficulty. English scans are read from the page picture; Tamil from the recognised text, because the picture model garbles Tamil.
4. The phone copies results as they arrive and keeps **only text**, with the file name, title, year and page numbers. The server then deletes the file.

Safeguards:

- An imported question has no answer until you add a key or set one, and is never scored before that.
- Questions that look misread (a missing option, repeated options, words not on the page) are held back from the key and listed under **Questions → To check**. A misread option would otherwise shift the letters and make a wrong answer look official.
- A quiz question made from a book is kept only if the sentence it quotes is really on that page.

Known limits:

- Handwritten ticks and match tables can still cause a wrong digit or word that nothing flags. Look through a new paper once.
- Tamil scans have more slips than English ones.
- Pictures and diagrams are not kept.

## Groq limits

On the free plan each model allows 100 requests and 200,000 tokens a day, and the picture model writes 1,000 tokens a minute. In practice:

- a scanned paper takes about 1 minute for every 3 pages
- voice allows about 100 spoken answers a day
- when a day's limit runs out, the import pauses and continues by itself later

On a paid plan, set `GROQ_VISION_TOKENS=6000` in `.env.local`. Other settings: `GROQ_MODEL`, `GROQ_FAST_MODEL`, `GROQ_VISION_MODEL`, `GROQ_VOICE_MODEL`, `SERVER_PORT`.

The server makes a random access token in `.env.development.local`, so other devices on the Wi-Fi cannot use your quota. Never name the Groq key `EXPO_PUBLIC_...`: anyone who installs the app could read it.

## Layout

```
src/
  domain/      pure TypeScript, unit-tested: exam rules, papers, scoring, clock, progress, search, voice commands
  data/        SQLite schema and queries, library, import sync, server client, AI features, backup
  state/       app-wide React state: imports, settings, workspace data
  voice/       speech and recording
  ui/          shared components
  app/         screens (Expo Router)
server/
  index.js     HTTP API
  lib/         file reading, question and key finding, Groq client, background jobs, AI prompts
```

An exam's pattern is data: tests read `ExamProfile` JSON. Adding an objective exam means adding an entry in `domain/registry.ts` and a profile in `data/seed/profiles.ts`.

## Exam patterns: check before release

Every built-in pattern has `source.verified: false` until a person compares it with the latest notification. Group 4 follows TNPSC's [revised scheme of 27 January 2022](https://tnpsc.gov.in/static_pdf/syllabus/G4_Scheme_Revised_27012022.pdf), including the 60-mark minimum in Part A. The others are unchecked.

## The built-in 2025 Group 4 paper

Transcribed from TNPSC's scanned PDF, with its **final** key, which differs from the answers ticked on the question paper for ten questions. In the final key, five questions accept any option.

- Subjects and difficulty levels are our own labels.
- Only the English text of General Studies and aptitude is included.
- Underlined words are in [square brackets]; the figures in Q151 and Q189 are described in words.

Sources: [question paper](https://tnpsc.gov.in/Tentative/Document/07_2025_GENEARAL_ENGLISH_GS.pdf), [final key](https://www.tnpsc.gov.in/Document/Answerkeyfinalresult/07_2025_CCSE_IV_FINAL_ANSWER_KEY.pdf). Check TNPSC's terms before publishing an app that includes its papers.

## Hosting and the APK

The app keeps its data on the phone. The server is hosted so that imports, AI, voice and usage records work anywhere.

| Part | Where | Free plan |
| --- | --- | --- |
| Server | Render web service (Docker, `render.yaml`) | Would sleep after 15 minutes idle; a cron-job.org job opens `/usage` every 10 minutes to keep it awake. One always-on service uses about 744 of the 750 free hours a month |
| Download site | Render static site (`site/`, set up by hand) | Free on a CDN; never sleeps |
| Import jobs and usage | Neon Postgres (`DATABASE_URL`) | 0.5 GB; survives the server restarting |
| APK | Expo EAS (`preview` profile) | Builds in the cloud and gives a download link |

1. Copy `.env.example` to `.env.local` and fill it in. Each line says what goes there and where to get it.
2. Push this repo to GitHub. In Render, choose **New › Blueprint** and pick the repo; it reads `render.yaml`. In the service's **Environment** tab, set `DATABASE_URL`, `GROQ_API_KEYS`, `SERVER_TOKEN` and `USAGE_KEY` to the values in `.env.local`. Render shows the server address, like `https://ilakku-server.onrender.com`. To keep it awake, add a free job at cron-job.org that opens `https://ilakku-server.onrender.com/usage` with GET every 10 minutes, and notifies you after 3 failures.
3. Give the build that address and token, then build:

   ```bash
   npx eas-cli env:create --environment preview --name EXPO_PUBLIC_SERVER_URL --value https://<your-service>.onrender.com --visibility plaintext
   npx eas-cli env:create --environment preview --name EXPO_PUBLIC_SERVER_TOKEN --value <SERVER_TOKEN> --visibility sensitive
   npx eas-cli build -p android --profile preview
   ```

The token is inside the APK, so anyone who unpacks the APK could use the server. The fair-use limits below cap what any one phone or network can spend; a store release still needs real sign-in. (`scripts/deploy_server.py` deploys to a Hugging Face Space instead, which now needs a PRO plan.)

## The download site

**https://ilakku-app.onrender.com** is a separate static site in `site/`, served by Render's CDN. It never sleeps and needs no cron job; the server's `/` redirects to it.

- **Content lives in `site/data.js`**: every heading, feature, theme, FAQ answer and link. `index.html`, `style.css` and `script.js` don't need to change for routine edits.
- **Look:** the app's own brand: warm cream with gold and magenta (plum in dark mode), Baloo Thambi 2 for headings (it has Tamil) and Inter for text, chunky app-style buttons.
- **Sections:** hero with floating phones and stickers, a strip of exam names, "How it works" (three steps that light up as you scroll while a phone follows), six feature cards with a phone peeking out, the four themes in their own colours and fonts (light and dark), the demo video, privacy, download with a QR code and install steps, FAQ, and the creator card. Light and dark, remembered per browser.
- **Version and APK:** the site reads `GET /release.json` from the server (public, with CORS): the version, "what's new" and the APK link of the latest release published on the owner page. Fill in the APK link on every release. If the server can't be reached, `apkFallback` and `versionFallback` in `data.js` are used, so update them when you build a new APK. `GET /download` on the server also redirects to the latest APK.
- **Screenshots:** `site/assets/shots/`, WebP at 585 px wide, taken from the web build at 3x. Replace a file with the same name to update it.
- **Render settings** (made by hand, not in `render.yaml`): Root Directory `site`, Build Command `echo "Nothing to build"`, Publish Directory `./`. Under **Settings › Headers**, on `/*`: `Content-Security-Policy` = `default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; media-src 'self'; connect-src 'self' https://ilakku-server.onrender.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`, `X-Content-Type-Options` = `nosniff`, `Referrer-Policy` = `strict-origin-when-cross-origin`; on `/assets/*`: `Cache-Control` = `public, max-age=86400`.
- **QR code:** `site/assets/qr.svg` opens https://ilakku-app.onrender.com (the same one is in the demo video).
- The demo video, its script and how to add a voice: [marketing/NARRATION.md](marketing/NARRATION.md).

If the site's address ever changes, update `SITE_URL` on the server, the `og:` links in `site/index.html`, the QR code, and the links in these docs.

## Fair use

The free Groq plan is shared by every phone, so the server gives each phone a daily share. Phones send their random install id as `X-Install-Id` (from release 7, 1.6); the server keeps only counts, in memory, under a one-way code, for a day. A network address has a larger limit, which also covers older apps without the id and anyone sending made-up ids. Over the limit, the app shows "You've used today's … Try again after …".

| Kind | Per phone a day | Per address a day | Settings |
| --- | --- | --- | --- |
| AI answers (`POST /ai/*`) | 60 | 300 | `LIMIT_AI_PER_DAY`, `LIMIT_AI_PER_ADDRESS` |
| Voice answers (`POST /voice`) | 150 | 600 | `LIMIT_VOICE_PER_DAY`, `LIMIT_VOICE_PER_ADDRESS` |
| Imports (`POST /jobs`) | 10 | 40 | `LIMIT_IMPORTS_PER_DAY`, `LIMIT_IMPORTS_PER_ADDRESS` |

## Usage

Phones send anonymous usage records: which features are used, the phone's make, model, OS version, theme, language and timezone, time spent in the app, and a random install id that the server keeps only as a one-way code. Never names, answers, questions or IP addresses. Usage is always on (there is no switch); learners can read what is sent in **Settings › Privacy** ([PRIVACY.md](PRIVACY.md) says the same; keep the three in step). Records older than a year are deleted.

The numbers are for the owner only, on a web page the server serves: **https://ilakku-server.onrender.com/usage**.

- Enter the `USAGE_KEY` to open it. The key stays in that browser tab, and closing the tab signs you out.
- After 10 wrong keys from one address, that address waits 15 minutes.
- **Usage** shows active and new installs per day, features, devices, versions, themes, languages and the latest actions, with a CSV download for keeping as proof.
- To keep your own test phones out of the numbers, press **Don't count** on their row under **People** (match them by device and last seen: open the app on the phone, then reload the page). They move to **Not counted**, where **Count again** undoes it; their records are kept.
- **Updates** publishes a release to every app (see below).

Server routes: `POST /usage` (records, with the app token). The owner page is `GET /usage`, and its API, all needing the `X-Usage-Key` header, is `GET /usage/api/log`, `GET /usage/api/log.csv`, `GET /usage/api/release` and `POST /usage/api/release`.

## Sending an update

Every app checks the server when it opens. If a newer release is published, it shows a popup with what's new, **Update** and **Later**. **Update** downloads it straight away. **Later** offers it again the next day. Phones still in the first-time guide don't see it.

- **Settings › Check for updates** opens the popup any time a newer release exists, even after **Later**.
- **Required update**, a checkbox when publishing, removes **Later**. The popup can't be closed until the person updates, and it shows even during the first-time guide. Use it for an important fix, or a change older versions can't work with. Only phones on release 5 (1.4) or later enforce it.

1. Raise `RELEASE` by one in `src/release.ts`, and set `VERSION_NAME`, for example `1.7`. Set the same two values in `app.json` as `version` and `android.versionCode`; a test fails if they differ. Android shows `version` in the phone's app settings, and a new APK only installs over an older one with a higher `versionCode`.
2. Send the update in one of two ways:
   - **Most changes** (screens, text, fixes) go over the air. The app restarts into the new version with no install:

     ```bash
     npx eas-cli update --channel preview --environment preview --message "1.1"
     ```

   - **Native changes** (a new Expo SDK, a new native library, or a new permission) need a new APK. Raise `runtimeVersion` in `app.json` (it is `"1.0.0"`, the runtime of every APK so far), so older APKs stop taking over-the-air updates meant for the new one. Then run `npx eas-cli build -p android --profile preview` and copy the APK link. **Update** downloads it in the app and opens Android's installer, where the person confirms the install.
   - A new APK **without** native changes (for example, so new downloads show the right version) keeps `runtimeVersion` as it is: it takes the same over-the-air updates as the older APKs.
3. Open **https://ilakku-server.onrender.com/usage**, enter the `USAGE_KEY`, and fill in **Updates › Publish an update**:
   - the same release number;
   - the name;
   - one point per line;
   - the APK link of the newest APK. The download site's button uses it, and phones that can't take the update over the air download it.

Only APKs built with `expo-updates` can take over-the-air updates. Phones on an earlier APK need the next one installed once. EAS Update's free plan covers 1,000 people a month who download an update.

Phones read the latest release from `GET /release`, with the app token.

## Before a store release

- Add real user accounts to the server. The shared token is inside the app, so it does not protect a public server.
- Have a person verify the exam patterns.
