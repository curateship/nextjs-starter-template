# Timeline markers

There are no pins in Content. Tyler, 5 Dec 2026, at a named pin on the ruler:
"what the fuck? are you blind?", then "remove all the pin stuff". Timestamps
are typed into the description with Insert
([youtube-description.md](youtube-description.md)).

Gone: the pins on the ruler, the pin button, the M key, renaming and dragging
a pin, snapping to pins, pins in Undo and History, pins moving with a teaser
(a tool since removed) or Fix a word, and pins in an export. The Timestamps template section that
was built for them in the same task went too, before any template used it.

Two things stay, because stored data needs them:

- **Saved pins can still be read.** The timeline's `markers` field stays in
  the schema (`src/lib/video/timeline-markers.ts`), since a timeline is read
  strictly and a video saved with pins would not open without it. Nothing
  reads them, and the editor leaves them out of its next save, so a video's
  old pins go the next time it is changed.
- **The export's Intro record.** The render writes `[{ id: "intro", atMs: 0
  }]` into `video_render_jobs.markers` when it draws an intro, and nothing
  else. The subtitle file reads it to know to start later
  ([subtitles.md](subtitles.md)).
