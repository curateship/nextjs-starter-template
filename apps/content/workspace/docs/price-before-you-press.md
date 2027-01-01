# The price before you press

The AI buttons in the editor say what a press will cost on the button itself,
for example "Write captions · about 2¢". Tyler chose "on the button itself" on
18 Oct 2026. The figure changes the moment another AI is picked in the window,
and it reads "no charge" when nothing will be spent.

Once one of these windows is working, it stays open until the answer lands.
Cancel greys out, and Escape or a click outside does nothing. Closing it used
to leave the request running, so the charge and the captions still arrived
after the window was gone. This covers Captions, Read a script with AI
(reading aloud and Check it) and Tighten. Hook did the same until it was removed on
5 Nov 2026.

## Where a button is too narrow for its price

Where a button and its price do not fit the narrowest panel, the price moves
into the line right by the button, still before you press: Polish/03 Part 11
did this for Research's foot buttons and Polish/04 Part 2 for the trackers'.
Since polish batch 15 so do the Thumbnail panel's ideas ("Reads the script,
the transcript and a frame every 5 seconds, for about 1¢.") and an Assets
extra's Draw with AI ("…from the description, for $0.04.").

## When the price cannot be read

Analyse with AI and an Instagram or TikTok account's Find formats say "The
price could not be read." with Try again, in the price's place, and the button
still works (`price-unread.tsx`). Until 19 Dec 2026 the price was left out and
nothing said so (Tyler, picking "AI buttons always show their price").

## What each button says

- **Captions, "Write captions":** writing down the whole recording behind the
  talking clip, the first time. Once the recording is kept
  ([saved-transcripts.md](saved-transcripts.md)) it reads "Write captions ·
  no charge". In the panel the price is on a line of its own until the heading
  has room for both.
- **Transcript (Tools panel):** "Write it down · about 2¢" the first time,
  "Show the words · no charge" once the recording is kept, and "Transcribe
  again · about 2¢" in its ⋮, which always pays.
- **Languages, "Translate":** writing down the talking, unless it is
  kept or already in the window, plus translating it, plus translating the
  video's subtitles when it has any ([subtitles.md](subtitles.md)). "Read it
  aloud" carries the voice's price, worked out from the real translation. In
  the panel the price is on the line under the heading.
- **Description, "Write with AI":** "about 1¢" under the heading, the saved
  writer's price for up to 6,000 characters of what is said and about 400
  tokens a section back ([youtube-description.md](youtube-description.md)).

- **Blur that follows and Find faces:** a picture every half second of the
  blur, at 1,120 tokens each, on Gemini Flash ([blur.md](blur.md)).
- **Hooks' Write hooks like this and Formats' Write a script:** "Write 5
  hooks · about 1¢" and "Write · about 1¢", the saved writer's price
  ([library.md](library.md)).
- **Make a carousel,** on a vault idea, a hook and an analysed found video:
  "Make a carousel · about 2¢", the saved writer's price for the words sent
  and about seven slides back (`useCarouselAction` in `viral/idea-actions.tsx`).
- **Ideas, in the Commenting block's ⋮** on the Projects dashboard: "Reddit
  ideas · about 1¢", the saved writer's price for about 4,000 characters in and
  1,200 tokens of ideas back ([commenting.md](commenting.md#the-commenting-block)).
- **Picture changes and the Thumbnail board:** the picture model's price
  times the versions a press makes, for example "Make it · $0.27" for four
  Nano Banana 2 pictures. Ideas, the check and Copy a style are priced at
  1,120 tokens a picture; the titles and translations at the saved writer's
  price ([thumbnails.md](thumbnails.md)).

## How it is worked out

The functions are in `src/lib/video/ai-estimates.ts`. The prices come from the
shell's list in `src/lib/ai/ai-models.ts`, which Video reads and never edits.
It is the same pattern as the Read a script with AI window's script check
([script-check.md](script-check.md)).

- **Whisper:** the minutes it will listen to times $0.006, overlap included.
  Four minutes is 2.4¢.
- **Gemini writing down:** 32 tokens for every second of sound in, about
  1,920 tokens of words out for every minute, at $0.75 and $3.75 a million.
  A minute is about 0.9¢.
- **A writer:** the instructions and the words sent, at four characters a
  token, plus what the writer answers with, thinking included. GPT-5 mini's
  answer is measured. Gemini's and Claude's are estimates until a run is
  measured with each.
- **A translation not yet written down:** the lines are guessed from how long
  the talking runs, at 900 characters a minute.
- **A voice:** the characters times that voice's price. ElevenLabs reads with
  the model saved with the usual voice, and an OpenAI voice is priced as
  `gpt-4o-mini-tts`. An OpenAI voice also adds Whisper's minutes for timing
  its words, guessed at 900 characters a minute: 900 characters is 1.35¢ for
  the voice and 0.6¢ for Whisper.
- **What it matches:** the figure is what the AI meter will record for the
  run, and the meter rounds each call to whole cents on `/admin/ai`. So 0.3¢
  shows there as 0¢.

## Checked against the meter

Run on this Mac on 19 Oct 2026, with the OpenAI key.

| Run | The button said | The meter recorded |
| --- | --- | --- |
| Transcript, a 4-minute file, Whisper | about 2¢ | 2¢, 4 minutes |
| The same file again | no charge | nothing |
| Captions on that file | no charge | nothing |
| Captions, a 25-minute file, Whisper | about 15¢ | 15¢, 25.2 minutes |
| Hook, GPT-5 mini | about 0.3¢ | 186 tokens in, 863 out, about 0.18¢ |
| Languages, eight short lines, GPT-5 mini | about 0.7¢ | 210 tokens in, 615 out, about 0.13¢ |

- **GPT-5 mini's thinking figures were set from those two runs:** 900 tokens
  for a hook and 800 for a translation. The Hook button then said about 0.2¢
  for the same run, until Hook was removed on 5 Nov 2026.
- **The translation guess was off on that run** because the 4-minute test file
  has almost no speech in it. Whisper heard "You" eight times. The guess
  assumes four minutes of real talking. Once the lines are in the window the
  figure is worked out from them.
- **Not checked:** Gemini, because the local key is over its allowance; Claude;
  and an ElevenLabs voice read aloud.

## Where it is not shown

- **On a phone.** The editor has no panel rail at phone width, so these
  windows only open on a wider screen.
- **When no key is saved** for any AI that could do the job. The button shows
  its plain label, and pressing it says which key to add.
