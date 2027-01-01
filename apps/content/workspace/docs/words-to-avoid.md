# Words to avoid

One list of words the app marks wherever they turn up in a video's own words.
It came from Tyler's rule of 18 Dec 2026: "Remove any mentions of when (date)
the video was filmed from captions to discriptions". He used to have to spot
those words himself.

**It only marks.** An export or a post never waits for it.

## Where it looks

Tyler, 19 Dec 2026, picked four places: "Subtitles, Description, Video's name,
Text on the picture".

- **Subtitles:** the line joins Needs fixing in Tools → Subtitles, with the
  words named: "Word to avoid: December" ([subtitles.md](subtitles.md)).
- **Description:** named under the box in Tools → Description, as it is typed.
- **The video's name:** named under the box wherever the name is changed: the
  editor's heading, Rename, and the name in the video's right panel.
- **Text on the picture:** named under the words of the text clip picked, in
  the right panel.
- **The Export window** names every word found and which of the four places it
  is in, so a name or a text clip made long ago is not missed. It says nothing
  when there are none.

A guest sees the same marks and cannot change the list.

## The list

Settings → App settings → **Words to avoid**, after Subtitles, one word or
phrase a line. It saves as it is typed.

- **It starts as "Dates and stale words"** (Tyler, 19 Dec 2026): the twelve
  months, "coming soon", "on now", "this year's" and "biggest ever".
- **Any year** is a tick, on to start with. It marks every year from 2000 to
  2099, so the list needs no new year each January.
- **Once saved, the list is exactly what is in the box.** An emptied one stays
  empty and marks nothing.
- **The limits** are the Banned words' own: 200 words, 60 characters each.
  Leaving the box with a list that breaks one says why under it, and the
  reason stays until the list is right. Nothing is saved until then.

**Not the Banned words.** Those, in the ⋮ of Projects, under Scripts, are only for a script
an AI voice reads out ([script-check.md](script-check.md)).

## What counts as a match

`src/lib/video/words-to-avoid.ts`, the one check every place uses:

- **Whole words only:** "Mayor" is not "May", and 12026 is not a year.
- **Capitals do not matter,** except for "May" and "March", which are ordinary
  words too. "You may" is not marked; a sentence that starts with "May" is.
- **A phrase** is found across two spaces or a line break, and with a straight
  or a curly apostrophe.

## Where it is kept

`video_settings.words_to_avoid` (drizzle/0317), one for the install. Empty
means never saved, so the starting list applies.
