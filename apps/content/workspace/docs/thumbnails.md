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
  any other shape. The address drops the frame once the thumbnail is made,
  so a reload makes no second one. It took the place of the header's
  Thumbnail button and of "Save this frame as a picture"
  ([saved-frames.md](saved-frames.md)).
- **A project's Content tab:** Add → Create thumbnail makes a blank wide one
  for no video and opens it. A thumbnail for no video is a card among the
  drafts, on All content and Pictures, opening here. A thumbnail for a video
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

- **The left panel** lists the project's thumbnails and holds the AI ideas
  and other languages.
- **The ⋮ beside the + in its header** opens the settings menu, drawn as
  every record ⋮ in Content is (`record-menu.md`): a General tab with the
  Thumbnail group's rows, For video (with an open thumbnail, not for a
  guest), How many to make, Picture model, Check it (with an open
  thumbnail), Templates and Copy a style. Each row shows what it holds now
  on the right; the first three pick from a list, the rest open a small box.
  Under the group, small grey words say what For video does and what each
  AI button makes and costs. It opens to the right, over the board, because
  the panel is on the left.
- **The board** sits in the middle, as big as fits across and down. Its
  header has the back arrow, the project's name, Add, Preview and Download, the
  header's main button (Tyler, 3 Dec 2026: "move the download button here in
  primary style"; `thumbnail-download-button.tsx`). On a phone Add, Preview
  and Download are their icons alone, so the project's name reads; with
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
- **Everything saves itself** 0.7 seconds after the last change. The panel's
  header says "Saving…" or "Not saved". A save made from an older copy, such
  as one from a second window, is refused with a reload message.

## Shapes

- **Wide:** 1280 × 720, for YouTube.
- **Tall:** 1080 × 1920, for a Shorts, TikTok or Reels cover.
- **The + in the panel's header** makes a new one: from the sent frame
  in either shape (with a video only), blank in either shape, or from a
  template. With none yet, both the board and the panel point at that +.

## For video

For video, the first row of the left panel's ⋮ (Tyler, 3 Dec 2026: "this for
video block should be in the 3 dot dropdown"), picks the video a thumbnail is
for: None, or one of the project's videos (Tyler, 3 Dec 2026: "Optional video
pick"). The row's grey value is the video's name, or None.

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

- **Every thumbnail in the project stays** in the Versions card, newest
  first, two to a row. Each tile's picture is as wide as the tile, whatever
  width the panel is dragged to. A line under it names the video it is for,
  or says "No video". Clicking one opens it on the board, and a screen
  reader hears "Open" and its name ("Open Frame rate check thumbnail"); it
  heard the time it was made until 5 Dec 2026. The open one has the editor's
  picked ring, a dark line with a gap, as a picked text look has; the thin
  grey ring it had was hard to see in light and dark. The trash can deletes one after a
  confirm. The paper plane sends that version to Promo as a picture, drawn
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
- **Only shown.** Nothing stored changes, so a title typed later takes the
  name's place. The rule is `nameThumbnails` in
  `src/lib/content-app/draft-thumbnails.ts`, used by a project's Content, the
  Editors block, Overview and the Versions tiles.

## Layers

The board's layers are the carousel's own (words, pictures and shades,
[carousel-layers.md](carousel-layers.md)) plus the board's own kinds. The
right panel's Layer card moves a layer forward or back and deletes it.
Backspace or Delete deletes every picked layer, and Escape lets go of them,
unless you are typing in a box.

- **Moving and resizing:** drag a layer on the board, and drag its corner dot
  to resize it. The blue outline is the layer's box, not its words: the
  corner dot makes the box bigger or smaller, and words keep their size.
