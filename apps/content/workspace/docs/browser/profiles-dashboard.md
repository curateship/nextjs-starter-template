# Profiles, on the Anti Detect dashboard

Every isolated browser in one table, the Profiles section of [the Anti Detect
dashboard](../anti-detect-dashboard.md) (`/admin/anti-detect?section=profiles`;
the old `/admin/profiles` is gone, [Old addresses](../old-addresses.md)): which proxy it uses, whether it is
open, who is signed in inside it, and when it last ran. Opening a profile's browser, signing
in and clearing a captcha all start here. Tyler, 5 Oct 2026: "proxy and browser
isolation is an app wide feature, not just a reddit feature."

The behaviour is copied from anti-detect's profiles dashboard. Since 12 Nov
2026 the table is `src/components/anti-detect/profiles-section.tsx` and a
profile opens on the right (`profile-record.tsx`); `profile-dialog.tsx` holds
New profile's popover, `browser-panel.tsx` the
browser itself, and `profile-groups-dialog.tsx` folders and labels, in
`src/components/browser/`. [Browser profiles](profiles.md) explains the record.

## The table

- **Profile.** Its name, its label, its folder and its tags.
- **Proxy.** The proxy's name alone. Its grade and its last test each have
  their own column, as on Proxies (Tyler, 10 Dec 2026).
- **Grade.** The proxy's grade, Good, Watch, Bad or "Not checked", in its own
  column as on Proxies. Empty for a profile on "This computer". Sorting by it
  puts Bad first and "This computer" last.
- **Test.** The proxy's last test: its country and speed when it worked,
  Failed or Untested. It is the same badge
  Proxies' Test column draws. Empty for "This computer". Sorting by it puts
  Failed first.
- **Browser.** Open, Opening, Stopping or Stopped, from the session row and the
  job queue. "On its old proxy" when the open browser went out through a proxy
  the profile no longer uses. **Waiting**, with no spinner, is an open that
  nothing is working on, because the browser program has stopped checking in
  (see "When the browser program is not running" below).
- **Signed in.** Every account that uses the profile, on any network, with who
  it is signed in as: "Reddit: u/name", "X: name", "YouTube: signed out". A
  profile whose only account is a Reddit one names Reddit alone. It is read from
  what the browser program saved after its last job. The dashboard never asks a
  browser.
