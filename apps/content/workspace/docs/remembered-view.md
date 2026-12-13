# The editor remembers where you were

Close a video and open it again, and it comes back as you left it: the
playhead on the same moment of the video, and the timeline at the same zoom,
scrolled to the same place, with the same clips picked, and the Media panel
showing the same files. The server keeps a copy, so another computer opens
the video the same way. Which video a project opens on is remembered on the
server too (`project-videos.md`).

## What is remembered

- **Not the left panel.** The first video a visit opens starts on Media,
  and one switched to from the Videos tab on Videos (Tyler, 5 Dec 2026; it
  was Videos for every video from 1 Nov 2026), so the panel last open is not
  kept ([project-videos.md](project-videos.md)). Make this a template opens
  on Copy instead (`?panel=copy`). A record saved with
  a panel in it is read as the timeline alone.
- **The playhead:** the moment of the video you were on, so the picture above
  the timeline shows the same frame. A project that has since got shorter
  opens with the playhead at its end.
- **Zoom:** how far the timeline is zoomed in.
- **The playback speed:** 1×, 1.5×, 2× or 0.5×, as the speed button under the
  picture last left it (Polish/14 Part 18). A file shown in the player still
  starts at 1× of its own ([media-preview.md](media-preview.md)). A record
  from before the speed was kept opens at 1×, and a speed that could not be
  used is dropped alone.
- **Scroll:** where the timeline is scrolled to, across and down.
- **The clips picked:** every clip of a group picked with Shift or Cmd comes
  back, and the inspector shows the last one picked, as before the editor
  closed (polish batch 2, 7 Dec 2026). Until then a group came back as just
  its last clip; a record from before then opens the video the ordinary way,
  once.
- **The Media panel's Show row:** This video only, All files or a
  collection (Tyler, 5 Dec 2026, picking "Remember the pick"). Saved as soon
  as it changes. A video never opened before starts on This video only; a
  collection since deleted shows This video only
  ([media-panel.md](media-panel.md)). A bad one is dropped alone and never
  costs the timeline its place. The ticked types are not per video: they
  follow the person into every video, under
  `video-editor-media-types:<person's id>` (`media-pick.ts`; Tyler, 5 Dec
  2026: "type does not get remembered").

Nothing else. The cut tool starts off, and a project never opens playing.

## Where it lives

- **This browser's localStorage:** the same place the editor keeps its panel
  sizes, written at once.
- **The server, a moment later:** the `video_editor_views` table, one row per
  person per video (drizzle/0294), written two seconds after the last change
  (`editor-view-sync.ts`, `src/server/video/editor-views.ts`). The editor's
  route reads the row with the video, before the timeline draws. A guest's
  view stays in the browser.
- **The newer one wins:** each copy carries when it was written, and the
  editor opens on whichever is newer, the browser's or the server's.
- **One record per person per video:** the key is
  `video-editor-view:<person's id>:<video id>`, written in
  `src/lib/video/editor-view-memory.ts`.
- **Why the person's id is in the key:** signing out does not empty
  localStorage. Without the id, the next person on the same browser would open
  the project where somebody else left it.
- **When it is written:** the timeline is saved a moment after you stop scrolling, zooming, selecting,
  playing or dragging the playhead, and again as the editor closes or the tab goes away. The work is in
  `src/components/video-editor/use-remembered-view.ts`.
- **Never by the History preview:** the timeline in a History version's
  window neither reads nor writes this record, so looking at an old version
  never moves where the project reopens (`project-history.md`).

## What it does not survive

- **A guest on another computer.** A guest's view is kept in their browser
  only.
- **Two computers open at once.** Whichever saved last wins on the next
  opening; an open editor never jumps to the other computer's place.
- **Undo and redo.** They never touch any of it. Undo only steps back
  through changes to the clips themselves.

## How a project opens

- **With something remembered:** the zoom, scroll and selection are put back
  before the first frame is drawn, so the timeline never flashes at another
  zoom first. The remembered zoom replaces the fit-to-width a project otherwise
  gets on opening.
- **With nothing remembered:** the timeline fits the whole project across the
  visible width, as it always has.
- **When a remembered clip is gone:** a clip deleted in another tab or on
  another machine is left out of the group, and with none left nothing is
  picked. There is no toast. Zoom and
  scroll still come back.
- **When the project fits the screen:** there is nothing to scroll, so only
  the playhead, the zoom, the clip and the panel visibly come back. On a wide window a short
  project fits at full zoom, and so does the fit-to-width, so the zoom looks
  the same either way.
- **When the project got shorter:** the browser stops the scroll at the end of
  the timeline.
- **When the stored value is damaged or storage is blocked:** the project opens
  the ordinary way, with no error.
