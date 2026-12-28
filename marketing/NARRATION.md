# Ilakku demo video: narration script

The video is `marketing/ilakku-demo-1080x1920.mp4`: vertical 1080×1920, 76 seconds, 30 fps, with original background music made for it (`ilakku-demo-music.wav`, no samples or licences involved). A lighter 720p copy is on the download site at `site/assets/demo.mp4`. The video files are kept out of git.

It works without a voice: every scene has big captions. With your voice over it, it lands much better.

## How to record

- Use your phone's voice recorder in a quiet room with soft things around (a bedroom, not a bathroom). Hold the phone a hand's width from your mouth, a little to the side.
- Read the whole script in **one take**, at a relaxed, smiling pace. Leave a one-second pause between scenes. Exact timing doesn't matter: I'll cut each line to its scene.
- Record two takes, and send the better one (any format: m4a, mp3, wav).
- Say the name as **Ilakku** (இலக்கு, "i-lak-ku").

## Script (about 170 words)

| Time | Scene on screen | Say |
| --- | --- | --- |
| 0:00 | 200 questions. 3 hours. One target. | Two hundred questions. Three hours. One target. |
| 0:05 | The logo writes itself; இலக்கு means target | Ilakku. In Tamil, it means target. |
| 0:10 | 01 · Your exam, set up | Pick TNPSC, UPSC or a bank exam, and its real pattern comes ready: subjects, marks and time. |
| 0:14 | 02 · Practise your way | Take a five-minute quiz, a past paper, or a full three-hour mock. |
| 0:19 | 03 · Answer by voice | It reads every question aloud. You just say "option B". |
| 0:24 | 04 · Fix every mistake | After each test, see where you stand, and practise only what you missed. |
| 0:29 | 05 · Know your weak spots | Accuracy by subject tells you where the next hour should go. |
| 0:34 | 06 · Stay motivated | Daily goals, streaks, and badges to collect. |
| 0:38 | Study in your mood | And study in your mood. |
| 0:41 | Feeling calm? Iyal | Feeling calm? Iyal keeps it soft and quiet. |
| 0:44 | Need a push? Seyal | Need a push? Seyal turns practice into a game. |
| 0:47 | Want it fun? Magil | Want it fun? Magil brings stickers and Kuri, your study buddy. |
| 0:50 | Chasing the top rank? Muthal | Chasing the top rank? Muthal is all scores and speed. |
| 0:55 | Privacy (the music goes quiet) | Your study stays on your phone. No account, no ads. |
| 1:00 | All in one app: the checklist | Everything you need, in one app. |
| 1:05 | Free. For every aspirant. QR code and Download | Free, for every aspirant. Scan the code, or visit ilakku-app dot onrender dot com, to download Ilakku for Android. |
| 1:10 | Logo · Your exam. Your target. | Your exam. Your target. |

## Mixing it in (I'll do this when you send the audio)

The voice goes on top, and the music drops under it whenever you speak:

```bash
ffmpeg -i ilakku-demo-1080x1920.mp4 -i voice.m4a -filter_complex \
  "[1:a]highpass=f=80,acompressor=threshold=-20dB:ratio=3,loudnorm=I=-16:TP=-1.5,asplit=2[v][key]; \
   [0:a]volume=0.9[m]; [m][key]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=400[duck]; \
   [duck][v]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k ilakku-demo-voice.mp4
```

Then the web copy is made again from it, at 720p.

## Where to post it

- YouTube Shorts, Instagram Reels and WhatsApp Status take it as it is (vertical, under 90 seconds).
- Keep the first 3 seconds: the hook is what stops the scroll.
- Put the download page link in the caption or bio: https://ilakku-app.onrender.com