- **Typing on the board (Tyler, 26 Nov 2026: "double click on the text let
  me edit the text inline"):** double-clicking a words layer opens a typing
  box over it with every word selected. The box is laid out exactly as the
  words are, its own letters see-through, so what shows while typing is the
  layer itself, outline and shadow included. Enter starts a new line. Escape,
  or a press anywhere else, ends the typing and leaves the layer picked.
  Typed words lose "One word in yellow", as words typed in the right panel's
  Words box do. A locked layer can't be typed into.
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
  Picture (an upload), Words, Arrow and Circle. A pick shuts the menu and the
  new layer shows picked. On a full board (the layer limit) every pick that
  makes a layer is off and Sticker says "Up to N layers", before any upload or
  frame is asked for; Title and Actor still work, since neither adds a layer.
  On a phone Add, Preview and Download are their icons alone.
  How to move, resize and shift-click layers is the Board card's line on the
  right. Picture files dropped on the board are uploaded and
  added.
- **Stickers:** your own sticker pictures, and any emoji. An emoji is drawn
  by the browser's own emoji font onto a 512-pixel square and kept in the
  library as a picture. The download's drawing has no colour emoji font
  ([stickers.md](stickers.md) says why), so a picture is the only way an emoji
  comes out the way it looks on the board.
- **Arrows and circles** are drawn inside their own box with the same sums as
  the editor's shapes ([shapes.md](shapes.md)). An arrow can point right or
  left.
- **Spots:** a template leaves an empty spot where a picture was. Starting
  from the template fills every spot with the sent frame.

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
  as "the" and "you" don't count. Each has Copy and Use this title. The used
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
  much as it grew, so it stays in its box.

## How it looks on YouTube

**Preview** at the right of the board's header shows while a thumbnail is
open (Tyler, 3 Nov 2026). It opens a dropdown with the
open thumbnail at three sizes, beside its title and "Your channel": Home feed (360 wide), Phone (320 wide) and Up next (168 wide).
A tall cover shows at 180 and 120 wide. **These widths are a first guess and
have not been measured on youtube.com yet.**

## Templates and copying a style

- **Save as a template:** Templates in the ⋮ menu names it. Everyone on the site
  can start from it (Tyler, 3 Nov 2026). Picture layers become empty spots, so
  nobody's picture travels with a template.
- **Deleting:** whoever saved a template, or a site admin, can delete it. The
  trash can asks first, because everyone on the site loses it as a starting
  point. Thumbnails already made from it stay as they are.
- **Copy a style**, in the ⋮ menu, takes a pasted YouTube link or a picture
  from the media library.
  Gemini describes the layout (where the pictures and words are, their
  colours, outlines and boxes) and it becomes a template with empty spots and
  "YOUR WORDS". The other picture is never put on the board or kept. A link's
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
  they came from, and has no For video row in the ⋮, so new ones are for that video.
- **The server checks the project, not the video.** A guest link is for one
  project, and every call checks that project again. The one-video view is
  the screen's, because a guest may edit every video in the project anyway.
  An AI press that names a video, as Copy a style does, is refused unless the
  video is in that project, so no press is ever counted against another
  project's video.
- **Two things a guest can't do**, because the calls behind them are the
  owner's own: upload a picture or an emoji (uploads go to the owner's
  library), and pick an actor. No paper plane either. Every other AI button
  outside this editor stays off for guests
  ([video-project-guests.md](video-project-guests.md)).

## Spend

Picture changes count under "Pictures". The rest have lines of their own:
"Thumbnail ideas", "Thumbnail titles", "Thumbnail check", "Copy a style" and
"Thumbnail translation". With a video, the video's spend limit can refuse a
press before anything is sent. With None there is no video limit, and the
spend is counted under the project alone (`thumbnailBudget` in
`src/server/video/thumbnail-ai.ts`). Gemini's picture reading is priced at 1,120 tokens a
picture, which no real run has been measured against yet.

## Where it lives in the code

- **Data:** `drizzle/0149_video_thumbnails.sql` adds `video_thumbnails`,
  `video_thumbnail_templates` and `video_render_jobs.cover_by_hand`. Applied
  to the local database only.
- **Rules both ends share:** `src/lib/video/thumbnails.ts` (layers, looks,
  templates, the effect filter) and `src/lib/video/thumbnail-ai.ts` (ideas,
  link reading, title repeats, prices).
- **Server:** `src/server/video/thumbnails.ts` (records, stars, covers,
  templates), `thumbnail-export.ts` (drawing and the JPEG) and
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
  maker or an admin deletes one.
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
- **Not yet:** no real picture model, Gemini or writer call has been made,
  because the local keys spend real money.
