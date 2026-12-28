# Ilakku demo video: narration script

The video is `marketing/ilakku-demo-1080x1920.mp4`: vertical 1080×1920, 63 seconds, 30 fps, with original background music made for it (`ilakku-demo-music.wav`, no samples or licences involved). A lighter 720p copy is on the download page at `/home/demo.mp4`. The video files are kept out of git.

It works without a voice: every scene has big captions. With your voice over it, it lands much better.

## How to record

- Use your phone's voice recorder in a quiet room with soft things around (a bedroom, not a bathroom). Hold the phone a hand's width from your mouth, a little to the side.
- Read the whole script in **one take**, at a relaxed, smiling pace. Leave a one-second pause between scenes. Exact timing doesn't matter: I'll cut each line to its scene.
- Record two takes, and send the better one (any format: m4a, mp3, wav).
- Say the name as **Ilakku** (இலக்கு, "i-lak-ku").

## Script (about 150 words)

| Time | Scene on screen | Say |
| --- | --- | --- |
| 0:00 | Words on dark: TNPSC. UPSC. Bank. 200 questions. 3 hours. | TNPSC. UPSC. Bank exams. Two hundred questions, three hours. Are you ready? |
| 0:04 | The logo writes itself | Meet Ilakku. Your exam. Your target. |
| 0:09 | Choosing the exam pattern | Pick your exam, and its real pattern comes set up: subjects, marks and time. |
| 0:13 | The Practise page | Take a five-minute quiz, a past paper, or a full three-hour mock. |
| 0:17 | A question, then the voice buttons | Answer by touch… or keep your hands free. It reads every question aloud; you just say "option B". |
| 0:24 | The result page | After every test, see where you stand, and practise just the ones you got wrong. |
| 0:28 | Progress | Know exactly which subjects need you most. |
| 0:33 | Badges and confetti | Set a goal, keep your streak, and collect badges on the way. |
| 0:37 | Four themes flip from light to dark | Make it yours with four themes: calm Iyal, game-like Seyal, fun Magil, and Muthal for toppers. In light or dark. |
| 0:44 | Privacy (the music goes quiet) | Your study stays on your phone. No account. No ads. And anonymous usage you can switch off. |
| 0:50 | Free for every aspirant, 200 · 9 · 0 | Free for every aspirant. Online or offline. |
| 0:55 | Download button and address | Download Ilakku free for Android, at ilakku-server dot onrender dot com. |
| 0:59 | Logo | Your exam. Your target. |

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
- Put the download page link in the caption or bio: https://ilakku-server.onrender.com
