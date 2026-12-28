# Privacy in Ilakku (இலக்கு)

Last updated: 28 December 2026 (app version 1.6)

Ilakku is a study app. It has no accounts and no ads, and it keeps your study on your phone. This note says exactly what leaves the phone, and why. The same points are in the app under **Settings › Privacy**, and on the download page.

## Kept on your phone

- Your exams, questions, answers, tests, notes and progress are stored only on your phone.
- Uninstalling the app can delete them. To keep them, or to move to a new phone, use **Settings › Save a backup**, and later **Restore from a backup**. The backup is a file you keep; it isn't sent anywhere by the app.

## Anonymous usage

The app sends short records of which features are used and for how long, for example "started a quiz" or "opened the library". They help decide what to improve.

Sent with them:

- a random id made on your phone when the app is first opened
- the phone's make, model and Android version
- the app version, theme, language and time zone

Never sent: your name, phone number, contacts, location, answers, questions, notes or files.

- The server stores only a one-way code of the random id, so the records can't be matched back to it.
- Records are deleted after a year.

## Imports, AI and voice

These features need the internet:

| When you… | What is sent | What is kept |
| --- | --- | --- |
| Import a paper, key or book | the file | The file is deleted once read. The text and questions found are kept until your phone has copied them, and at most 7 days. |
| Ask for an explanation, make a quiz from a book, or mark a written answer | the question or the text needed | Nothing after the answer comes back. |
| Answer by voice | the recording | Nothing; it is turned into text and not kept. |

They go to the Ilakku server and to [Groq](https://groq.com/privacy-policy/), the AI service it uses.

These requests also carry the random id, so the server can share the free AI fairly: each phone gets a number of AI answers, voice answers and imports a day. Only counts are kept, in the server's memory, for a day.

## Updates

When the app opens, it asks the Ilakku server whether a newer version is out. Updates are delivered by [Expo](https://expo.dev/privacy), the service the app is built with, which sees the request like any download.

## The web version

The web version keeps your study in your browser and sends no usage records, answers or files. Clearing the browser's data deletes your study, so save a backup in **Settings**. As with any website, the company that hosts it sees the request when the page loads. Imports, AI and voice answers are only in the Android app.

## Questions

Write to the contact on the download page: https://ilakku-app.onrender.com/#creator
