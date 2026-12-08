# The Tools panel

The Tools button on the editor's left menu opens one list of tools:
Captions, Tighten, Another language, Clip preview, Review, Transcript and
Description. The first three open their windows. Clip preview, Review,
Transcript and Description open in the panel itself, with an arrow in the heading back to the
list.

Tyler, 6 Dec 2026: "Change the rail panel "Ai tools" to just "Tools". Move
the discription feature from subtitles rail panel to it. Also move
transcript rail panel features to it". They first came in as three tabs,
which at the panel's narrowest turned into an icon dropdown, and he asked
"Why is the 2 new thing has to be in a dropdown and not part of the tools".
So they are two more tools in the list. The task is
`workspace/tasks/Polish/08-tools-panel-and-polish-round-24.md`.

## What is in it

- **Captions** ([caption-look.md](caption-look.md),
  [word-by-word-captions.md](word-by-word-captions.md)) and **Tighten** came
  from the Transcript panel's "Whole video" card. Tighten works on one clip:
  the picked one, or the longest clip with sound.
- **Another language** ([another-language.md](another-language.md)) was one
  of the AI tools panel's two tiles. The other, Teaser, was removed on 8 Dec
  2026 (Tyler: "We need to remove this ai teasser feature").
- **Clip preview** ([clip-preview.md](clip-preview.md)) puts the moments you
  pick with the playhead at the start of the video. It opens in the panel, not
  a window, so the timeline stays free to move the playhead on.
- **Review** ([review-list.md](review-list.md)) lists the stretches of a
  walk worth cutting, found by the scan or marked with I and O, with Cut and
  Keep. It opens in the panel for the same reason as Clip preview.
- **Transcript** is the old Transcript panel's "This clip's words": the
  picked clip's words, to search, cut or fix
  ([saved-transcripts.md](saved-transcripts.md), [fix-a-word.md](fix-a-word.md)).
- **Description** is the video's YouTube description
  ([youtube-description.md](youtube-description.md)), which was the
  Subtitles panel's second tab.
- **Each tile's line fits in two lines** in the narrowest panel at 1280 and
  1440. The longer lines ran to five.

## How it behaves

- **The editor holds what is open.** Leave Tools for another panel and come
  back, and the same list, Transcript or Description shows.
- **Transcript and Description stay drawn while the list shows,** so words a
  clip already showed, or a run picked for a cut, are still there after the
  arrow back and in again. Shutting the Tools panel lets them go.
- **What the AI can use is read once** for the panel, not once per tool.
- **A read-only editor** stops Captions, Tighten and Another language before
  their windows open, as before, and Clip preview refuses each change.
  Transcript and Description open.
- **A guest sent from Project** sees Tools as the description alone, with no
  list and no arrow, as they had it inside Subtitles. No templates and no AI
  ([video-project-guests.md](video-project-guests.md)).
- **Its stored id is still `ai`,** as Elements kept `text`, so nothing that
  names the panel changed.

## The Transcript

- **The card is named after the picked clip,** for example "Interview.mp4",
  and "Words" while no clip is picked.
- **The word being said is marked** while the video plays, and the list
  scrolls to keep it in view.
- **A click on a word moves the playhead to it** and starts a pick.
  Shift-click widens the pick without moving the playhead.
- **Escape lets go of a picked run,** and only that. Without a pick, Escape
  does what it does in the rest of the editor: it lets go of the clip.
- **Enter in "Find what was said"** goes to the first place.
- **Cut says how much it takes out,** "Cut 2 words · 1.4s", measured after
  the cut lands on the quiet either side.
- **"Transcribe again", which always pays,** is in the ⋮ at the end of the
  heading, away from Cut and Fix. It shows once a clip's words are showing.
- **"Listening…" counts the time so far,** as the Captions and Tighten
  windows do.

## The code

- `src/components/video-editor/studio-tools-panel.tsx`: the list and the
  four places it opens.
- `src/components/video-editor/studio-transcript-panel.tsx`: the Transcript.
- `src/components/video-editor/subtitles-description.tsx`: the Description.
- `src/components/video-editor/tools-panel.test.tsx`: the tests.
