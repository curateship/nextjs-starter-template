# The Tools panel

The Tools button on the editor's left menu opens one list of tools in three
sections. Every tool opens in the panel itself, with an arrow in the heading
back to the list. None opens a window, and every tool is drawn the same way
(see "One look" below).

- **Subtitles and words:** Subtitles, Captions, Transcript, Languages.
- **Cut and trim:** Tighten, Trim clips.
- **For YouTube:** Clip preview, Description, Ads, End screen.

Tyler, 8 Dec 2026: "Move ads and subtitles into tools. Categorize tools into
sections. Captions, tightens and another language opens in the panel instead
of modal." Asked how to group them, he picked "By what it works on", after
asking "Why only one word per section?", so the section names are a few words
long. Ads and Subtitles left the left menu that day; until then each was its
own button there. Later that day, after seeing the build: "The clip preview
belongs to youtube section", and "The review tool should be renbamed to \"Trim
clips\"" (its id in the code is still `review`). The task is
`workspace/tasks/Polish/11-ads-and-subtitles-in-tools-and-10-picks.md`.

Tyler, 6 Dec 2026: "Change the rail panel "Ai tools" to just "Tools". Move
the discription feature from subtitles rail panel to it. Also move
transcript rail panel features to it". They first came in as three tabs,
which at the panel's narrowest turned into an icon dropdown, and he asked
"Why is the 2 new thing has to be in a dropdown and not part of the tools".
So they are two more tools in the list. The task is
`workspace/tasks/Polish/08-tools-panel-and-polish-round-24.md`.

## What is in it

- **Subtitles** ([subtitles.md](subtitles.md)) are the lines for YouTube's
  CC button. Its heading keeps the line count, with Add line, Upload a
  file, Download and Select as icons beside it.
- **Ads** ([ads.md](ads.md)) are the sponsor clips and text ads, with the
  shelf, Place ads and the totals, in three cards: Your ads, This video and
  YouTube ad breaks.
- **End screen** ([youtube/end-screen.md](youtube/end-screen.md)) puts a backdrop
  under YouTube's end screen: the last 20 seconds go darker, with an outline
  round YouTube's two spots.
- **Captions** ([caption-look.md](caption-look.md),
  [word-by-word-captions.md](word-by-word-captions.md)) and **Tighten** came
  from the Transcript panel's "Whole video" card. Tighten works on one clip:
  the picked one, or the longest clip with sound.
- **Languages** ([another-language.md](another-language.md)) was one
  of the AI tools panel's two tiles. The other, Teaser, was removed on 8 Dec
  2026 (Tyler: "We need to remove this ai teasser feature").
- **Clip preview** ([clip-preview.md](clip-preview.md)) puts the moments you
  pick with the playhead at the start of the video. Its tile reads "Your best
  moments at the start." It opens in the panel, not a window, so the timeline
  stays free to move the playhead on.
- **Trim clips** ([review-list.md](review-list.md)), called Review until 8
  Dec 2026, lists the stretches of a
  walk worth cutting, found by the scan or marked with I and O, with Cut
  and Keep. It opens in the panel for the same reason as Clip preview.
- **Transcript** is the old Transcript panel's "This clip's words": the
  picked clip's words, to search, cut or fix
  ([saved-transcripts.md](saved-transcripts.md), [fix-a-word.md](fix-a-word.md)).
- **Description** is the video's YouTube description
  ([youtube-description.md](youtube-description.md)), which was the
  Subtitles panel's second tab.
- **The list has no gaps.** It runs to the panel's edges, each section's
  name sits on a grey band, and a line divides one tile from the next
  (Tyler, 9 Dec 2026: "tehre are still gaps in the tools panel"). The tiles
  were separate boxes 8 pixels apart, in a list 12 pixels in from the edges.
- **At the panel's narrowest a tile is one row,** its icon and name. The
  line under the name shows once the panel is dragged wider (12rem and up),
  and fits in two lines there. At 1280x800 the narrowest panel shows 7 of the
  9 tiles and all 3 section names without scrolling.

## How it behaves

- **The Tools button on the left menu always opens the list,** from inside a
  tool too, the same as the arrow back. Tyler, 17 Dec 2026: "If I'm already
  in a tool clicking on the tool rail does nothing but it should link me back
  to the main tools list ... clicking on the rail should always open its
  panel". Only a link that names a tool, such as a draft's card in the right
  panel, opens Tools on that tool. Until then, coming back to Tools showed the
  tool last open. No other left-menu panel opens a page of its own inside it.
- **The arrow back returns the list to where it was,** scrolled the same, with
  the keyboard on the tile that was opened.
- **Tiles say what is waiting,** and nothing when nothing is: Subtitles "42
  lines · 3 to fix" (what the subtitle check finds), Ads "2 ads", Trim clips "19
  to check" ([review-list.md](review-list.md)), Clip preview "3 clips". They
  are counted from what the editor already holds, and only while the list
  shows.
- **A tool that is running shows on its tile.** While Captions, Tighten or
  Languages waits on the AI and the list shows, the tile reads
  "Listening… 0:12" and counts up, as the tool itself does.
