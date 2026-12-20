# Send to Promo

**Gone from Content since 16 Dec 2026** (Tyler: "Remove it", of Add to
project). The editor's Exports panel, the Videos tab and the Thumbnail board
have no Add to project, and its window is deleted
(`workspace/tasks/Content/09-one-list-no-archive.md`). What it did now
happens without it:

- **A finished export lands on its own card** in its project's Content, one
  posting copy per shape ([archive.md](archive.md), "One list").
- **The networks a draft waits in** are ticked in that card's Status card.
- **Another project:** Move to on the card's ⋮ moves the video, its copies,
  thumbnails and language copies together. Copy to went with it ("Keep Move
  to, drop Copy to").
- **Language copies** have cards of their own.
- **A thumbnail** is posted from the thumbnail editor's own picture, not a copy.

The in-app landing (`startPromoSends` → `/api/connect/video/items`) still
runs: it is how an export lands. A landing that fails rings the bell "<name>
isn't ready to post", and a click on the card tries again. The
`video_promo_picks` table that remembered the window's picks was dropped
(`drizzle/0314`). The rest of this page is how the window worked until then.

**In Content the button says Add to project** (Tyler, 27 Nov 2026: "Add to project"), since Video and Promo are one app. Its window is Add to project, a finished one reads "Added to <project>", and a failure "Adding it to the project failed. Try again." The page below keeps the feature's old name, Send to Promo, as the code does.

A finished video export is already in its project's Archive by itself since 9 Dec 2026 ([archive.md](archive.md), "A finished video export lands here by itself"), so Add to project is now for sending words and network drafts with it, or for sending it to another project.

**A carousel is never sent from here in Content** since 27 Nov 2026: its finished export goes into its own project's Archive by itself, with its PDF when that was the export ([archive.md](archive.md), "A finished carousel lands here by itself"). The carousel parts below describe how the window still handles a carousel export, which nothing opens it on now.

**In Content** there is no Settings → Promo and no key to paste: the link to the Archive sets itself up, and every call stays inside the app (`content-app.md`, "The links between Video, Promo and Viral"). The rest of this page holds as written.

Send to Promo copies a finished video, carousel or thumbnail into a project's Archive in the Promo app. A video export's item points at the export's own file since 16 Dec 2026, and everything else is copied; deleting the export never breaks what is in the Archive either way ([archive.md](archive.md), "Files the Archive shares"). The task is `workspace/tasks/promo/01-send-to-promo-and-archive.md`. Promo's side is in Promo's `workspace/docs/archive.md`.

## Setting it up

- **Promo makes the key.** On Promo's Settings → Video, Make a key, then Copy.
- **Video keeps the address and the key** on Settings → Promo. Both save themselves as they are typed or pasted. The key is scrambled before it is stored, and only its last four characters show again.
- **Test this key tells Promo where this Video is.** Promo only fetches files from, and only calls back to, the Video address that last pressed Test. So Test has to be pressed once before the first send, and again if Video moves to a new address.
- **The key decides whose Promo projects you see.** Things sent land in the projects of the Promo admin who made the key.
- **Sending is admin only**, because the key is the site's and puts files into Promo. A guest sent in from the Project app never sees the buttons.

## Where the button is

- **Exports page:** gone from Content on 1 Dec 2026 (polish batch 14), and with it ticking several rows to send them at once.
- **The editor's Exports panel:** the same paper plane on each finished export.
- **The Videos tab:** Add to project in a row's menu sends that video's newest finished export. With none yet it says "Export it first". The Carousels tab has none since 27 Nov 2026.
- **The Thumbnail board:** the paper plane on a version's tile sends that thumbnail as a picture. Any version can go, starred or not. Video draws it as a JPEG at 1280 × 720 or 1080 × 1920 when the send starts.

## The send window

- **Promo project:** every Promo project, with tick boxes. Any number may be ticked, and each gets its own copy. It opens on the projects picked last time for the same video or carousel project.
- **Leave a draft in:** the networks the ticked projects use, out of Instagram, TikTok, LinkedIn and X. A ticked network gets a draft waiting in its post writer in Promo. X is greyed out for a video, because X takes pictures only.
- **With every language copy:** shown for a video that has language copies, and ticked to start with. Each copy's newest export in the same shape goes too, and Promo keeps them together. A copy with no export in that shape is skipped and named.
- **Also as a PDF for LinkedIn:** for a carousel. The carousel's PDF, one slide a page, goes with it for a LinkedIn document post.
- **Also as a slideshow video:** for a carousel. Video makes a tall 9:16 video with a new slide every 3 seconds and sends it as a video of its own, kept together with the carousel in Promo. The sound is one of your music tracks, or none (Tyler, 4 Nov 2026: "Pick a sound"). The music fades over the last second. A picture slide holds for its 3 seconds; a video slide plays its first 3. Making it takes a few seconds, so the window shows "Making the slideshow and sending it" while it works.
- **Already in Promo:** when the same export was sent to a ticked project before, the window asks to "Replace the one in the archive" or "Send as new". Replace puts the new file, words and subtitles on the same archive item, and its drafts and posted marks stay. Posts already made keep the old video.
- **Pressed again while it is on its way:** the same thing going to the same project is not sent twice. The press shows the send already going (Tyler, 16 Dec 2026: two presses 20 seconds apart had left Young street walk in the Archive twice). Once it has arrived, a new press asks Replace or Send as new, as above.
- **After Send:** one line per project, with a bar while Promo fetches the file, then "Sent to Launch week" and Open in Promo, or why it did not arrive and Try again.

## What goes with the file

- **The words:** the export's title and description, and a carousel's caption.
- **The cover:** the export's cover, which is the starred thumbnail when there is one.
- **Subtitles:** the video's own subtitles as an .srt file when it has any ([subtitles.md](subtitles.md)), timed to the export the way their Download is: moved later by an intro, and only the lines inside a part, counted from its start. Tyler, 5 Dec 2026: "Yes, Promo uses them". A video with none sends its captions instead, as before: the text clips written from speech, the ones with word times or a voice line behind them. Words typed by hand, such as a title, are left out, and an export of part of a project gets only the captions inside that part, timed from its start. Both are read from the video as it is when the send starts, because an export keeps no copy of its timeline.
- **YouTube description:** the video's own description, as typed ([youtube-description.md](youtube-description.md)). It lands as the Archive item's YouTube words, so New post starts with it when its box is empty. Replace puts a newer one in place of the old and leaves the other networks' words alone. A video with no description sends none, and its item has no YouTube words.
- **A carousel's slides,** one file each, in order. Promo never gets the ZIP.
- **Where to edit it:** a link back to the video or carousel in Video, for Edit in Video in Promo.
- **The Viral idea:** when the video's draft came from Viral's Send to Video, the idea's id goes too (`viralIdeaOf` in `src/server/video/promo-sends.ts`). Promo keeps it on the archive item and tells Viral when a post made from it goes up (`apps/promo/workspace/docs/viral-link.md`).

## On the Exports row

- **Under the name:** "Sent to Promo · Launch week" with Open in Promo, "Adding to Launch week · 680 MB of 6.16 GB copied" while it goes, in the same units as the export's size (Tyler, 16 Dec 2026, of the old "10 out of 100": "that makes no sense"), or "Didn't reach Launch week" with the reason and Try again. A carousel's slideshow has its own line.
- **Try again** sends the same send again under the same id, with a new token. Promo deleted everything from the failed copy, so it starts clean.
- **The bell** rings in Video when a send didn't reach Promo. Promo's bell rings when something arrives.

## Posted and asked for

- **Posted marks:** when a post goes out from something this sent to the Archive, the video or carousel reads Posted, because its status is worked out from its Archive copies' posts ([content-status.md](content-status.md)). Until 9 Dec 2026 Promo told Video, which set a hand-set tag to Posted.
- **Open in Promo** is kept only when its address is on the Promo address saved on Settings → Promo.
- **Try again** starts a send's three-hour clock again, and two presses at once send it once. A send that fails keeps Promo's own words, or "The send to Promo failed. Try again." when the reason was the server's own text, which goes to the log instead.
- **Ask for a video is gone** in Content: the Archive's Create video makes the video in the same project and opens the editor (`archive.md`). A video asked for before still shows "Asked for in Promo:" and its brief under its name, kept on the video.

## How the two apps talk

Every call carries the key as `Authorization: Bearer <key>`. A wrong key gets 401 and nothing else.

- **Video → Promo `POST /api/connect/video/hello`:** Test, with Video's address.
- **Video → Promo `GET /api/connect/video/projects`:** the send window's project list.
- **Video → Promo `POST /api/connect/video/items`:** one send. Promo answers at once and copies after.
- **Video → Promo `GET /api/connect/video/sends/<id>`:** how a send is doing.
- **Promo → Video `GET /api/connect/promo/file/<token>?part=main|cover|pdf|slide-N`:** a file of the send. The token is the guard: 32 random bytes, only its hash kept, one send's files only, good for 2 hours or until the send arrives.
- **Promo → Video `POST /api/connect/promo/events`:** `arrived`, `failed` or `posted`.

## Limits

- **The bar is Video's own count** of the bytes Promo has fetched, written every 2 seconds. The window looks every 2 seconds, and asks Promo itself at most every 20 seconds a send, because Promo's own news usually lands first.
- **A send still on its way after 3 hours** is taken as failed, with a bell.
- **One press takes at most 50 exports and 10 projects.** Sending is limited to 60 presses an hour per person.
- **Files Video makes only for a send,** a drawn thumbnail or a slideshow, are kept under `video/promo-sends/` and deleted once Promo has its copy. One whose send failed stays until it is tried again.

The sends are `video_promo_sends` (`drizzle/0151_video_promo.sql`). A requested video's brief is `video_project_videos.promo_brief` (`drizzle/0152_video_promo_more.sql`). The code that still runs is `src/server/video/promo-*.ts`.
