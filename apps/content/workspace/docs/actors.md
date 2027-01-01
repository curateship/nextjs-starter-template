# Actors and their character sheets

An actor is a person who appears in your AI clips. Each actor has a character
sheet: several pictures of the same person, such as front, side, full body or
smiling. One of those pictures is the main picture. Actors are shared across
every project, so the sheet is set once and used in every video.

Every first frame used to be drawn from one picture, so a character drifted
from video to video. Sending a front and a side view gives the picture model
more to hold the face steady.

## The sheet

- **Where it is:** Assets, on the Projects dashboard and in every project
  ([Assets](assets.md)). Click an actor's card to open it on the right. The
  Character sheet card sits under Details. A new actor's sheet starts with the picture it was made from, so
  the card appears once the actor exists.
- **Each picture's settings:** a cog shows in the picture's top right corner
  when the pointer is over it, and always on a phone. Its menu holds the
  Label box, Make main (or a ticked "Main image" on the main one) and
  Remove from sheet. One picture's menu is open at a time.
- **Adding an image:** the dashed "Add an image" box, the same size as the
  pictures beside it, opens the Media library. Pick a file
  already there or upload one. The same file goes on one actor's sheet once.
  A sheet holds up to 12 pictures (`MAX_SHEET_PICTURES` in
  `src/lib/video/asset-factories.ts`).
- **Labels:** each picture has an optional label of up to 60 characters,
  saved when you press Enter or close the menu. Clearing the box clears the
  label.
- **The main picture** is the first of the small ones, with a ring round it and a Main badge
  (Tyler, 1 Jan 2027: "put main as the first image and highlighted as main"). What the sheet is
  for is behind the "i" of its heading. The main picture is the face on the actor's card, on the projects
  list and in the AI clip panel's actor picker. "Make main" in another picture's menu switches it.
- **Each change saves at once.** Adding, labelling, making main and removing
  save the moment they are made. The name, description, model, status and
  tags save themselves 700ms after the last change.
- **The card on Assets** reads Active or Inactive and says how many pictures
  the sheet holds. The stored words stay `active` and
  `inactive`; the labels come from `ACTOR_STATUS_LABELS` in
  `src/lib/video/asset-factories.ts`, which the right panel's Status choice
  reads too.
- **Tags** on the right panel are pills. Enter or a comma turns what was
  typed into one, the x on a pill removes it, and Backspace in an empty box
  removes the last one. Tags are lowercased and kept once each, up to 30
  (`MAX_ASSET_TAGS`). They save themselves, like the name. The box wraps
  inside the panel at its narrowest: its typing box no longer keeps the
  browser's own 20-letter width, which ran it 13px past the screen's edge at
  1280 (polish batch 17, `video-assets/tag-input.tsx`).

## Which pictures a first frame uses

- **By default, the main picture alone.** A one-picture actor sends exactly
  what it sent before sheets existed, with the same prompt.
- **Picking more:** when the actor's sheet has more than one picture, step 2
  of the AI clip panel shows "Images of <name> to send". Tap a picture to
  add it or take it off. At least one stays picked.
- **One board:** more than one picture is stitched into one person board,
  with any clothing, hair or prop picked in Extras, so the actor takes one of
  the 3 places Google gives a request. `extras.md` explains the board.
- **Order:** the main picture goes first when it is picked, then the others,
  oldest on the sheet first. A project's look picture always goes last.
- **The prompt** names each tile when a board is sent: "The first picture is
  a board of one person, Mia: tile 1 main picture, tile 2 Side. Draw one
  person, not the board."
- **The record:** each first frame keeps the Media ids of the actor pictures
  it was sent, in order (`video_first_frames.actor_media_ids`). Under its name
  in the panel it says "From main picture, Side". Frames made before 19 Oct
  2026 show no such line, because what they used was never written down.
- **A picture taken off the sheet later** still shows on the frames made from
  it, as "a removed picture".

## How many pictures go at once

