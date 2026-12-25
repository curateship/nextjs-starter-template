# Social stickers

Three ready-made stickers sit under Social in the Elements panel: a comment
reply, a Subscribe button and a "Link in bio" tag. A fourth, a question box,
was built on 4 Nov 2026 and taken out the same day (Tyler: "Remove the
question box"). Each one
lands at the playhead, and you place it like a circle: drag it on the preview,
or drag a corner dot to make it bigger or smaller. They are video only; a
carousel has none (Tyler, 4 Nov 2026: "Video only").

## The four

- **Comment reply.** A reply to a viewer's comment, in TikTok, Instagram or
  YouTube's look. TikTok's says "Reply to Sam's comment" over the words with a
  bubble tail. Instagram's has the name over the words, "Reply" under them and
  a heart. YouTube's is dark, with "@sam · 1 day ago", a thumbs up and Reply.
  The words wrap to at most five lines and end in "…" past that.
- **Subscribe button.** YouTube's red Subscribe with the bell, TikTok's Follow
  or Instagram's blue Follow. A new one starts as YouTube's on a video wider
  than it is tall, with its ding, and as TikTok's on a tall or square one
  (`startingPlatform` in `src/lib/video/social-stickers.ts`). There is nothing else: no name, picture or bar
  behind it (Tyler, 24 Dec 2026: "remove the channel avatar and name"). It
  lands at 45% of the frame's shorter side. A sticker laid before then still
  holds its name and picture, which are not drawn. It plays a short film: a cursor comes in at 0.4 seconds, presses the button at 1.1 seconds,
  the button turns to Subscribed or Following, and the cursor fades by 1.9
  seconds. On YouTube's the cursor stays and goes on to the bell (Tyler, 24 Dec
  2026: "hover over the subscribe button and click and then hover over the bell
  and click"). It presses the bell at 2.2 seconds, the bell fills in white and
  rings, and the cursor fades by 3 seconds, so a YouTube sticker needs at least
  3 seconds on the timeline to play it all. A Click sound lands on a lane of
  its own at the 1.1-second press. The sticker and the click are put down as
  one Undo step. The click is a sound clip of its own, so it can be moved or
  deleted.
- **Its sounds go with it** (25 Dec 2026; until then they stayed behind). Move
  the sticker and its click and ding move too; delete it and they go, with
  the lanes that leaves empty. One Undo puts everything back. A sound you
  moved by hand stays where you put it, and so does one on a locked lane: only
  a sound within 10 ms of its press follows (`soundsOnTheirPress` in
  `src/lib/video/press-sounds.ts`). A sound with another clip in its way lands
  beside it, as any moved clip does. Subtitles and marks never follow these
  sounds.
- **The bell's ding.** A sticker that starts as YouTube's, or picking YouTube in
  "Which app's button", lays a soft ding
  at the bell's press (Tyler, 24 Dec 2026: "the bell should sounds like a bell
  sound"). It is the first 0.8 seconds of the Chime starter sound at 20%
  volume, faded out, because the starter sound called Ding was "too
  oxnoxious". It sits on a lane of its own, so a longer click sound never
  runs into it, and it is one Undo with the switch. Picking TikTok or
  Instagram takes it and its lane off, because their buttons have no bell. A
  sticker of 2.2 seconds or less gets no ding, because it is gone before the
  mouse reaches the bell. The ding carries the sticker's id (`pressFor`) and
  `bellPress`, so the Click sound picker leaves it alone. Like the click, it
  can be moved, changed or deleted by hand.
- **Choosing the click sound.** The Subscribe sticker's settings have a Click
  sound picker (Tyler, 4 Nov 2026: "I want to choose a sound in the
  archive"): No sound, any of the 30 starter sounds, or one of your own from
  the Sounds panel, shown as "Yours: …". The sound clip carries the sticker's
  id (`pressFor`), so choosing another swaps that clip in place, No sound
  deletes it, and choosing one when there is none lays it on a lane of its
  own at the press. Each is one Undo. A guest sent from Project has the
  starter sounds only. Copying the sticker together with its click and
  pasting gives the pasted sticker the pasted click. A click copied, pasted,
  duplicated or split on its own is an ordinary sound, linked to no sticker,
  so it stays when the sticker is moved or deleted.
- **Link in bio.** A white pill with a link symbol and editable words, at most
  24 letters, and an arrow pointing down or up.

## Turn on CC

The fourth tile under Social lays a text, not a sticker: "Turn on CC
(subtitles) for the stories along the way". Subtitles only show for viewers
who switch CC on, and this tells them to (`src/lib/video/turn-on-cc.ts`).

- **Where it lands:** at the playhead (Tyler, 23 Dec 2026: "At the playhead"),
  on the highest lane with room for it over the footage, or a new lane on top.
- **How it looks:** white Inter 48 with a black outline, top middle, 5 seconds,
  as the walking-tour skill lays it. After that it is an ordinary text clip.
- **One a video:** a second click adds nothing and picks the one there. A text
  clip whose words hold "Turn on CC" counts, whatever it is called.
- **The Export window** says when a wide video with subtitles has none
  ([review-list.md](review-list.md)).
- **The Subscribe button waits for it:** it should start at least 2 seconds after
  this text does, and the first subtitle 2 seconds after both are gone. Tools →
  Subtitles and the Export window say when either comes in too soon, with
  **Move it** ([subtitles.md](subtitles.md), "The opening").

## Name and picture

A new comment reply starts with your profile's name and picture (Tyler, 4 Nov 2026:
"Profile, then edit"). Both can be changed on each one in the "Who it's
from" card, and the picture comes from your media library. With no picture
the sticker shows the name's first letter on a purple circle. A guest sent
from Project starts with their own name and no picture, and can't pick one,
because a guest has no media library.

The sticker keeps the picture's address. The export turns that address back
into one of the owner's own files before reading it (`social-pictures.ts`), so
a sticker can never pull in somebody else's picture. If the file has been
deleted, the export draws the first letter instead of failing.

## Arriving

Every sticker arrives with Pop and can use None, Rise or Bounce instead. These
are the caption entrances, a quarter second long (`caption-animations.ts`).
Fades and timing are the same as on any shape.

## How it is drawn

A sticker is a shape clip with `shape` set to `comment`, `subscribe` or
`link-in-bio` (`src/lib/video/social-stickers.ts`). Its box is a
shape's two points, and the sticker is drawn as big as fits in that box, in
its middle. Changing the words or the name grows or shrinks the box's height
to the sticker's new shape, keeping its width.

The preview and the export draw the same SVG from that file. The preview puts
it in the stage's shape layer. The export draws it to a picture with resvg in
Inter SemiBold, one picture per frame while it arrives or its cursor moves,
then one still for the rest. Lines are cut by an estimate of the letters'
width, not by measuring, so both ends break them in the same places. While a
sticker is picked and the video is paused, the preview shows it just after it
has arrived, so the Subscribe button reads "Subscribe" and has no cursor.
Paused and not picked, it shows the moment at the playhead, except inside its
arrival, where it shows it arrived too: Pop starts a sticker 35% bigger, and
a new sticker lands with the playhead on its first frame, so letting go of it
used to make it jump bigger (Tyler, 20 Dec 2026: "keep expanding if I
unselect it"). The arrival plays when the video plays (`socialPreviewMs`).

**Emoji** in a comment, a name or a link tag are drawn as pictures from the open
sets a text clip uses, the same in the preview and the export
([stickers.md](stickers.md), "Emoji inside words"). A name that starts with an
emoji shows it on the round picture. A long comment is never cut in the middle
of one.

## Where it lives

- The Elements panel's Social section: `TextPanel` in `studio-panels.tsx`.
- The settings: `social-sticker-inspector.tsx`.
- Tests: `social-stickers.test.ts`, `render-social.test.ts` (a real export:
  red before the press, grey after, the bell filled in once pressed, the
  picture drawn, the name in white),
  and the Undo test in `editor-store.test.ts`.
