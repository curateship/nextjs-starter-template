# Stickers

The Stickers row in the studio's Elements panel (called Text until 4 Nov
2026, then Graphics until 5 Nov 2026) is each person's own list. It holds
emoji and pictures from their media library. One press on a sticker puts it on
the frame at the playhead. The carousel editor's Text panel shows the same
list and places a sticker as a layer (see
[carousel-pictures.md](carousel-pictures.md)).

## The list

- **Somebody who has never changed it** sees the eight that have always been
  there: 🔥 ✨ 👀 ☕ 💯 ➡️ ❤️ ⭐. Nothing is stored for them until they add or
  remove one.
- **The + in the panel's header** (Elements in the studio, Text in the
  carousel editor) opens a menu with Emoji and Image, in both editors. Tyler, 2 Nov 2026: "Add the + icon here that opens a dropdown
  to select emoji or image to add". There are no add buttons under the list.
- **Adding an emoji:** Emoji opens a window; type or paste one emoji and press
  Add sticker. On a Mac, Control-Command-Space opens the emoji picker in that
  field.
  Flags, skin tones and family emoji all count as one. Two emoji, a word or a
  plain digit are refused, and the field keeps what was typed.
- **Adding a picture:** Image opens every picture in your library,
  not only the ones on this project's shelf. A logo is uploaded once and then
  used in every project. The window shows your newest 60. With more than that
  it says so, and the search box finds the older ones.
- **Removing one:** hover a sticker, or tab to it, and press the small cross.
  This works on the built-in eight too. Once one of them is removed it stays
  removed.
- **Order:** the list keeps the order stickers were added, with new ones at
  the end.
- **Limits:** 60 stickers, and each one only once. A second 🔥 is refused with
  "That sticker is already in your list."

## Where a sticker is stored

- **One row per person** in `video_sticker_lists`, created by
  `drizzle/0082_video_sticker_lists.sql`. The row holds the whole list as JSON,
  in order. Deleting the person deletes the row.
- **An emoji is stored as the emoji.** A bare ❤ typed without the colour
  marker is saved as ❤️, so the two are one sticker.
- **A picture is stored as its media id only.** The file stays where it
  always was, in the media library. Taking the sticker off the list leaves the
  file alone.
- **Two tabs at once:** every add or remove locks the person's row first and
  writes it before reading, so two tabs saving at the same moment both land.
- **Only your own pictures.** The server checks that a picture is yours and is
  a picture when you add it, and again every time the list is read.
- **The code:** the list rules are in `src/lib/video/stickers.ts`, the reads
  and writes in `src/server/video/stickers.ts`, and the panel in
  `src/components/video-editor/studio-stickers.tsx`.

## What lands on the frame

- **An emoji** becomes a picture clip in the middle of the frame, three seconds
  long, as big as emoji stickers have always arrived. The browser draws it on a
  512-pixel square and keeps it in your library (`src/lib/video/emoji-picture.ts`),
  so the export shows the emoji the editor shows. The same emoji uses the
  picture kept the first time. Its first use takes a moment, with a spinner on
  the tile. In the carousel editor an emoji is still a text layer.
- **A picture** becomes an ordinary picture clip, three seconds long, at 30% of
  the frame's size, in the middle. On a tall 9:16 project a square logo arrives
  324 pixels across out of 1080. It can be dragged on the preview, and resized
  with its corners there or the Size slider in its Picture in picture card
  (see [clip-frame-cards.md](clip-frame-cards.md)).
- **Where on the timeline:** the top lane that has room at the playhead, as
  long as no video or picture on a lane above would cover it. When there is no
  such lane, a new one is added at the top. The Elements panel's Big Title, Bold
  Caption and Subtitle land the same way. Before this, all of them could land
  on a new lane at the bottom, underneath the footage, and be hidden behind it.

## Emoji inside words

An emoji typed inside a text clip's words, a carousel's or a thumbnail's is
drawn as a small picture, in the editor and in the export alike. Before
23 Dec 2026 the export drew each one as a white "NO GLYPH" box.

- **Two open sets:** Google's Noto Emoji for everything but flags, and
  flag-icons for country flags, which Noto's set leaves out (Tyler, 23 Dec
  2026: "Download it" and "Add it"). Their licences are in
  [text-fonts.md](text-fonts.md). They are the packages `@iconify-json/noto` and
  `@iconify-json/flag`, 30 MB on the server together.
- **They don't look like a Mac's emoji.** Every viewer sees the same picture,
  the one in the export. A family is a grey and black drawing in Noto's
  set, not coloured faces. An emoji sticker keeps the Mac's look, because it is a
  picture the browser drew.
- **Why pictures and not a font:** the export's drawing tool (resvg) can't draw
  a colour emoji font. Tried with the Mac's own on 23 Dec 2026, it drew boxes
  and blanks.
- **Size:** an emoji's square is 1.2 times the letters' size and reaches a
  quarter of that size under the line they stand on. It never makes a line
  taller. The export measures the same square, so a line breaks at the
  same word in both.
- **Looks:** an emoji has the words' shadow, and no outline and no colour of
  its own from the words. Letter spacing isn't added after it.
- **Where a line may break:** a video keeps an emoji on the line of the word it
  touches. A carousel and a thumbnail may break on either side of it, and never
  inside one.
- **What stays a letter:** ♥ ❤ ☀ ⚠, the arrows Inter has, ™, © and ® typed
  without their colour marker are drawn by the face, in the words' colour, as
  they always were. A sign no face has, such as ✔ or ☎, becomes a picture.
- **While the pictures load** the browser's own emoji stands in the same
  square, so nothing moves when they land. The Words box you type in always
  shows the Mac's emoji.
- **Two flags have no picture:** Sark, and Ceuta and Melilla, leave a gap, in
  the preview as in the export.
- **An emoji sticker put on a video before 23 Dec 2026** is a text clip of one
  emoji, so it exports this way too. Nothing was converted.
- **Subtitles are left alone.** YouTube draws them.
- **The code:** which characters are emoji and the size of their square,
  `src/lib/video/emoji-words.ts`; the pictures,
  `src/server/video/emoji-drawings.ts`; the page's side,
  `src/components/video-editor/emoji-words.tsx`.

## When a picture sticker's file is deleted

- **The list:** the sticker drops off the next time the list loads. Nothing
  else has to happen.
- **Projects already using it:** a placed sticker is an ordinary picture clip,
  so it behaves like any picture whose file has gone. The clip stays on the
  timeline and shows a broken picture in the preview. It is not removed
  silently. You can see it and either replace the file or delete the clip.
- **Exporting that project** stops with "A clip's file is no longer in the
  library" until the clip is fixed or deleted. That message comes from
  `src/server/video/render.ts`.

## Known limits

- **An emoji in a social sticker's words does not export.** A comment reply, a
  Subscribe button's name and a link tag are drawn on their own
  ([social-stickers.md](social-stickers.md)), so a 🔥 in one shows in the
  editor and comes out as a white "NO GLYPH" box.
- **The play button covers the middle of the preview.** While paused, a 60px
  play button sits over the centre of the frame, which is exactly where a new
  sticker lands. The sticker is there, blurred underneath the button. Grab it
  by an edge that sticks out, or press play first.
