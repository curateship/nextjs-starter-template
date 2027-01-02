# The Thumbnail editor

The Thumbnail editor designs a YouTube thumbnail or a Shorts cover, by hand or
with AI. A thumbnail belongs to a project, or to No project, and may be for
one of the project's videos. Tyler asked for the designer on 3 Nov 2026: "this
panel is for designing thumbnail using Ai". It was a section of the video
editor's rail until 3 Dec 2026, when it became an editor of its own in the
Editors block ([editors-block.md](editors-block.md)). His words that day: "a
thumbnail is not a video so an image editor deosnt belong in something called
video editor", and "A thumbnail can just be a tool people can use to generate
a thumbnail for something off project". The first task and his answers are in
`workspace/tasks/thumbnail/01-thumbnail-and-blur-features.md`, the move in
`workspace/tasks/Tools/05-editors-and-research-blocks.md`.

## Ways in

- **The Editors block:** Thumbnail editor opens a table of projects with
  thumbnails, No project last. New thumbnail makes a blank wide one, in No
  project from the table or in the project that is open.
- **The video editor's player bar**, its picture button between the speed and
  the shape: "Make a thumbnail from this frame" (Tyler, 5 Dec 2026: "Clicking
  on the icon should select that frame (in high res) and redirect to the
  thumbnail editor"). It stops playback, sends any unsaved edit, and opens the
  project's thumbnails with that video picked and a new thumbnail made from
  the frame under the playhead at full size: tall for a 9:16 video, wide for
  any other shape. The frame is the footage alone, without the text, shapes,
  pictures or progress bar laid over it (Tyler, 16 Dec 2026: "should not
  capture any elements like text. Only the video screen"). A moment with no
  video on screen, such as a photo slideshow, keeps its photos. Every frame
  a thumbnail starts from is taken this way, AI thumbnails included. The new
  thumbnail is that picture alone, with no "BIG WORDS" layer over it; a new
  thumbnail made inside the Thumbnail editor still starts with the words. The
  address drops the frame once the thumbnail is made,
  so a reload makes no second one. It took the place of the header's
  Thumbnail button and of "Save this frame as a picture"
  ([saved-frames.md](saved-frames.md)).
- **A project's Content tab:** Add → Create thumbnail makes a blank wide one
  for no video and opens it. A thumbnail for no video is a card among the
  drafts, on All content and Images, opening here. A thumbnail for a video
  is not a card since 5 Dec 2026 (Tyler: "We dont need to show the thumbnail
  in the content dashboard"): it shows in that video's right panel, and on
  the video's own card, in place of the first clip's picture (the starred
  one, else the newest), with **Edit thumbnail** and **Download thumbnail**
  under it in the panel ([draft-panel.md](draft-panel.md)).
- **Drafts in progress** on Overview lists thumbnails as "Thumbnail · <project>".
- **The address** is `/admin/thumbnails/<project>?thumbnail=<id>`, with
  `&video=<id>` when it came from a video, and `&frame=<ms>&shape=<wide|tall>`
  while the player bar's thumbnail is being made (`thumbnail-search.ts`). `/admin/thumbnails` alone goes to
  the Editors block's Thumbnail editor row. An old link to the video editor's
  `?panel=thumbnail` opens here for that video.

## Where things are

- **The left panel** has For video first, then Versions, the AI ideas and
  other languages.
- **The ⋮ beside the + in its header** opens the settings menu, drawn as
  every record ⋮ in Content is (`record-menu.md`): a Settings tab (called
  General until 1 Jan 2027) with the
  Thumbnail group's rows, How many to make, Image model, Check it (with an
  open thumbnail), Templates and Copy a style. Each row shows what it holds now
  on the right; the first two pick from a list, the rest open a small box.
  Under the group, small grey words say what each AI button makes and
  costs. It opens to the right, over the board, because
  the panel is on the left.
- **The board** sits in the middle, as big as fits across and down. Its
  header has the back arrow, the open thumbnail's name as the project's lists
  say it ("Frame rate check thumbnail 2"), or the project's name while none is
  open (Polish/15 Part 15; it was always the project's until 18 Dec 2026),
  then Add, Preview and Download, the
  header's main button (Tyler, 3 Dec 2026: "move the download button here in
  primary style"; `thumbnail-download-button.tsx`). On a phone Add, Preview
  and Download are their icons alone, so the name reads; with
  Download's word, "Sample: desk workouts" read "Sample: d…" at 390 until
  5 Dec 2026.
- **The cards** in both side panels are the shell's panel cards, so
  Settings → Styling → Panel cards sets their colour, line, corners, shadow,
  inset, body shade and edge to edge, and Opacity reaches the first card in
  each panel (Tyler, 3 Dec 2026: "revamp the thumbnail editor ui so that the
  cards are wired to styling settings"). Each has an icon before its title
  and its line of what it does at the top of its body. They sit one under the
  next with the panels' 15px at the sides and bottom, as on every dashboard
  (`thumbnail-card.tsx`). Open or
  shut is remembered per card; the move to these cards opened every card
  once.
- **The left and right panels** open at their narrowest, 15.25rem, and can
  be dragged to 28rem. This browser remembers where they were left
  (`thumbnail-editor-horizontal`), as the video editor does.
- **The moment** comes from the video editor's player bar. There is no slider
  under the board any more: the play bar of 3 Nov 2026 went on 5 Dec 2026
  (Tyler: "We dont need this anymore"), since the frame is now found in the
  video editor. "This frame", a new thumbnail from the + and a template's
  spots take the moment the player bar sent, or the video's start when the
  editor was opened another way.
- **The right panel** shows the picked layer's settings, or the board's
  background colour when no layer is picked.
- **Everything saves itself** 0.7 seconds after the last change. The sticky
  header says Saving… and then Saved, as every other editor's does; a guest's
  header says the same. A failed save says "Not saved." under the board with
  Try again, which sends it at once, and shows a red cloud in the header. It
  also tries again by itself, and closing the tab asks first
  ([editor-keys.md](editor-keys.md), "A save that fails"). A save made from an
  older copy, such as one from a second window, is refused with a reload
  message. That one, a deleted thumbnail and a guest whose time is up are
  never tried again.
- **The line under the board** keeps its room whether or not it says
  anything, so "Adding the picture…" or "Not saved." never pushes the board
  up, and the tool row keeps the yellow button's room while you aren't
  typing, so the row doesn't jump.

## Shapes

- **Wide:** 1280 × 720, for YouTube.
- **Tall:** 1080 × 1920, for a Shorts, TikTok or Reels cover.
- **The + in the panel's header** makes a new one: from the sent frame
  in either shape (with a video only), blank in either shape, or from a
  template. With none yet, both the board and the panel point at that +.

## For video

For video is the first card of the left panel (Tyler, 9 Dec 2026: "The "for
video" needs to be out of the 3 dot dropdown and into the left panel for
easier access"). It was the first row of the ⋮ from 3 Dec 2026 ("this for
video block should be in the 3 dot dropdown") until then. Its dropdown picks
the video a thumbnail is for: None, or one of the project's videos (Tyler,
3 Dec 2026: "Optional video pick"). A guest has no For video card.

- **With a video:** This frame, Three ideas, Other languages,
  the star and the video's spend limit all work.
- **With None:** those are hidden. Every other button works: blank,
  templates, upload, library pictures, layers, looks, AI picture changes,
  Actor, titles, Check it, Copy a style, Download and the
  paper plane.
- **Changing the pick** keeps the thumbnail. Taking the video off takes the
  star off first, because the star was that video's picture.
- **Deleting a video** deletes the thumbnails made for it, as before.
  Deleting a project deletes all of its thumbnails and their pictures, unless
  something else uses a picture.

## Versions and the main one

- **Versions lists one video's thumbnails** (Tyler, 9 Dec 2026: "The
  version card doesnt make sense, it shouldnt list all the thumbnails. Every
  thumbnail versions should only be attached to its video"): every thumbnail
  for the open one's video, newest first, two to a row. A thumbnail for no
  video lists itself and the versions made from it, by an AI press or a
  copy, which remember the first one of their group
  (`source_thumbnail_id`); two unrelated no-video thumbnails never list
  together. A group stays together when its first one is deleted.
  Thumbnails made before 9 Dec 2026 for no video each list alone. Each tile's picture is as wide as the tile, whatever
  width the panel is dragged to. A line under it names the video it is for,
  or says "No video". Clicking one opens it on the board, and a screen
  reader hears "Open" and its name ("Open Frame rate check thumbnail"); it
  heard the time it was made until 5 Dec 2026. The open one has the editor's
  picked ring, a dark line with a gap, as a picked text look has; the thin
  grey ring it had was hard to see in light and dark. The trash can deletes one after a
  confirm. A tile's star, paper plane and trash always sit above its
  picture; until 9 Dec 2026 a layer of the picture, such as a sticker, could
  cover them and swallow the click. The paper plane sends that version to Promo as a picture, drawn
  fresh as a JPEG, starred or not ([send-to-promo.md](send-to-promo.md)).
  A guest sent from Project has no paper plane.
- **The star marks the main one**, one wide and one tall per video at most.
  Starring another takes the star off the old one. Only a thumbnail for a
  video has a star; one for None says "Pick the video it is for under For
  video first." if asked.
- **The main wide thumbnail is the video's picture** in the Videos tab and on
  the projects list, in place of the first clip's frame
  ([project-thumbnails.md](project-thumbnails.md)). Taking the star off brings
  the frame back.
- **Only main thumbnails keep a finished picture in the media library**, one
  per shape, so drafts never fill it. The library picture is drawn again 2
  seconds after the main one stops changing, and when the star moves to
  another version it takes the same library row. Unstarring removes the
  picture from the library and the project's shelf, unless something else
  uses it, such as a timeline clip or a carousel slide.
- **Pictures the AI makes for the board do go into the library**, like every
  picture the AI makes in Video, because a layer can only show a library
  picture in the download. That is the frames, cut-outs and AI changes. The
  finished thumbnail itself only goes in when it is main.

## Names

- **A renamed thumbnail keeps its own name**, from Rename on its card's
  right-click on a project's Content (Tyler, 16 Dec 2026: "Same core +
  extras"; drizzle/0313, `video_thumbnails.name`). It wins over the title
  and is never sent to YouTube.
- **A titled thumbnail is named by its title**, everywhere it is listed.
- **An untitled one is named after its video**, "Frame rate check
  thumbnail", or after its shape when it is for no video, "Wide thumbnail".
- **When several in a project would read the same**, each is numbered by
  when it was made, first made first: "Wide thumbnail 1", "Wide thumbnail
  2". Titled ones too, so a duplicate, which keeps its YouTube title, reads
  "My trip 2" beside "My trip 1"; the title YouTube gets stays as typed.
  Every untitled one read "Wide thumbnail" until 5 Dec 2026, and Overview's
  Drafts in progress showed six alike in a row.
- **Duplicate** is a thumbnail draft's right-click on a project's Content
  ([archive.md](archive.md)).
- **Only shown**, unless renamed: a thumbnail with no name of its own has
  nothing stored for its name, so a title typed later takes the name's
  place. The rule is `nameThumbnails` in
  `src/lib/content-app/draft-thumbnails.ts`, used by a project's Content, the
  Editors block, Overview and the Versions tiles.

## Layers

The board's layers are the carousel's own (words, pictures and shades,
[carousel-layers.md](carousel-layers.md)) plus the board's own kinds. The
right panel's Layer card moves a layer forward or back and deletes it.
Backspace or Delete deletes every picked layer that isn't locked, and Escape
lets go of them, unless you are typing in a box or a slider, tab or other
control has the keys (the arrows then move the slider, not the layer). The
Delete buttons in the right panel work the same way: a locked layer stays,
and "Locked. Unlock it in Layers to delete it." says why. The Layers card
stays under the picked layer's cards, so the list doesn't vanish when you
pick one. The board's keys, undo,
snapping and tilting are under [The board's tools](#the-boards-tools).

- **Moving and resizing:** drag a layer on the board, and drag its corner dot
  to resize it.
  Escape during a drag, a tilt or an arrow's end puts the board back as it was
  when the drag began, keeps no undo step and leaves the layer picked.
- **The words' frame** (Tyler, 19 Dec 2026: "Shouldnt it be around the same
  size as the text?"): the blue outline round a words layer hugs its words.
  It is fitted again whenever the words, font, size or spacing change, by
  typing, a slider or a saved style. The words stay where they are: the left
  edge holds for Left, the middle for Middle and the right edge for Right.
  Line up therefore only shows on words with more than one line.
  - **Always whole:** a picked layer's frame and dots lie over every layer on
    the board, so the words' own outline or a layer on top never hides part of
    them (Tyler, 19 Dec 2026: "got cut off here").
  - **Long words** widen the frame up to 90% of the board, then wrap.
  - **The corner dot** on words sets how wide they run before they wrap, and
    that width is kept from then on (`sizing: "own"`). The height always
    follows the words, and the words keep their size.
  - **Layers from before 19 Dec 2026** keep the frame they had until their
    words, font, size or spacing is next changed. Words already wrapping in
    it keep its width; a loose frame closes round them.
  - **How it is measured:** the browser lays the words out on the page
    (`words-ruler.ts`) and fits again once a typeface has arrived. The server
    measures with the download's own drawing for a new thumbnail, Three ideas
    and Other languages (`thumbnail-words.ts`). The frame has a few pixels
    spare, so all of them break lines in the same places. Copy a style keeps
    the copied layout's widths.
  - **The typefaces** are loaded wherever a thumbnail is drawn
    (`thumbnail-layer.tsx`). Until 19 Dec 2026 the editor opened on its own
    never loaded Anton, Fredoka, Instrument Serif or Geist Mono, so the board
    showed a stand-in, such as Impact for Anton, and the download the real one.
  - **The download** never cuts words off at the frame, as the board doesn't,
    so the tail of a "g" under a snug frame is drawn whole.
- **Typing on the board (Tyler, 26 Nov 2026: "double click on the text let
  me edit the text inline"):** double-clicking a words layer opens a typing
  box over it with every word selected. The box is laid out exactly as the
  words are, its own letters see-through, so what shows while typing is the
  layer itself, outline and shadow included. Enter starts a new line. Escape,
  or a press anywhere else, ends the typing and leaves the layer picked.
  Yellow words stay yellow while the words around them are typed, here and
  in the right panel's Words box: a letter typed at the end of a yellow word
  is yellow too, and a yellow word typed over is plain (`carryMarks`). Any
  typing took every yellow mark off until 9 Dec 2026. A locked layer can't
  be typed into.
- **Letting go:** a press anywhere outside the board, such as the grey around
  it, the left panel or the timeline, lets go of every picked layer (Tyler,
  26 Nov 2026: "clicking outside the canvas unselect everything"). A press in
  the right panel, or in a menu or window opened from it, keeps them, because
  that is where they are changed.
- **Picking several (Tyler, 26 Nov 2026):** shift-click adds a layer to the
  pick, and shift-clicking a picked one takes it off. Dragging any picked
  layer moves them all by the same amount. A plain click on one of them, with
  no drag, picks that one alone. The corner dot only shows while one layer is
  picked, so resizing is one layer at a time.
- **Styling several words layers at once (Tyler, 26 Nov 2026: "I should be
  able to select all 3 elements and apply the same styling at once"):** when
  every picked layer is words, the right panel is headed "3 words layers" and
  shows the Words and Styles cards. They show the first picked layer's
  values, and any change goes to all of them: font, size, colour, line up,
  each look and every shadow setting. A look's button shows as on, and its
  settings show, only when every one of them wears it; pressing it then takes
  it off all of them, otherwise it puts it on all of them. The words box is
  left out, because each layer keeps its own words. Size sets one size on
  all of them, so a big title and a small line under it end up the same
  size. Under the cards, "3 layers picked" has Delete 3 layers.
- **A pick with a picture, shape or spot in it** shows only "3 layers
  picked" with Delete 3 layers: they move and go together, but are styled
  one at a time.
- **Adding:** Add, at the right of the board's header before Preview, opens
  the shell's folding menu (Tyler, 3 Dec 2026: "The add block should be a
  button with dropdown"; `thumbnail-add-layers.tsx`). Title, Sticker and
  Actor fold open in place, in a menu 206px wide (Tyler, 3 Dec 2026: "decrase
  width by 30%"); under the line are This frame (for a video only),
  Picture (an upload), Stock photo (not for a guest), Words, Shade, and
  Shape, which folds open on its six shapes two to a row. A pick shuts the menu and the
  new layer shows picked. On a full board (the layer limit) every pick that
  makes a layer is off, the menu's first line says "Up to 50 layers. Delete
  one to add more.", and Sticker says "Up to N layers", before any upload or
  frame is asked for; Title and Actor still work, since neither adds a layer.
  An emoji sticker shows "Adding the sticker…" under the board while it goes
  on.
  On a phone Add, Preview and Download are their icons alone.
  How to move, resize and shift-click layers is the Board card's line on the
  right. Picture files dropped on the board are uploaded and
  added, with "Adding the picture…" under the board while they go up; a
  dropped file that isn't a picture is refused with "Only pictures go on a
  thumbnail." and the browser never opens it in the tab.
- **Stickers:** your own sticker pictures, and any emoji. Sticker folds open
  on a search box, a "Lately" row of the last 8 emoji used in this browser
  (`thumbnail-recent-emoji`), and a grid of about 170 emoji, each found by
  words such as "fire", "money" or "shock" (`emoji-list.ts`). An emoji
  pasted into the search box is added as it is. An emoji is drawn
  by the browser's own emoji font onto a 512-pixel square and kept in the
  library as a picture, so it can be moved and sized like any other. An emoji
  typed inside a words layer is drawn from an open set instead, the same on the
  board and in the download ([stickers.md](stickers.md), "Emoji inside words").
- **Shapes:** Arrow, Circle, Box, Underline, Red cross and Tick. Arrows and
  circles are drawn with the same sums as the editor's shapes
  ([shapes.md](shapes.md)). Box, Underline, Red cross and Tick are lines
  drawn inside their own box, as thick as the Thickness slider, kept inside
  the box's edges. A red cross starts red and a tick green (#22c55e). The
  Shape card's dropdown turns one shape into another in the same box.
- **An arrow's two ends** each have a dot on the board while it is picked;
  dragging one points the arrow anywhere. Points right and Points left went
  on 9 Dec 2026, since a dragged end does both. An arrow has no tilt: its
  ends already say where it goes.
- **Shade** puts the carousel's bottom fade, black at 80%, above the
  pictures and under every words layer (Shade behind words), and picks it.
  Its card has which way it darkens (Dark at the bottom, at the top, on the
  left, on the right, round the edges, or Even all over), its colour and its
  strength.
- **Stock photo** opens a window to search Pexels, the same search as the
  carousel's ([carousel-pictures.md](carousel-pictures.md)): landscape photos
  for a wide thumbnail, portrait for a tall one. A pick is copied into the
  project's library and added. It needs the site's Pexels key
  (the ⋮ of Projects, under Pexels); without one it says so. A guest has no Stock photo,
  because the copy would go into the owner's library.
- **Spots:** a template leaves an empty spot where a picture was. Starting
  from the template fills every spot with the sent frame.

## The board's tools

Undo, Redo and Covered spots sit in a row under the board, with Yellow
before them while words are typed on the board.

- **Undo and redo:** Undo and Redo, or Cmd+Z and Cmd+Shift+Z (Ctrl+Z and
  Ctrl+Y on Windows). The open thumbnail keeps its last 50 steps; opening
  another thumbnail starts afresh, so an undo never reaches across two. A whole drag is one step, and changes less than 0.6
  seconds apart, such as a slider being pulled or a word typed, are one
  step. Pressed with nothing to undo, they say so. The saves stay whatever
  is undone or forgotten.
- **Snap lines:** a layer being dragged snaps to the board's middle and
  edges, and to other layers' edges and middles, within 6 pixels on the
  screen, the carousel's own pull (`carousel-snap.ts`). A line shows across
  the board while it holds, and equal gaps between layers show too. Holding
  Cmd or Ctrl while dragging lets go of the snap. Hidden and locked layers
  are not snapped to. The corner dot snaps the corner the same way. A layer
  hanging off the board snaps where it is and is never pulled back inside, so
  it stays within those 6 pixels of the hand in every direction (`mayHangOff`
  in `snapMove`). A carousel layer is kept on its slide instead.
- **YouTube's covered spots** (Tyler, 9 Dec 2026: on from the start, and
  remembered): each place YouTube draws over a thumbnail, with its name, so
  words are kept out of it. On a wide thumbnail they are drawn as YouTube
  draws them (Tyler, 9 Dec 2026: "put something there thats more like real
  example and name what it is"): a dark "12:34" time badge in the bottom
  right corner at YouTube's size, and a red bar 40% along a grey track at
  the bottom, each with its name above it. On a tall cover they are grey
  boxes with their names inside. Covered spots under the board
  switches them off and on, and this browser remembers it
  (`content-thumbnail-covered-spots`). They are drawn on the board only,
  never in the download. Measured on youtube.com on 9 Dec 2026, signed out,
  as shares of the thumbnail (`youtube-covered.ts`):
  - **Video length**, wide: 78% to 99% across and 79% to 98% down. On a
    500-pixel search result a "2:56:21" badge sat at 88% to 98% across and
    90% to 97% down. On the 248-pixel videos beside a playing one, "0:07"
    sat at 84% to 97% across and 80% to 94% down, and "3:59:02" at 79% to
    98% across and 83% to 97% down. The spot covers all three.
  - **Watched line**, wide: the bottom 3%. Not measured, because it only
    shows on an account that has watched the video.
  - **Title and views**, tall: on a phone's Shorts shelf (390 wide, cards
    175 wide) the title starts 74% down the cover and the view count ends
    97% down, so the bottom 26% is covered.
  - **Menu**, tall: the ⋮ button, the top-right 23% across and 15% down.
- **Layers** is a card in the right panel while nothing is picked, under the
  Board card: every layer, top first, each with an eye to hide it and a lock.
  Clicking a row picks that layer, and Shift-click adds it to the pick. A
  hidden layer isn't drawn on the board or in the download. A locked layer
  doesn't move, resize, turn or get typed into, isn't snapped to, and isn't
  deleted by Backspace.
- **Keys:** the arrow keys move the picked layers 1 pixel at full size, or
  10 with Shift. Cmd+A picks every layer that is not hidden or locked, with
  Cmd alone, never Control (editor-keys.md). Cmd+C copies them, Cmd+V pastes
  them a little down and to the right, and Cmd+D duplicates them. A copy can be pasted into another
  thumbnail while the editor stays open. Pasted copies are never locked. A
  board at its 50-layer limit pastes what fits and says it is full. None of
  these keys work while you are typing in a box.
- **Tilt:** a picked layer has a dot above its box; dragging it turns the
  layer round its middle. A layer at the board's top edge has the dot just
  inside its box instead, where the board doesn't cut it off. It settles on
  0 within 3 degrees, and Shift turns in 15-degree steps. The Layer card's Angle slider goes from -180 to 180.
  The download turns it the same way. Arrows have no tilt.
- **Flip** on a picture's card mirrors it left to right, on the board and in
  the download.

## Text looks (Styles)

Four ready-made looks on a words layer, and any number of them can be on at
once. Pressing one again takes it off.

- **How the card looks (Tyler, 26 Nov 2026: "redesign style card for
  thumbnail text", with a picture of it):** each look is a tile, two to a
  row. The tile's top is a small slate-blue thumbnail with "SO EASY" drawn in
  that look, and the look's name is underneath. A look that is on has a dark
  edge and a tick in the top corner. The tiles are drawn in
  `text-look-tiles.tsx`, not from the layer, so they always show the look at
  its starting settings.
- **Narrow panel:** the tiles stay two to a row and shrink with it. The words
  in a tile shrink with the tile, and a long name wraps onto a second line.
- **Colours in this card** (outline, the one word, shadow and box) are round
  swatches: white, light grey, grey, navy and black, then a rainbow one for
  any other colour. The rainbow one fills with the colour once it is picked.
  The rest of the right panel keeps the square swatches every app uses.

- **Thick outline:** white letters with a 12-pixel black outline. While it
  is on, Styles shows Outline colour and Outline width (0 to 24 pixels).
- **One word in yellow:** the last word in yellow (#ffd60a), with its own
  colour field. It is a new mark on the carousel's words, "accent", that only
  the board makes. A carousel's own buttons still offer bold and highlight
  only.
- **Choosing which words are yellow:** while words are typed on the board,
  Yellow shows in the row under the board. Select words in the typing box and
  press it: they turn yellow, or plain again when they all were. A half
  picked word counts as the whole word. The selection stays, so the next
  press undoes it. With no words selected it does what the look does. A
  translation into another language marks its last word.
- **Saved word styles** (Tyler, 9 Dec 2026: for everyone on the site), a card
  under Styles: Save this style keeps one words layer's font, size, colour,
  line up, spacing, outline, box, yellow and shadow under a name, not its
  words or place. Clicking a saved style puts it on every picked words
  layer. Whoever saved one, or a site admin, can delete it, after a confirm.
  They live in `video_text_styles` (`text-styles.ts`), one list for the
  site. The list is read once per project while the editor is open, so
  picking another words layer shows it at once instead of loading again.
- **Drop shadow:** a shadow under the words, soft black and 6 pixels straight
  down to start with. While it is on, Styles shows its settings (Tyler, 26 Nov
  2026: "the drop shadow has no options to adjust the shadow parameters"):
  Shadow colour, Strength, Spread, Softness, Across and Down. Distances are
  in pixels at the thumbnail's full size.
  - **Strength**, 0 to 300%: up to 100% the shadow gets darker until its
    middle is fully its colour. Past 100% it fills in a soft shadow's faded
    edges too, so the whole shadow gets denser (Tyler, 26 Nov 2026: "expand
    the shadows evenly and darker").
  - **Spread**, 0 to 30: grows the shadow out the same distance on every side
    before it is softened, the way an outline grows round a cut-out.
  - **Softness**, 0 to 40: how blurry it is. At 0 it is a sharp copy of the
    words.
  - **Across and Down**, -40 to 40 each: where it falls. Minus is left or up.

  Reset shadow puts all six back. Taking the shadow off forgets them. A
  shadow put on before these settings existed draws exactly as it did. The
  board and the download draw it with the same filter (`layerEffectFilter`).
- **Box behind:** white words on a black box.

## Picture looks

- **Colour:** brightness (-50 to +50), contrast (50% to 200%) and saturation
  (0% to 200%), the same ranges and sums as a clip's
  ([clip-colour.md](clip-colour.md)).
- **Outline:** a coloured line round a cut-out's edge, 0 to 40 pixels.
- **Glow:** a soft coloured glow round it.
- **Replace** on a picture's card swaps in a picture from the media
  library and keeps everything else: its box, fit, colour, outline, glow,
  tilt and flip. When the old picture was a cut-out, it asks "Cut the new
  picture out too?", priced; Cut it out runs the same press as Improve →
  Cut me out, and Keep it as it is leaves the new picture whole.
- **Flip** mirrors it left to right ([The board's tools](#the-boards-tools)).
- **How they are drawn:** one SVG filter, `layerEffectFilter` in
  `src/lib/video/thumbnails.ts`, used by the board through CSS and by the
  download inside the SVG. An outline is the picture's see-through edge
  blurred and made solid again. The usual "grow the shape" filter took 17
  seconds for one 20-pixel outline in resvg; this way took well under one.

## AI pictures

- **How many to make:** 1, 2 or 4, starting on 4 (Tyler, 3 Nov 2026), in the
  ⋮ menu. Every AI picture button, such as Improve or Make it, makes that many
  new thumbnails to pick from. The price on every AI button is for the number
  picked. This browser remembers the choice for next time
  (`video-thumbnail-tries`).
- **Picture model:** Nano Banana 2 to start with, about 7¢ a picture, with
  Nano Banana and GPT Image 2 in the dropdown.
- **Every picture press makes new versions** and leaves the one it started
  from as it was. The first new one opens on the board with the before and
  after slider over the changed picture
  ([picture-clean-up.md](picture-clean-up.md)).
- **Improve with AI** on a picture layer: Brighter, Cleaner, Cut me out (the
  person on see-through, for an outline), New background (with words for what
  goes behind) and My own words.
- **Clean up** on a picture layer: Sharpen and enlarge, Remove reflection, and
  Remove an object with words for what should go.
- **Actor** (Tyler, 3 Dec 2026: "Remove "Your" its just "Actor""): pick one of your actors and how they look ("surprised",
  "pointing at the camera", or your own words). Up to three of the actor's
  sheet pictures go with the request, and the person comes back cut out with a
  white outline, on the right of a wide thumbnail.

## Ideas from the video

The card says what it reads: "a frame every 5 seconds", or past 5 minutes "60
frames spread over the video".

- **Three ideas** reads the video's script (its voice lines and its words on
  screen), its saved transcripts and one frame every 5 seconds. A video longer
  than 5 minutes sends 60 frames spread evenly.
- **Each idea** is a moment, up to five words in capitals, the expression and
  the background.
- **Make it** takes that moment's frame, asks the picture model to turn it
  into a thumbnail photo with that expression and background, and puts the
  words on in the "one word in yellow" look.
- **No script and no transcript:** it says so and points at the Transcript
  panel's Write it down.
- **Who reads it:** Gemini 3.8 Flash, because it has to look at the frames.
  The task said "the writing AI"; the saved writing AI takes words only, so
  anything that looks at pictures goes to Gemini.

## Title, check and other languages

- **Title** is the first row of the Add menu (Tyler, 3 Dec 2026: "This block
  should be in the add button dropdown"), with the picked title as its grey
  value. The titles written stay in the menu while it is shut and opened
  again, for that thumbnail.
- **Write five titles** asks the saved writing AI for eight and keeps the
  first five that don't repeat a word the thumbnail shows. Little words such
  as "the" and "you" don't count. Each has Copy and Use this title. Copy turns
  into a tick with "Copied" for a moment. The used
  title shows under the YouTube-size pictures and is saved with the version.
- **Check it**, in the ⋮ menu, sends the thumbnail at full size and at 168 pixels wide to
  Gemini, and gets a mark out of 10 with one fix for each of three things:
  whether the words read small, whether the face is big enough, and whether
  the colours stand out. The check is kept with the version and says "Out of
  date" once the version changes. It only runs when pressed.
- **Other languages** has a button for each language copy of the video
  ([another-language.md](another-language.md)), such as "Make it in Spanish".
  It copies the main thumbnail onto the copy's video with every words layer
  translated by the writing AI. A longer translation is made smaller by as
  much as it grew, so it stays in its box. When it is made the card says
  "Made on the Spanish copy. Open that video to see it."

## Make the tall cover

On a wide thumbnail, the Board card's **Make the tall cover** makes a new
1080 × 1920 thumbnail for the same video, as a version of the wide one, and
opens it. A picture that filled most of the wide board (at least 60% across
and down) fills the tall one; a smaller one keeps its size. Words and
shapes keep their size and tilt and stack down the middle in the order they
were, top to bottom. Shades stay where they were. The wide one is left as it is, and the tall one has no star.

## How it looks on YouTube

**Preview** at the right of the board's header shows while a thumbnail is
open (Tyler, 3 Nov 2026). It opens a dropdown with the
open thumbnail at three sizes, beside its title and "Your channel": Home feed (360 wide), Phone (320 wide) and Up next (168 wide).
A tall cover shows at 180 and 120 wide. **These widths are a first guess and
have not been measured on youtube.com yet.**

- **Among your tracked channels:** above those sizes, the thumbnail sits
  second in a home feed of the newest videos from the channels the project
  tracks in YT Channel Tracker, up to 11 of theirs, taken in turn from each
  channel, with their pictures, titles, channels, views and ages. Yours has
  a ring round it. A wide thumbnail sits among their long videos, a tall
  cover among their Shorts. With no channel tracked for the project, a line
  says to track some (Tyler, 9 Dec 2026). The feed is read each time Preview
  opens (`thumbnail-feed.ts`).

## Templates and copying a style

- **Save as a template:** Templates in the ⋮ menu names it. Everyone on the site
  can start from it (Tyler, 3 Nov 2026). Picture layers become empty spots, so
  nobody's picture travels with a template.
- **Only this project** (Tyler, 9 Dec 2026: everyone on the site to start
  with, with a tick): a tick under the name, off each time. Ticked, only
  this project lists the template. No project has no tick, since it can't
  keep one; asked anyway, the server says so. A project's own templates are
  listed first.
- **The gallery:** the + menu's From a template opens a window of every
  template as its picture, Wide and Tall apart, with its name and "Only this
  project" on one kept to the project. Clicking one makes a thumbnail from
  it, its spots filled with the sent frame.
- **Update a template:** beside each template you can change, the turning
  arrows save the open thumbnail over it after a confirm. Thumbnails already
  made from it stay as they are.
- **Deleting and updating:** whoever saved a template, or a site admin, can
  delete it or update it. The
  trash can asks first, because everyone on the site loses it as a starting
  point. Thumbnails already made from it stay as they are.
- **Copy a style**, in the ⋮ menu, takes a pasted YouTube link or a picture
  from the media library.
  Gemini describes the layout (where the pictures and words are, their
  colours, outlines and boxes) and it becomes a template with empty spots and
  "YOUR WORDS". The other picture is never put on the board or kept. When it
  is saved the menu says "Saved as the template “name”, in + → From a
  template." A link's
  thumbnail is only ever fetched from YouTube's own picture host, i.ytimg.com,
  built from the link's video id, with redirects refused.

### Toronto neighbourhood

A wide template made from a picture Tyler sent on 26 Nov 2026: a park photo
with "Toronto" over it and "TRINITY BELLWOODS" under that.

- **The photo** is an empty spot covering the whole board, filled with the
  sent frame.
- **Your own photo:** Add → Picture, then Upload in the Media window. A new
  picture always lands on top of every layer, so it covers the words at
  first. Press Back three times in the right panel's Layer card to put it
  under the three words layers, then delete the frame under it if you like.
- **"Toronto"** is white Instrument Serif at 220, the biggest size a words
  layer takes, on the left a little above the middle.
- **Each words box fits its words**, so its outline on the board hugs them:
  "Toronto" 0.48 of the board wide, the line 0.065, and "TRINITY BELLWOODS"
  0.6. Thumbnails made from the template before 26 Nov 2026 have looser boxes
  (0.6, 0.09 and 0.72) and keep them.
- **The short line** is three dashes in Geist Mono at 50, spaced -0.1 so they
  join into one line. It is its own words layer, so it moves on its own.
- **"TRINITY BELLWOODS"** is white Geist Mono at 50, letters spaced 0.3 apart,
  just right of the line.
- **No shadow or outline**, as in the picture. On a bright photo, Drop shadow
  under Styles makes white words easier to read.
- **Where it is saved:** only on the local site. It was written straight into
  the local database, so the live site has no copy. To get it there, build
  it on a live thumbnail and save it from Templates in the ⋮ menu, after
  the two fonts are deployed ([text-fonts.md](text-fonts.md)).

## The download and the export cover

- **Download**, at the right of the board's header, gives a JPEG at exactly 1280 × 720 (or 1080 ×
  1920). The quality comes down in steps until the file is under YouTube's 2MB
  limit. A picture of pure noise came out at the right size under 2MB in the
  tests.
- **The main thumbnail is the cover** of the video's exports on the Exports
  page and on share links: the wide one on 16:9 exports, the tall one on 9:16.
  A square or 4:3 export keeps its frame cover. An export finished later gets
  it too.
- **"Use this moment"** on an export still sets a frame cover, and that
  export keeps it from then on (`cover_by_hand`).

## Guests sent from Project

A guest gets the whole editor, AI included, paid from the project owner's
keys (Tyler, 3 Nov 2026, and 3 Dec 2026: "Keep it for guests"). Their
thumbnails are the owner's. The guest's video editor has the same Thumbnail
button, which opens `/guest/thumbnails/<project>?video=<id>`, outside `/admin`
as their video editor is.

- **One video's thumbnails:** a guest sees only the thumbnails of the video
  they came from, and has no For video card, so new ones are for that video.
- **The server checks the project, not the video.** A guest link is for one
  project, and every call checks that project again. The one-video view is
  the screen's, because a guest may edit every video in the project anyway.
  An AI press that names a video, as Copy a style does, is refused unless the
  video is in that project, so no press is ever counted against another
  project's video.
- **Two things a guest can't do**, because the calls behind them are the
  owner's own: upload a picture or an emoji (uploads go to the owner's
  library), and pick an actor. Neither is offered, and a dropped picture says
  "Uploads need the owner's own sign-in." No paper plane either. Every other AI button
  outside this editor stays off for guests
  ([video-project-guests.md](video-project-guests.md)).

## Spend

Picture changes count under "Images". The rest have lines of their own:
"Thumbnail ideas", "Thumbnail titles", "Thumbnail check", "Copy a style" and
"Thumbnail translation". With a video, the video's spend limit can refuse a
press before anything is sent. With None there is no video limit, and the
spend is counted under the project alone (`thumbnailBudget` in
`src/server/video/thumbnail-ai.ts`). Gemini's picture reading is priced at 1,120 tokens a
picture, which no real run has been measured against yet.

## Where it lives in the code

- **Data:** `drizzle/0149_video_thumbnails.sql` adds `video_thumbnails`,
  `video_thumbnail_templates` and `video_render_jobs.cover_by_hand`.
  `drizzle/0302_thumbnail_editor_features.sql` adds a thumbnail's
  `source_thumbnail_id` (its group of versions), a template's `project_id`
  and `updated_at`, and `video_text_styles`. 0302 is applied to the local
  database only and goes live with the deploy that carries it.
- **Rules both ends share:** `src/lib/video/thumbnails.ts` (layers, looks,
  shapes, yellow words, word styles, shade, the tall cover, templates, the
  effect filter), `thumbnail-board-moves.ts` (snapping, tilt, arrow ends,
  arrow keys, paste), `youtube-covered.ts`, `emoji-list.ts` and
  `src/lib/video/thumbnail-ai.ts` (ideas, link reading, title repeats,
  prices).
- **Server:** `src/server/video/thumbnails.ts` (records, stars, covers,
  templates, the upload form's main thumbnail), `text-styles.ts`,
  `thumbnail-stock.ts` (Pexels), `thumbnail-feed.ts` (Preview's tracked
  channels), `thumbnail-export.ts` (drawing and the JPEG) and
  `thumbnail-ai.ts` (every AI press).
- **Endpoints:** `src/lib/api/video/thumbnails.ts` and `thumbnail-ai.ts`.
- **Screens:** `src/components/video-thumbnails/`: the editor's page
  (`thumbnail-studio.tsx`), the panel, the board, the right
  panel, the add card, the layer drawing and the shared state.
- **Pages:** `src/routes/_authenticated/admin/thumbnails_.$projectId.tsx`,
  `thumbnails.index.tsx` and `src/routes/guest.thumbnails.$projectId.tsx`.

## Checked so far

- **Drawing, for real with resvg** (`thumbnail-export.test.ts`): an outline
  colours the ring just outside a cut-out, a brightness slider darkens the
  picture, the last word comes out yellow and the rest white, an arrow lands
  in its box, and noise comes out at 1280 × 720 under 2MB.
- **Records, on a real database** (`thumbnails.test.ts`): a thumbnail lists
  only in its own project and for its owner, one made for no video has no
  star and takes a video later but never another project's, a save from an older copy is
  refused, one library picture per shape moves to the newly starred version,
  unstarring removes it unless a timeline uses it, the main one is the Videos
  tab picture, and only the wide, not-by-hand export gets the cover.
  Templates show to everyone on the site and nobody elsewhere, and only the
  maker or an admin deletes one. A template kept to a project lists only
  there and first, No project can't keep one, only the maker or an admin
  updates one, versions list by video or by group, a word style is shared
  and deleted only by its maker or an admin, and an archive item's video
  gives its starred wide thumbnail to the upload form and nothing to anyone
  else.
- **The board's maths** (`thumbnail-board-moves.test.ts`): snapping to the
  middle and letting go of it, a resize corner, tilt settling on 0 and
  Shift's 15-degree steps, arrow ends, the arrow keys, and pasting with new
  ids up to the layer limit. The drawing tests also cover arrow ends, the
  four new shapes, a tilt, a flip, a shade and picked yellow words.
- **The words' frame** (`thumbnail-words-box.test.ts`): hugging, wrapping at
  90%, holding the words still at every line-up and tilt, a width set by hand,
  and older layers left alone. The drawing tests check every typeface
  downloads the same in a snug frame as in a roomy one.
- **AI, with the models stood in for** (`thumbnail-ai.test.ts`): 4 tries make
  4 versions with only the picture changed, a cut-out fits its box, titles
  that repeat the thumbnail are dropped, the check keeps its version, a video
  with no words is refused, links only reach i.ytimg.com, and a translation
  lands on the language copy smaller than the original.
- **In a browser, 3 Dec 2026** (port 3029, 1440, 1280 dark and 390): New
  thumbnail from the Editors block, the back arrow to No project, the
  Thumbnail button from a video, For video changed to None and back (the
  star and the play bar went and came back), the old `?panel=thumbnail` link
  and the Content tab's cards. The play bar's frame could not be drawn for
  the local test video, because its file is missing from storage (404); the
  same draw serves This frame, which was not checked either.
- **A guest, in a browser, 3 Dec 2026:** a local guest pass with no admin
  sign-in. The guest video editor's Thumbnail button opened
  `/guest/thumbnails/<project>?video=<id>` at 1440, and the address alone at
  390. Both showed that video's thumbnails, with no For video card and no
  paper plane.
- **In a browser, 9 Dec 2026** (port 3029, 1440, 1280 dark and 390), on a
  test thumbnail in Sample: desk workouts: Grid and List in the Editors
  block, remembered after a reload; For video and Versions in the left
  panel; a drag snapping to the middle with its line, and none with Cmd
  held; one Cmd+Z undoing a whole drag and Redo bringing it back; the arrow
  keys moving 11 pixels with one plain and one Shift press; the tilt dot;
  Cmd+D and Cmd+C, Cmd+V; lock stopping a drag and hide taking a layer off
  the board; Yellow turning one picked word yellow with the selection kept;
  an arrow's tip dragged to exactly where it was let go; the six shapes,
  Shade, a 🔥 found by "fire" and then in the Lately row, the Stock photo
  window (it said a Pexels key is needed); a copy pasted into another
  thumbnail and undone there; a saved word style put on a second words
  layer; Replace swapping a sticker for a photo in the same layer; saving a
  template kept to the project, Update adding the open thumbnail's new
  layers to its gallery picture, and a gallery tile making a thumbnail;
  Flip; Make the tall cover; the tilt dot inside the board on a layer at its
  top edge; and Preview's line with no tracked channels. The YouTube New
  post form and the carousel's Search Pexels opened with no console errors.
  At 390 every editor page, the Video editor's included, logs a hydration
  warning: the editors pick their phone layout only in the browser, so the
  server's wide page is redrawn.
- **Not seen working:** a Pexels search (no key locally), Preview among real
  tracked channels (no tally for this project locally), the YouTube upload
  form filling its Thumbnail box (the local archive has nothing for YouTube;
  the records test covers the lookup), and Replace's cut-out question.
- **Not yet:** no real picture model, Gemini or writer call has been made,
  because the local keys spend real money.
