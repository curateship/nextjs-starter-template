# Admin settings

Flowfly's own settings are in the left ⋮ at `/admin/flowfly`, under Settings.
Until 1 Jan 2027 they were eleven pages under Settings → App settings. Tyler, 31
Dec 2026: "move settings from settings page into 3 panels dashboard 3 dot
dropdown where appropriiate. I want as little settings in settings as possible
but prefferbly everything". The Settings page now holds only the shell's.

| In the ⋮ | Holds |
| --- | --- |
| Rows | Pause new rooms, Pause all chat, Break background, Break message, Notion timer, AI generation, Pixabay key |
| Seasons, Made-up members | A view each, with a back arrow |
| Backgrounds and sounds | Shuffle, Default sound, Default background |
| Uploads and sharing | Check first shares, Shares a day, AI names and tags, Pixabay links a day |
| Rooms | Limit room size, People in a room, Weekly rooms a host, Invites a room |
| Room chat | Blocked words, A message with one, Messages a minute |
| New accounts | Focus, Short break, Long break, Long break after, Daily goal |

- **A setting that is only on or off flips with one click on its row,** and the
  same click puts it back. What it does is behind its "i". It is the shell's
  row (`MenuSwitchRow`), the same one every app's left ⋮ has.
- **A simple field changes on its row** or in a small box under it. Only the two
  with a lot in them open a view (Tyler: "Simple fields in the 3 dot dropdown
  does not need open its own panel. Those are reserved for settings with a lot of
  options"). Three or more that belong together fold under a heading.
- **Labels are short, and the longer explanation is behind an "i"**, on the row
  or in its box.
- **A link can open one:** `/admin/flowfly?settings=pomodoro-seasons`. The ids are
  `POMODORO_SETTINGS_TABS` in `src/lib/pomodoro/app-settings.ts`, the same ones
  the old pages had.
- **The old addresses, `/admin/settings/pomodoro-<name>`, open the same setting
  on the Flowfly dashboard** (`settings.moved` in `src/app/options.ts`).

The code is `src/components/pomodoro/flowfly/`: `flowfly-settings.tsx` (the
rows and groups), `seasons-settings.tsx`, `made-up-settings.tsx`,
`setting-rows.tsx` (the rows with a box or a list of answers) and `app-setting-saves.ts` (reading and
saving). Every save writes one `pomodoro_audit_logs` row with the resource
`settings`.

## How a setting saves

- **There is no Save button** (Tyler, 9 Oct 2026: "it has to be auto save"). A
  pick saves the moment it changes. Typing saves 700ms after the last key, and
  at once when the box closes or Enter is pressed.
- **The page header says where the save stands**: Saving…, Saved, or Not saved
  with the reason. A refused save also says why in the error toast and the row
  goes back to what is stored.
- **A value that fails its check is not sent.** A season with no name, two
  seasons sharing a day, a blocked word over 40 letters or a list over 300 reads
  "Not saved." under the box, and what was typed stays there until it is fixed.
- **The settings are read once and held**, so closing and opening the ⋮ shows no
  loading line, and every row that reads one setting changes together. A setting
  another admin changed shows after a reload.
- **Only two things ask first:** removing the Pixabay key and removing all
  made-up members.

The settings live in `pomodoro_settings` (migration 0124), one row per setting,
each checked against its shape in `src/lib/pomodoro/app-settings.ts` on every read
and write. A missing row, or one that no longer fits, reads as the default, so
nothing changes until an admin saves. The server holds them for five seconds.

## Backgrounds and sounds

- **Shuffle** is for guests, and for members who haven't picked their own. Tyler,
  8 Oct 2026. On, they get shuffle for both, from free items for a guest. Off,
  they get the defaults below. It starts on: Tyler, 9 Oct 2026, "shuffle is on
  automatically for all users until they choose a song or theme." A site where
  an admin already saved it off keeps it off. "Haven't picked" means the personal room's sound
  or background is still empty; a member who chose silence saved `none` and keeps it.
- **Default sound and default background**, from free Live items only, because guests
  get them too. With none set, a guest gets a random free pair as before, and a
  member who never picked gets silence and Lofi girl.
- **The default background is also the fallback** for anybody whose background was made a
  Draft or deleted. Lofi girl stays the last fallback, because its files ship
  with the app.
- **AI names and tags**, under Uploads and sharing. On, the
  upload window asks Claude Haiku 4.5 for a name and two or three tags from
  each file's name. It starts on and needs the Anthropic key in Settings → AI.
  Off, the window keeps the file name and no tags. See [Your own backgrounds and
  sounds](own-media-uploads.md#ai-fills-in-the-name).
- **Pixabay links a day**, for one member, in the same group, 10 to
  start. Members paste Pixabay picture and video links in the upload window,
  and every import spends the site's one Pixabay key. Counted over the last
  24 hours. See "From a Pixabay link" in [Your own backgrounds and
  sounds](own-media-uploads.md).

## Notion timer

One row, on by default (Tyler, 7 Nov 2026:
"Add enable and disable notion timer in settings"). Off, `/embed/timer` shows
that the timer is turned off, in place of the timer. See [The timer
inside Notion](embed-timer.md#switching-it-off).

## AI generation

One row. **It starts off**, unlike
every other setting here, which starts as the app already behaved. Tyler, 15
Nov 2026: "I want to hide the ai features for pro users because this feature
is not ready to go live but it will eventually. I just want to hide it for
now." What off hides, and what it leaves alone, is in [AI backgrounds and
soundscapes](ai-generation.md#hidden-until-it-goes-live).

## Seasons

A sound and background that replace the defaults between two dates, such as a
snow background through December. Each folds under its own name. Two seasons may not share a day, and the view says which
two clash. Members who picked their own are not touched. Today is the server's
UTC day, near enough for a season measured in weeks.

## Breaks

A break background and a break message, shown to everybody while a short or long
break is on. Both start empty, which changes nothing. See
[The break card](break-card.md) for what people see.

- **The break background** is a free, Live background, because guests take
  breaks too. "None" leaves everybody's own background alone.
- **The break message** is up to 600 characters. Typing saves the same way as
  every other box. Over 600 reads "Not saved." under the box and is not sent.

## Rooms

Limit room size (off means no limit), then people in a room, weekly rooms a host
(5) and invites a room (20). See [Rooms in the admin](rooms-admin.md).

## Room chat and the two pauses

Blocked words (held or starred), messages a minute (20), Pause new rooms and
Pause all chat. While either pause is on, a line over every Flowfly list says so,
and its link opens the ⋮ on them. See [Admin safety tools](admin-safety-tools.md).

## New accounts

The focus, short break and long break lengths, the sessions before a long break,
and the daily goal a new account starts with. Only accounts made after the save
start there (`loadOrCreatePreferences`), and guests who have not changed their
own timer. Existing members keep their settings.

A guest's page draws the code's 25 minutes on its very first frame and then the
admin's numbers once the timer reads its state, because the timer's first frame
comes from the code rather than the page's data.

## Pixabay

The API key "Import from Pixabay" uses on the Backgrounds page to copy pictures and
videos (see [Backgrounds and sounds in the admin](catalog-admin.md)). A free key
comes with a Pixabay account at pixabay.com/api/docs. Music links need no key,
because nothing is fetched for a sound.

- **The key never reaches the browser.** It is one `pomodoro_settings` row,
  `pixabay.apiKey`, scrambled with the shell's secret encryption before it is
  stored, and kept off the list of settings the other rows load, which goes to
  the browser whole (`src/server/pomodoro/pixabay-key.ts`). The Pixabay row
  asks the server on its own and hears back only whether a key is saved and
  its last four characters. Anything that ever exports or lists
  `pomodoro_settings` rows must leave this one out.
- **Pasting a key saves it** once it looks like one: 10 to 100 characters with
  no spaces. Anything shorter is not sent, and leaving the field says what is
  wrong. Remove asks first; links still waiting are then refused with "No
  readable Pixabay API key is saved". Both write a `settings` audit row.
- **A key that can no longer be unscrambled**, because the server's
  `CUSTOM_SHELL_SECRET_ENCRYPTION_KEY` changed, shows a line saying to paste it
  again. With that setting missing, Save says "Secret storage is not set up"
  and stores nothing.

## Made-up members

How many made-up members there should be, the most hours any of them focuses
in a day (in quarter hours), a pause for all of them, one row per
behaviour (`simulated.switches`), the "Real members above" and "Fade
after" hours (`simulated.realFirst`), the soonest and latest seconds before a
made-up member visits a real room (`simulated.realRoomVisit`, 10 and 60 to
start; the soonest may not be later than the latest), plus the Make them now and Remove all
buttons. How they sound holds the daily chat limit, in dollars on screen and in
cents where it is stored (`simulated.chatCap`).
Flipping the pause writes a `simulated_pause` audit row with the resource
`simulated` instead of a `settings` one. Everything else about them is in
[Made-up members](made-up-members.md).
