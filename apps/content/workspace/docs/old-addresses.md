# Old addresses

Promo used to keep a page for every screen that moved, which did nothing but
send the old address on to the new place. Fourteen of them are gone. Tyler,
13 Nov 2026, choosing from a code scan's suggestions: "do all 3", one of
which was taking those pages out. An old address that is gone now shows
"not found".

## What is gone

| Address | Where that screen is now |
| --- | --- |
| A project's `?pane=voices` | Assets → Voices on the project's page, `?pane=assets&asset=voices`, since 30 Nov 2026; the old address opens the project's Content |
| `/admin/reddit` | The Projects dashboard |
| `/admin/today`, `/admin/jobs` | Reddit's Today and the Jobs list, in Reddit's lists from the Commenting block on the Projects dashboard |
| `/admin/voices`, `/admin/accounts`, `/admin/reddit-accounts`, `/admin/messages`, `/admin/archive` | The Projects dashboard's Voices, Accounts, Messages and Archive sections; in Content since 27 Nov 2026, Voices and Archive land on Projects (each is a project's own now) |
| `/admin/profiles`, `/admin/proxies`, `/admin/bans` | The Anti Detect dashboard's Profiles, Proxies and Bans sections |
| `/admin/phones`, `/admin/racks`, `/admin/racks/<id>` | The Anti Detect dashboard's Phones, with the Racks block as its filter |
| `/admin/video-exports`, `/admin/video-carousel-exports` | The Projects dashboard. A video's exports are on its Exports panel in the editor, with Clear out old in that panel's header; a finished export also goes into its project's Content. The Exports page went on 1 Dec 2026 (polish batch 14), the Carousel exports page on 27 Nov 2026 |

## What stays, and why

- **`/admin/comments` stays.** It opens Reddit's Sent from the Commenting block with the
  comment's project in Filter, worked out when it is pressed, so it follows a
  comment's account into whichever project it is in now
  ([Old addresses in Networks as modules](network-modules.md#old-addresses)).
  `?replies=<id>` and `?comment=<id>` both open that comment on the right, as `?open=<id>`.
- **A project page's own old commenting addresses stay.** `?side=commenting`,
  `?view=today` and the like open the network's lists from the Commenting block with that project in
  Filter ([Old addresses and notices](commenting.md#old-addresses-and-notices)).
- **`/admin/video-editor/actors` stays.** It sends you to Assets on the
  Projects dashboard, `/admin/projects?section=assets`, and its `?tab=prop`
  (or another kind) becomes `&asset=prop`, so a bookmark opens the same kind
  ([Assets](assets.md)).
- **`/admin/video-editor` stays.** It was Video's own list of projects, with
  its own pin, cog and bin, and still opened on 28 Nov 2026. It sends you to
  the Projects dashboard now: a video's project is a Content project and its
  videos are that project's drafts. A project's editor,
  `/admin/video-editor/<id>`, is a route of its own and is unchanged, and the
  editor's back arrow with no project to name goes to Projects too.
- **`/admin/video-flow` stays.** It sends you to the Flow row of the Projects
  dashboard, `/admin/projects?section=flow`, with the same `tab`, `edit`,
  `node`, `run` and `step`, so a bookmark opens the same flow, run and step
  ([Flow](flow.md#where-it-is)).
- **The video editor's `?panel=thumbnail` stays.** The Thumbnail section left
  the video editor on 3 Dec 2026, so the old address sends you to the
  Thumbnail editor, `/admin/thumbnails/<project>?video=<id>`, on that video's
  thumbnails ([thumbnails.md](thumbnails.md)).
- **`/admin/thumbnails` alone stays.** It sends you to the Editors block's
  Thumbnail editor, `/admin/projects?editor=thumbnail`
  ([editors-block.md](editors-block.md)).

## Video's links to items sent before 12 Nov 2026

Video keeps the Promo address of every item it sent, in Video's own database,
and items sent before 12 Nov 2026 hold `/admin/archive`. Promo cannot change
what Video stored, so Open in Promo on those older items shows "not found".
Tyler, 13 Nov 2026, picked this over keeping the page. Items sent since then
hold the Projects dashboard's Archive address and still open.

## Bell notices written before

A bell notice remembers the address it opens, in `promo_notices.href`.
`drizzle/0236_promo_old_addresses.sql` points every notice still holding a
removed address at the new place. It keeps the rest of the address, such as
`?open=` and `?platform=`, after the section. Today and Jobs notices, and
`/admin/reddit`, open the Projects dashboard, since the project they meant is
no longer known.

## Links to a phone

Everything that links to a phone now writes the Anti Detect dashboard's
address straight away: `/admin/anti-detect?section=phones&open=<id>`. That
covers the phone's bell notices (health, setup check, daily self-test), the
phone window's Copy link, and the phone links on an account, and its ban card. The address does not name a rack, so it stays right when
the phone moves rack.