- **A run carries on behind the list.** Once Tools has opened it stays drawn,
  hidden, while another left-menu panel shows. Captions, Tighten and Languages
  stay drawn from the moment they open until they finish or are
  cancelled, so going back to the list, or to Media, loses nothing a run has
  paid for, and its answer lands. Transcript and Description stay drawn too.
  Subtitles, Ads, Trim clips and Clip preview are drawn only while they show.
- **The arrow back keeps what a tool holds,** a translation paid for
  included. A tool starts afresh once its work has landed. There is no Cancel:
  the window that Languages still opens on a phone keeps its own, and
  asks first once a translation is in.
- **What the AI can use is read once** for the panel, not once per tool.
- **A read-only editor** stops Captions, Tighten and Languages before
  they open. Clip preview refuses each change. Subtitles, Transcript and
  Description open.
- **A guest sent from Project** sees two tools: Subtitles under "Subtitles and
  words" and Description under "For YouTube". No Ads, no templates and no AI
  ([video-project-guests.md](video-project-guests.md)). A link to a tool a
  guest cannot have opens the list.
- **Its stored id is still `ai`,** as Elements kept `text`. Ads and Subtitles
  are no longer panels of their own: `?panel=subtitles` and the right panel's
  Add subtitles open Tools on Subtitles, as `?panel=description` opens it on
  Description.
- **On a phone** the editor draws no left panel, so Languages from the
  right panel still opens its window there.

## One look

Tyler, 8 Dec 2026, after the first build: "All of the tools have different
Ui. We need to make it look consistent". Then, in turn: "There's still footer
buttons that should be icons in the panel headers instead", "the icons in
header need text too. also if it doesnt belong in the header then put them in
the card like some of the tools. use your common sense", and of the ⋮ menus,
"remove the 3 dot dropdown ui ... therees not enough things to require this"
(Ads, then "subtiels tool too"). The look is the UI standard's for an
editor's side panel, and Tyler's 17 Oct 2026 rule for left panels: "The card
Ui should be the same as the cards on the right panel (collapsible, gray bg
etcc..)".

