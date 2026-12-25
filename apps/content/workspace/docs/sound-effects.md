# Sound effects

The **Sounds** tab of the editor's Sounds panel holds short sound effects to
drop on cuts: whooshes, pops, dings and the like. Where the three tabs sit is in
[editor-chrome.md](editor-chrome.md), "One Sounds button for music, sounds and
voices".

## Using it

- **The look** is Tyler's picture of 20 Dec 2026 ("revamp the sounds tab ui"):
  a small bold name over each group, and each sound a grey tile with no border.
  Elements has the same names and tiles (`panel-group.tsx`).
- **In a tile:** a white play button, the name over its length, a + and, on
  your own sounds, a trash can.
- **Two tiles a row** (Tyler, 20 Dec 2026: "its supposed to be 2 col per row"), or
  one at the panel's narrowest, where two have no room for a name. A name too long for its
  tile goes on two lines. Your own sounds are always one a row, because a file's
  name is long.
- **Hearing one:** the play button on each tile. Only one plays at a time.
- **Laying one:** the + lays it at the playhead on a new lane, or drag the tile
  onto the timeline where it should play. Either way it lands as a sound clip
  at its own length, and pressing play never adds one.
- **Lengths:** each tile says how long the sound is, in tenths of a second.

## The starter pack

Thirty sounds ship with Video, in five groups: Moves, Pops and clicks, Bells
and alerts, Hits, and Funny (`src/lib/video/stock-sounds.ts`).

- **Where they came from:** they were made for this app by
  `scripts/make-starter-sounds.mjs`, which draws each one with ffmpeg from
  sums (tones, noise, sweeps and decays) rather than recording anything. They
  are this app's own work, so there is no licence to follow and no credit to
  show. Running the script again remakes the same thirty.
- **Where they are kept:** twice, because two programs read them. The browser
  plays `public/sounds/<id>.mp3`. The export reads
  `src/server/assets/sounds/<id>.mp3`, which the worker build copies beside its
  bundle the way it copies the fonts. 348KB each time.
- **Nobody's library fills up:** a starter sound on the timeline is a sound
  clip with `stockSound` set and no file of anybody's. Nothing is added to the
  media library.
- **An export where it is the only sound** used to freeze until its time ran out,
  with 16 of the 30: they are mono, and ffmpeg 9.1's AAC encoder never finishes
  some mono sounds that come in out of silence. Since 25 Dec 2026 every export's
  sound has two channels (`buildFfmpegCommand` in `render.ts`), as loud as
  before, and all 30 finish.
- **Replacing it:** Replace media on a starter sound clip swaps in a file from
  the library, and the clip is that file from then on.

## Your own sounds

Above the starter pack, **Your sounds** lists sound files you have added from
the panel's plus menu: Upload a sound, or Make a sound with AI
([ai-sound-effects.md](ai-sound-effects.md)). They follow you into every
project, the same as the music shelf.

- **With none of your own,** one line says how to add one. The number beside the
  name is how many you have.
- **The trash can on a tile** takes it off your sounds. The file stays in the media
  library.
- **Stored:** a mark on the file in `video_sound_effects` (migration 0144).
  Deleting the file removes the mark.
- **Guests:** a guest sent from Project does not see the Sounds panel, because
  your sounds are your own.

## Uploading sound used to be refused

Until 30 Oct 2026 the shell's upload check recognised pictures and video but
no sound format, so every MP3 or WAV was refused with "File content does not
match the selected media type." That was fixed in the shell and copied into
Video, so the Music panel's uploads work too. The repo's
`docs/shell/security.md`, under Media, has the shell's side.

## Checked

- **A real export:** a starter beep laid at one second was silent before it
  and loud from 1.05 seconds (`src/server/video/render-editor-features.test.ts`).
- **The browser:** the panel listed all thirty, Pop played, a Whoosh dragged
  onto a lane became a clip, and an uploaded MP3 was accepted and listed under
  Your sounds at 1.6 seconds.
