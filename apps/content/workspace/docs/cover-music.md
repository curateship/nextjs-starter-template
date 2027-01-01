# Cover music

**Cover**, on a Music row in Tools → Trim clips, swaps music the camera caught
for street sound from the same walk. A Music row could be cut, kept or lowered
until 19 Dec 2026, and lowered music is still in the video.

Tyler, 19 Dec 2026, on who chooses the sound: "Content picks, I can change".

**It cannot promise a video won't be claimed on YouTube.** It covers what the
Music finder found, and music the finder missed stays. Nothing on screen says
otherwise.

## Using it

- **Cover** silences the footage for that stretch and plays street sound over
  it. The row then says **Covered** and leaves the "to check" count.
- **Try another** is the same button once covered. Each press tries the next
  stretch, further away, then starts again at the closest. It swaps the sound
  and never adds a second one.
- **Keep** takes the row off the list and leaves the cover.
- **Lower** on a covered row takes the cover off and plays the footage's own
  sound, quieter. The row stays, marked Lowered, and offers Cover again once
  **Full volume** is pressed, because a cover plays at its footage's level.
- **Each press is one Undo step.**

The stretch also loses its real sounds, such as a voice heard over the music.

## Which sound it picks

`src/lib/video/cover-music.ts`, worked out in the browser from the scan Trim
clips already has ([review-list.md](review-list.md)). No AI and no bill.

- **The same file as the music,** closest stretch first. Footage cut from the
  video can still be used, since its sound is fine.
- **Never music or a loud noise,** plus a second either side of each. Both are
  looked for even with those finders switched off under Walk editing.
- **About as loud as the street** for 10 seconds either side of the music,
  within 6 dB. The cover's level is then matched to it.
- **Two or more are joined** when no one stretch is long enough, none shorter
  than 2 seconds. Each join is a crossfade of a fifth of a second.
- **No fade at the cover's two ends.** The footage beside it cuts straight, so a
  fade there was heard as a dip: 15 dB for a tenth of a second, measured in an
  export on 19 Dec 2026.
- **When there is nothing to use** it says "No quiet stretch in this walk to
  cover it with." and changes nothing.

## The cover on the timeline

A sound clip named "Street sound", on a lane of its own, marked `cover` in the
timeline. It reads the walk's own file, so nothing is uploaded or stored twice.

- **It covers exactly the silenced footage,** so a cut through that stretch
  cuts both, and moving or deleting the footage takes the cover along.
- **It is not a voice or music.** Subtitles following an edit, captions, Clip
  preview, lip sync, beats and a video's list of sounds all pass it by.
- **Music you added yourself** gets quieter under a cover exactly as it did
  under the footage's own sound. Left out, that music would jump up for the
  covered seconds.
- **Trim to what's used** keeps the stretch the cover borrows
  ([trim-to-used.md](trim-to-used.md)).
