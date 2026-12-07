# Exports made in parts

An export with more than three video clips makes its picture in parts. Each
part is one stretch of the film and opens only the videos on screen in it.
The sound is made in one go for the whole film, and the parts and the sound
are then put in one file without being encoded again. A film with three
video clips or fewer is still made in one pass. Small exports are split the
same way: they read the smooth copies, but a video's original while its
smooth copy is still being made.

Tyler, 6 Dec 2026, after "Rain walk Toronto" kept failing with "The export
could not be made": "yes build and measure it", then "go" for this fix.

## Why

ffmpeg opens every input of a command at once, and every video input gets a
decoder that holds its own pile of full-size pictures while it works. The
more threads a decoder has, the bigger the pile. On the live server each
decoder takes 15 threads, one per core plus one.

Measured on 6 Dec 2026 with the walk's own DJI Osmo Pocket 3 files (4K,
10-bit HEVC, 60 frames a second), on FFmpeg 9.1 as live's worker runs it:

| Threads for one clip | Pictures a second | Memory |
| --- | --- | --- |
| 15 (live) | 56 | 955MB |
| 4 | 47 | 318MB |
| 2 | 27 | 193MB |
| 1 | 14 | 184MB |

The walk's edit has 20 video clips cut from four camera files, so one pass
opened 20 of those decoders at once: about 19GB. With no limit, that filled
all 32GB on server1 and stopped every app there. With the worker's 10GB limit
([launch.md](launch.md)), the export was killed and failed in seconds.

Fewer threads was tried first and does not work:
- With 2 threads a clip, the walk's export was still killed, 12 seconds
  into the film.
- With 1 thread it fits, but 4K decodes at 14 pictures a second. That is a
  fifth of real time, past the four times its length a Best export gets
  ([long-exports.md](long-exports.md)).
- Splitting each picture between threads is no help either: the camera's
  files have one slice a picture, so it ran like 1 thread.

Reading the files over the network was ruled out too: local copies of the
same stretches were killed just the same. Test footage made on a Mac never
showed any of it, so measure with real camera files.

## How a part is chosen

`planPictureParts` in `src/server/video/render-parts.ts`:
- **At most three videos a part** (`VIDEOS_PER_PART`), counted from where a
  clip starts being drawn, so a clip blending in counts from before its own
  start.
- **A part ends where a video starts or stops**, and runs as far as it can
  while it holds three or fewer.
- **A clip is in a part if it shows on one of the part's frames**
  (`showsInPart`). It shows from the first frame at or after where it starts
  being drawn, up to and including a frame that lands exactly on its end,
  which holds its last picture. The planner and the drawing ask the same
  question, so a part opens exactly the clips it counted. Clip edges fall
  between frames: at 60 frames a second, a clip ending at 1,010ms ends 0.6
  of the way through frame 60.
- **A moment with more videos on screen at once than three** gets a part of
  its own with all of them, as short as the clips' edges allow, sometimes a
  single frame. That moment takes as much memory as it did in one pass.
- **Parts end on whole frames**, and together they cover every frame of the
  film once.

## How a part is drawn

- **By the export's own graph**, the one a one-pass export uses, given the
  clips on screen in the part and where the part starts and ends. Words,
  stickers, the progress bar, blurs and dips come out as they would in one
  pass.
- **From one frame before its start, with that frame dropped.** In one pass
  a clip ending exactly on a frame still shows its last picture on that
  frame. A part starting on that frame needs a picture of the clip to hold
  there, and opening it a frame early gives it one. Without that, the frame
  came out black.
- **A clip already under way is moved onto one pass's frames.** ffmpeg
  starts a file at its first picture at or after the point it is opened at.
  One pass opens a clip at the clip's start; a part opens it partway, and
  the two first pictures are a fraction of a file frame apart when the
  file's frames and the film's do not line up, such as the walk's 59.94
  against 60. That put a clip one frame early inside a part: a one-frame
  stutter wherever a crossfade crossed a cut. Before drawing a part, each
  such clip is opened both ways for one picture (`partStartShifts`), and
  the difference moves it back.
- **Encoded the same way as one pass:** the same quality settings and frame
  rate, and exactly the part's number of frames.

## The sound

The sound is made first, in one pass over the whole film, by the same graph
with the pictures left out. Videos are opened for their sound only, so no
picture is decoded. It is the same mix a one-pass export makes: levels,
fades, ducking and every clip's place. Evening out the sound then runs on
the joined file as before.

## Disk and time

- **Disk:** the parts and the joined file are on disk together for a moment,
  the same as the second copy evening out the sound makes. The parts are
  deleted before that step, so an export still needs two copies of its file
  in room (`exportDiskBytes`).
- **Time:** each part gets four times its own length, eight for 4K, and never
  less than ten minutes. The sound pass reads the videos once more for their
  sound. The Export window's time guess does not count that read, so a long
  export of many camera clips runs past its guess.

## Measured on the walk

The first 8 minutes of "Rain walk Toronto" at Best with the sound evened
out, through the export's own code. The real camera files were read from
storage over the internet. ffmpeg ran in a Linux container with FFmpeg 9.1,
a 7GB memory limit and 15 decoding threads a clip, as on live
(6 Dec 2026, on Tyler's Mac):

| Step | Most memory | Time |
| --- | --- | --- |
| Sound, 9 clips | 270MB | about 5.5 minutes, nearly all downloading |
| Picture, 4 parts of 2 or 3 videos | 2.2GB to 3.0GB | about 12 minutes |
| Finding where 5 clips under way start | under 80MB | seconds |
| Joining and evening out the sound | under 100MB | under a minute |

In one pass the same edit was killed within 26 seconds. The whole run took
22 minutes for 8 minutes of film on a container with 8 cores, so the
31-minute walk would take about an hour and a half there. Live has 14 cores.

The sound step downloads all of each video once more, because a camera
file's sound is spread between its pictures: about 7GB for these 8
minutes, and about 25GB for the whole walk.

## Proof

`render-parts-export.test.ts` exports two small films both ways and compares
them. One is six plain shots at 30 frames a second with a crossfade, a fade
in, words and music. The other is at 60 with clip edges between frames, a
dip and a slide on cuts, a looped clip and a sped up clip that parts start
inside, and a progress bar. Every frame has the same brightness, the joins
included, and the sound is the same level every 50 ms. That test found the
black frame at a join, the clip one frame early, and a part that opened
three videos when it should have opened two.