- **Last ran.** When its newest browser run started.
- **Actions.** Open the browser, or show it while it runs, and delete. Stop
  and Duplicate are in the row's right-click menu and the profile's ⋮. While
  the browser runs, the same menus hold **Open whoer.net** and **Open
  browserleaks**, which open that page in a new tab of the profile's browser
  ([A proxy's quality](proxy-quality.md#the-browsers-own-checks)).

The list reads itself again every two seconds while a browser is opening,
closing, being checked or being backed up, and stops when nothing is changing.

## The browser, inside the app

Tyler, 22 Dec 2026: "Don't open this modal rather open it within the middle
panel itself". Pressing Open writes an `open` job and the browser takes the
list's place in the middle panel, with the left page and the profile's record
still beside it. The panel frames Neko's own page with the name and the
password already in its address, so nobody types either. While it opens, it says what it is waiting for
in words: the browser program to pick the job up, then the container, which
takes 30 to 90 seconds cold. If the open failed, it says why, for example that
the proxy failed its last test.

Above the picture are the back arrow, the profile's name, **Stop the browser**,
**Open in a new tab** and **Check who is signed in**. No line says who is signed
in or how to take control: the record on the right has the accounts, and a click
on the picture takes the mouse and keyboard. Stop swaps the picture for
"Stopping" at once. Check is the one look that moves the page: it visits the
front page of each network the profile has an account on, and the row updates
when it finishes. A stopped browser says so, or why it did not open, with
**Open browser** under it.

### When the browser program is not running

An open is a job the browser program picks up. With the program stopped the
job just sat there: the row said Opening, Overview listed the profile under
"Running now", and the panel's spinner turned for good beside "If this stays for more
than a few seconds, the browser program is not running." Since 22 Dec 2026
(Polish/18 Part 4):

- **The panel** has no spinner and says "The browser program is not running.
  The browser opens when it is back.", with **Stop waiting** under it. The
  header has no Stop the browser then, since a stop would only wait behind
  the open.
- **Stop waiting** takes the open off the queue, and a stop left waiting
  behind it, so the profile is Stopped again with Open browser under it. A
  browser that already has a container is left alone
  (`dropWaitingOpen` in `src/server/social/jobs.ts`).
- **Left alone,** the open is still on the queue, and the browser opens when
  the program is back.
- **The row** says Waiting, its ⋮ has Show the browser and no Stop the
  browser, and Overview leaves it out of "Running now".
- **How Content knows.** The program checks in every 15 seconds
  (`promo_browser_program`), and counts as stopped after two minutes without
  one. Only that says it, never how long the open has waited, so a slow
  start is not read as a stop. A program stopped a moment ago still reads
  "Waiting for the browser program to pick this up." for up to two minutes.

- **Back to the list:** the back arrow, the browser's own Back button, or
  Profiles on the left page. The browser keeps running, so a sign-in is there
  the next time it is shown. A browser opened from an email has **Back to the
  email** instead, held as `&fromEmail=<id>`.
- **Narrow,** the buttons over the picture are icons alone, and hovering one
  says its name. With the words showing there is no tooltip.
- **The address** holds the profile whose browser shows, `?browser=<id>`, always
  the same as the open row, so a reload or coming back shows it again.
- **Dragging a side panel over the picture** works because the picture lets the
  pointer through while a press that began outside it is held. Without that it
  swallowed the drag.

On a Mac the picture's address is the stream's own port on this computer. On the live
site it is `/browser-window/<session>/` under Content's own address, behind
Content's sign-in, and the browser runs on server1. While the server builds
the browser after an update, the panel says so instead of "Waiting for the
browser program". [The isolated browser](isolated-sessions.md), "On the live
server", has the details.

## A profile on the right

Clicking a profile opens it in the right panel, with `?open=<id>` in the
address, drawn as the shell's records are. What can be changed is in its ⋮,
each row saving itself; the body is grey cards (Browser, Accounts, Email, This
profile's machine, Site check, Backups, History); the footer opens or
shows the browser ([the Anti Detect dashboard](../anti-detect-dashboard.md)).
What each part holds:

- **Browser.** Its proxy and the country it last went out from, by name. The
  warning about a jump of country compares the two as two-letter codes.
- **Accounts.** Each one opens the account on the Projects dashboard.
- **Email.** Its mailboxes, "Signed out" in red beside one that was signed out
  the last time this profile looked, a sign-up left unfinished, and Make an
  email ([Emails](../account-emails.md#making-an-email)).
- **Settings.** Name and notes; the proxy, with its test badge, the warning
  about a change of country, and the restart offer for an open browser; the
  folder, the label and the tags.
- **Identity.** The machine the profile presents, as a page read it: operating
  system, browser, screen, graphics card, fonts, clock and language, with a
  "Make a new identity" button that asks again inline before it does anything.
  Below it, "Check what a site sees" and the last result line by line. See
  [the isolated browser](isolated-sessions.md).
- **Backups.** "Back up now", the backups kept with when each was taken and
  its size, and Restore beside each. A restore that would replace browser data
  already on this machine comes back refused with the reason, and only then is
  "Replace and restore" offered. While one runs the tab says "Backing up" or
  "Restoring". See [backups](backups.md).
- **History.** Every run of the browser and everything else that happened,
  newest first: when it opened, how long it ran, and how it ended. A run ends
  closed by a person, shut after an hour unused, died, failed to start, or
  closed when the browser program restarted. Besides runs it lists a proxy
  change, a browser found dead, an open refused because the proxy was dead, a
backup, and a restore.
  A run on a different browser image than the one before says "First run on a
  new browser build".
  Runs from before endings were kept are read from their status and words.

## Deleting

The question says what goes: the cookie volume and the backups, and so every
sign-in inside, naming the accounts that are signed out. Those accounts are kept with no
profile until one is picked in Settings.

A profile whose browser is open or opening is kept, and says so: removing a
volume a browser is writing to would corrupt it. The volume is removed before
the row, and if Docker refuses, the profile is kept and says why, so no cookies
are left behind with nothing pointing at them. A profile whose browser never
opened has no volume yet, so Docker is not asked at all.

The backups go first, from R2 and from the list. If R2 will not remove one, the
profile is kept and says "its backups could not be removed from R2", so no
encrypted cookies are left in the bucket with nothing to find them by.

## Folders, labels and tags

Copied from anti-detect. A person starts with three labels, Ready, Warming and
Banned, and can rename them and add more in **Folders and labels**, which saves
each change as it is made. Deleting a folder or a label leaves its profiles,
without it. The list filters by folder, label and tag; on a phone the filters
are hidden so the search box has room.

Ticking rows offers **Move to folder**, **Set label**, **Add tag** and
**Delete**. Each is one statement scoped to the person and says how many rows it
changed: "3 profiles labelled." A tag a profile already has, ignoring case, is
not added twice, and a profile stops at twenty tags.

**Duplicate** makes a new profile with the same proxy, notes, folder, label and
tags, a cookie volume of its own and none of the original's identity, so two
profiles never share either. Making a new identity is file 04's job.

## The Reddit account tab

The Reddit account tab in Settings no longer holds the proxy, the browser
buttons, or the AI's words. It has two pickers: which browser profile the
account uses, with a link to it here, and which voice it drafts with, with a
link to the [Projects dashboard's Voices](../voices-dashboard.md). A profile that already
holds a Reddit account is not offered.

Every message on the Projects dashboard about the browser names the profile and
the dashboard to find it on: "The browser is not signed in to Reddit. Open the
profile Main in the Anti Detect dashboard's Profiles and sign in once." It shows in
the tooltip on the greyed-out Post comment button.