- **The heading is the arrow back and the tool's name,** with Subtitles' line
  count beside it and Trim clips' count at the right end, each in a grey
  pill. No tool has a ⋮ there.
  Two tools have icons there, each named on hover, and at the panel's
  narrowest their names give way to them. Subtitles has Add line, Upload a
  file, Download and Select (Tyler, 17 Dec 2026: "move all the buttons as
  icons here"; [subtitles.md](subtitles.md)). Description has its template,
  Insert and Copy (Tyler, 24 Dec 2026: "Move all these here";
  [youtube-description.md](youtube-description.md)). Every other tool's name
  always shows.
- **Languages was "Another language"** until 24 Dec 2026 (Tyler: "Rename this
  to just "Languages""), and read "Translate" at the panel's narrowest. A
  draft's ⋮ still says Another language, because that menu already has a
  Languages tab, which lists the copies.
- **Captions, Tighten, Ads, Languages, End screen and Description have their main
  button in the heading, with its words,** as in Tyler's pictures of 20 Dec
  2026 ("revamp the caption tool ui", "revamp ads tool", "revamp tighten
  tool", "revamp discription tool ui"): Write captions with its price, Tighten
  it, Add an ad, and Write with AI
  ([youtube-description.md](youtube-description.md)). Write with AI
  stays on a row of its own under the heading, whose right end holds
  Description's icons. With its words no button fits beside the
  name at the panel's narrowest, so until the panel is dragged wider the
  button has a row of its own under the heading. Captions' button goes up as
  soon as its words fit, and its price has a line of its own until there is
  room for both (Tyler, 20 Dec 2026: "the write caption button goes here"), so
  the price always shows.
- **Languages' button is its next step** (Tyler, 20 Dec 2026: "move
  the translate button here"): Translate, or Translate all 3 with several
  ticked, then Read it aloud or Make all 3, then Done. One more language
  ticked after that makes it Translate rest. Its button's words are the longest, so the
  button joins the name at 320px instead of 288px, and the line under the heading
  stays at every width: the price, the languages still to translate, and while
  it runs what it is doing, with the button counting the time.
- **End screen's Add the backdrop** is in the heading too, at the same width as
  Languages' (Tyler, 26 Dec 2026, with an arrow from the button to the heading:
  "move the button here"). It goes once the backdrop is on, and Take it off is
  under the words.
- **Every other button sits at the foot of the card it belongs to, with its
  words.** No footer and no icon-only buttons:
  - Languages' Add as captions under the translated lines, and Try
    again under Made.
  - Clip preview's Play under Clips.
  - Ads' Place ads beside Paid and where it goes, under the ad it places.
  - Transcript's Transcribe again last in its card, away from Cut and Fix,
    because it always pays.
- **A main step's button is filled, full width,** with the price in its
  words, and while it runs it turns and counts the time so far, as the tool's
  tile does. Other buttons are outlined.
- **Every group is a grey card that folds** (`ToolCard`, the shared
  `InspectorCard`), and it remembers being shut. Clip preview, Captions,
  Tighten, Ads and Languages are the exceptions: their cards are white
  with an outline (`OutlinedCard`) and don't fold, from Tyler's own pictures
  of the first four
  ([clip-preview.md](clip-preview.md), [caption-look.md](caption-look.md),
  [ads.md](ads.md)). What a tool used to say in a
  paragraph at the top is its first card's note.
- **A panel showing only one section has no card** (Tyler, 17 Dec 2026, of
  the Subtitles panel's Lines card: "subtitle tool panel dont need card. Same
  as transcript, another language, trim clips, clips previuew, discription and
  templates", then "basically any panels that only has one section"). Its
  note and its contents sit straight on the panel, with no grey box, heading
  or fold arrow: `ToolCard`'s `solo`. The outline in Description is its typing
  box, as Tyler drew it. Subtitles, Transcript, Description, Trim
  clips and Templates always have one section. Languages has one
  until a second shows: the Into list alone before anything is picked, and
  Made alone after Make all. Clip preview always has three, so it keeps
  its cards.
- **Subtitles' lines sit at the panel's full width,** as Tyler drew them on
  5 Dec 2026. Inside a card a row had about 120px at the panel's narrowest
  and a line's words were squeezed to one letter a row ("why did you remove
  some of the fucntioncs from the subttitle tool": the rows looked gone).
  Above them sit the All / Needs fixing filter, and while Select is on,
  Select all and Delete in words.
- **What Ads' ⋮ held is the This video card:** how many times Place ads puts
  an ad in, the totals and the warning, and Take every ad off. Swap is under an
  ad clicked in its list.
- **There is no Cancel.** The arrow back keeps what a tool holds.
- **Clip preview's clip rows keep their picture** at the panel's narrowest,
  smaller, with the row drawn tighter around it.

## Captions, Tighten and Languages

- **Captions draws a sample line on the video,** "Your captions look like
  this", at the place, size and look picked in the tool, and changes
  with them ([caption-look.md](caption-look.md)).
- **Tighten's one button is its next step:** Tighten it, or Look through it
  with Show me first picked. Once cuts are found it reads Make 3 cuts, and
  counts only the ticked ones.
- **Tighten follows the picked clip.** The clip's name under the heading,
  with "Undo puts it back" beside it, changes
  when another clip is clicked, and any cuts found for the last one are
  cleared. A look already running finishes on the clip it started on.
- **Tighten's found cuts move the playhead.** In Show me first, a cut's time
  is a button that moves the playhead there, as Trim clips' rows do. The tick
  box still picks it.
- **Tighten's choices share the card's width evenly,** and wrap onto a second
  row in a narrow panel rather than running past its edge.
- **The tabs' raised pill lands in place** when Tighten or Languages
  comes back from the list. Kept drawn while hidden, the pill measured its tab
  as 0 by 0 and grew back from the corner over 300ms (Tyler: "the tab has a
  weird reload animation"), so their rows of tabs are drawn afresh each time
  the tool shows (`use-times-shown.ts`). The choices are held by the tool, so
  nothing picked is lost. The pill's hook is a shell file.
- **Languages has a Find a language box,** and the ticked languages
  sit at the top of the list. Typing "por" shows Portuguese.

## The Transcript

- **The picked clip's name sits beside "Transcript"** in the panel's
  heading, for example "Transcript · Interview.mp4", and nothing while no clip
  is picked. The words have no card heading to carry it.
- **The word being said is marked** while the video plays, and the list
  scrolls to keep it in view.
- **A click on a word moves the playhead to it** and starts a pick.
  Shift-click widens the pick without moving the playhead.
- **Escape lets go of a picked run,** and only that. Without a pick, Escape
  does what it does in the rest of the editor: it lets go of the clip.
- **Enter in "Find what was said"** goes to the first place.
- **Cut says how much it takes out,** "Cut 2 words · 1.4s", measured after
  the cut lands on the quiet either side.
- **"Transcribe again", which always pays,** is the last button in the card,
  away from Cut and Fix. It shows once a clip's words are showing.
- **"Listening…" counts the time so far,** as Captions and Tighten do.

## The code

- `src/components/video-editor/studio-tools-panel.tsx`: the list, its
  sections and counts, and the nine places it opens.
- `src/components/video-editor/tool-tile.tsx`: a tile.
- `src/components/video-editor/tool-panel-frame.tsx`: `ToolPanelFrame`,
  `ToolCard`, `ToolBody`, `OutlinedCard` and `ToolRunButton`, the parts every tool is
  drawn with.
- `src/components/video-editor/captions-tool.tsx`, `tighten-tool.tsx` and
  `translate-dialog.tsx` (`TranslateTool`; `TranslateDialog` is the phone's
  and the right panel's window).
- `src/components/video-editor/caption-sample.ts`: the sample line.
- `src/components/video-editor/studio-transcript-panel.tsx`: the Transcript.
- `src/components/video-editor/subtitles-description.tsx`: the Description.
- `src/components/video-editor/tools-panel.test.tsx`: the tests.
