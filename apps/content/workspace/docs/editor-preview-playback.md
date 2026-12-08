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

## Before a cut, the next video is already running

A video that follows a plain cut starts playing, still hidden, 150ms before
the cut, from 150ms before its own start. Chrome takes 30 to 50ms to get a
loaded video moving, so it is running when the cut shows it.

## Pieces of one file take turns between two players

A long recording cut into pieces is many clips of one file. They take turns
between two players for that file, in timeline order. The next piece is
already waiting at its spot while the one before it plays.

With a single player per file, the player had to jump across the file at
each cut, and the playhead held while it loaded the new spot.

The code is `src/components/video-editor/editor-preview.tsx`:
`videoElementKeys` picks the player for each clip, and the frame loop parks
each upcoming video, starts it before a cut, and plays it through a blend.
