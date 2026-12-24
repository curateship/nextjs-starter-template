# Lower wind noise

A clip's Sound card has **Lower wind noise**, below Clean up the voice, at
Light, Medium or Strong. Tyler, 8 Dec 2026: "Sound card, per clip". It takes
the low rumble of wind out of that clip's sound and leaves the voice
(`windFilter` in `src/lib/video/voice-clean.ts`).

Wind on a walk is rumble well under a voice, so the filter is a steep cut of
the low end. Measured on six seconds of rumble under 150 cycles a second and
a 300-cycle tone standing in for a voice:

| Strength | Rumble | Tone |
|---|---|---|
| Light | 8.4 dB quieter | no change |
| Medium | 15.4 dB quieter | 0.4 dB quieter |
| Strong | 25.0 dB quieter | 2.1 dB quieter |

Trim clips finds the windy stretches of a walk, and its **Lower wind** button
sets Medium on one stretch alone ([review-list.md](review-list.md)).

Strong thins a deep voice a little, so it is the one to listen to first.

## How it plays

It works the way Clean up the voice does
([clean-up-the-voice.md](clean-up-the-voice.md)). The export lowers the wind
itself. The preview plays a copy of the file's sound that the background
worker makes, and says "Getting the cleaned sound ready to play here" until it
arrives. With both switches on, one copy carries both, wind first, and its
state shows once, under the voice.

A copy is kept per file and recipe: "medium" for the voice alone, "w2" for
Medium wind alone, "medium+w2" for both (drizzle/0298 lets the table hold
them; applied locally only, and live needs it with the deploy that ships
this).

Fix a word's voice copy still uses only Clean up the voice.
