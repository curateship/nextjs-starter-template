# How the editor's player keeps playing

The player in the video editor follows the video it is showing. While that
video is still loading the spot it has to show, the playhead waits for it.
That is right for a slow connection. It is also why a cut or a crossfade
stopped playback whenever the next video was not ready to move at the seam.

## "Buffering" says why it waits

While the video under the playhead is still loading its spot, the picture
shows "Buffering" with a small turning circle in its middle (Tyler, 8 Dec
2026: "If the video is stuck then it should indicator what its doing like
"Buffering""). Without it a slow file looked frozen: a black picture with
only the text clips on it, and a playhead that would not move.

- **Only a real wait:** it shows once the video has been loading for 0.6
  seconds, so a quick load never flickers it, and it goes the moment the
  picture is ready. The player looks every 0.2 seconds.
- **Playing or paused:** a jump to a new spot, a slow first load as the
  editor opens, and a stall while playing all show it.
- **A stall mid-play counts:** while playing, a video that holds only the
  frame on show and nothing after it (`readyState` 2) has stalled, and the
  playhead, which follows that video, stops with it. Paused, the frame on
  show is all it needs. Before 9 Dec 2026 only a video with no frame at all
  counted, so a freeze during play showed nothing.
- **Reduced motion:** the circle only turns when the computer allows motion.
- **Never for a broken file:** a video that failed to load, ran out, or
  loops is not waiting, so the sign stays away.

The code is the `buffering` check in `src/components/video-editor/editor-preview.tsx`.

## Each upcoming video waits on its first frame

A video is put in place 2 seconds before its turn, or before its crossfade
begins. It sits hidden and paused on the first frame it will show, not at the
top of the file. When its turn comes, that picture is already loaded.

Before this, the upcoming video loaded from the top of its file. The jump to
the clip's real start (7 minutes in, for example) only happened when the
crossfade began, 0.3 seconds before the cut. The playhead then waited for it
to load, and the picture faded in from black.

## A crossfade plays the footage just before the clip

During a crossfade or a slide, the clip coming in plays the footage just
before its own start, so it is already moving when it takes over. A 0.3
second crossfade into a clip that starts 7:00.6 into its file shows 7:00.3 to
7:00.6 under the blend. The editor and the export both do this
(`leadInMs` in `src/lib/video/clip-playback.ts`).

A clip with no footage before its start, such as one that begins at the very
start of its file, or one that loops, holds its first frame through the blend
instead. That held frame used to be the rule for every blend, and it read as
the new clip stopping for a moment before it played.

## Before a cut or a blend, the next video is already running

The next video starts playing, hidden and silent, a second before it shows:
a second before a cut, or a second before a blend into it begins, from that
far back in its file. While hidden it plays a little faster whenever it is
behind where the playhead says it should be, up to twice its speed, so it is
in step when it shows. It is never jumped to catch up while it plays.

Tyler, 8 Dec 2026: "the preview clip transition has a slight pause to the
next clip". Measured in Chrome on the Clip preview, every crossfade froze for
0.17 to 0.27 seconds where the clip coming in took over, and so did the cut
into the walk after the preview:

- **Volume 0 switches a video's sound off.** A clip coming in through a blend
  played at volume 0, its sound fade-in starting at its own start. Turning
  the volume up from 0 then stalled the picture about 0.2 seconds. Nothing is
  ever set below volume 0.0001 now, 80dB down, which keeps the sound on.
- **Starting a video with its sound on takes 0.12 to 0.3 seconds**, against
  0.03 to 0.05 without it, and the playhead waits for the video on top. The
  next video used to start only 0.15 seconds before a cut.
- **A jump while it plays costs the same stall again**, so a video that
  starts late catches up by speed, not by a jump.

A clip with less than a second of footage before it (plus its blend) rolls
in for half a second, or 0.15 seconds, whichever its footage allows; one
with none starts where it is shown. Play pressed inside that second starts
the hidden video where the playhead says it should be, not a second behind.

## A short sound never holds the video

A sound whose file is 5 seconds or shorter, such as a click or a whoosh, is
read into memory 2 seconds before its turn and played from there. It starts
exactly on time, and the playhead follows the video through it.

Tyler, 24 Dec 2026: "when the mouse click the subscribe, the video pauses half
a sec". Measured in Chrome, the picture froze for 0.57 seconds at the Subscribe
sticker's click. The player followed any sound at the playhead, and a sound's
own `<audio>` element takes 0.1 to 0.3 seconds to start. The playhead waited,
the video ran on without it, and the player then jumped the video back.

- **Longer sounds still lead:** music and a voiceover play from their own
  element and the playhead follows them, so a voice stays in step with the
  picture. One that starts in the middle of a video can still pause it.
- **Also left to their element:** a looped sound, a sped-up or slowed one, and
  a file the browser can't read into memory.
- **Exports never had the pause.** They mix the sound without a player.

The code is `src/components/video-editor/short-sounds.ts`.

## Pieces of one file take turns between two players

A long recording cut into pieces is many clips of one file. They take turns
between two players for that file, in timeline order. The next piece is
already waiting at its spot while the one before it plays.

With a single player per file, the player had to jump across the file at
each cut, and the playhead held while it loaded the new spot.

The code is `src/components/video-editor/editor-preview.tsx`:
`videoElementKeys` picks the player for each clip, and the frame loop parks
each upcoming video, starts it a second before it shows, and plays it
through a blend.