Nano Banana (`gemini-2.5-flash-image`), which draws every first frame, takes 3
pictures in one request (Google's page, read 19 Oct 2026). The person board,
the backdrop and the project's look picture fill those 3 at most.

The board holds 4 pictures, counting the actor's angles and the clothing, hair
and prop picked in Extras together. The panel refuses a pick past that with "A
board holds 4 pictures. Take one off first.", and the server checks the same
number again before anything is paid for (`BOARD_TILES` in
`src/lib/video/extras.ts`).

The board is one picture, so it costs no more than one picture would on a
request that costs $0.039 anyway.

## Missing angles

Under the sheet's pictures, while the sheet has no left or no right side
view, a button makes the ones it lacks from the main picture, with the
price on it: "Make left and right side · $0.08", or "Make right side · $0.04"
when only one is missing (Tyler, 4 Dec 2026: "Left and right side").

- **Which are missing:** a side is there when a picture on the sheet is
  labelled with the word "left" or "right", so a side view added by hand and
  labelled counts. An unlabelled one does not; label it to hide the button.
- **How they are made:** from the main picture, with the actor's own model
  and description, asked for a full profile of that side with the same face,
  hair, clothing and build. Each lands on the sheet labelled "Left side" or
  "Right side" and is saved to Media.
- **The price** is one picture from the actor's model for each side made. It
  is paid when pressed; a side already made stays if the next one fails.
- **No button** when the sheet has both sides, or no room for the missing
  ones (a sheet holds 12).
- **What can go wrong:** the face can drift from the main picture. Take the
  picture off the sheet and press again.

The code: `makeMissingAngles` in `src/server/video/asset-factories/actors.ts`,
the words in `src/lib/video/actor-angles.ts`.

## Re-pose

Re-pose makes a new picture and makes it the main one. The picture it
replaces stays on the sheet, where it can be made main again or taken off.

## Its voice

An actor can have a voice, picked in the right panel's Character card from
the same list the Read a script with AI window offers, your own voices included. In the Read a script with AI
window an Actor field sits above Voice. Picking an actor fills in its voice,
and the voice can still be changed for that one voiceover. Tyler, 4 Nov 2026:
used by voiceovers only, so AI clip shots and brief-to-video don't read it.

- **No voice:** the Read a script with AI window says the actor has none yet and leaves the
  voice as it was.
- **A voice no longer listed** (its key was removed): the right panel shows it
  as "A voice no longer listed" so a save doesn't quietly change it, and the
  Read a script with AI window says so instead of picking it.
- **Deleting one of your own voices** takes it off every actor that spoke in
  it, so the actor has no voice rather than one nobody can use
  (`deleteClonedVoice` in `cloned-voices.ts`).
- **Saving from the AI clip panel**, which has no voice field, keeps the voice
  the actor had.

It is `video_actors.voice_id`, added by migration 0150.

## What removing and deleting keeps

- **Taking a picture off the sheet** removes it from the sheet only. The file
  stays in Media.
- **The main picture cannot be taken off.** "Pick another main picture before
  removing this one." An actor always has one.
- **Deleting an actor** removes its sheet and its first frames, never the
  files. The pictures stay in Media.
- **Deleting a file from Media** takes it off every sheet it was on. The main
  picture cannot be deleted from Media while it is an actor's main picture.
- **Deleting a project** never deletes a file that sits on a sheet, even one
  that started as that project's first frame (`mediaStillInUse` in
  `src/server/video/media-in-use.ts`).

## Where it lives

- The table is `video_actor_sheet_pictures`, added by
  `drizzle/0119_video_actor_sheet_pictures.sql`. That migration gave every
  existing actor a one-picture sheet of its main picture.
- The main picture is still `video_actors.image_media_id`, so everything that
  showed an actor's face reads the same column as before.
- Server code: `src/server/video/asset-factories/actors.ts`. The window's card:
  `src/components/video-assets/actor-sheet-card.tsx`, inside `actor-record.tsx`.

## Not built yet

These are later parts of task `features/42-actor-character-sheets.md`:
adding a first frame to the sheet, sending the sheet on Re-pose, the same-person check, and a description
kept apart from the pose. Sending the sheet with a shot was built by task
`ai-generation/04-veo-keeps-the-character.md`; `extras.md` says how.

## On Wan and Seedance

A shot made on Wan 2.7 is sent the same person board and backdrop as a Google
shot, beside its first frame, on the first piece only. With an end picture or a
voiceover, Wan takes neither, so the first frame alone shows who it is. A shot
made on Seedance 1.5 Pro is never sent the board: Seedance refuses a first
frame and reference pictures in one request. `wan-and-seedance.md` has the
details.
