# The Anti Detect dashboard

Browser profiles, Proxies, Racks and Bans as one three-panel dashboard, with
Emails since 29 Nov 2026 ([Emails](account-emails.md)) and Numbers after it
([Phone numbers for texted codes](phone-numbers.md)), Racks becoming Phones at
`/admin/anti-detect`, reached from **Anti Detect** in the left menu. Tyler,
12 Nov 2026: "now comebine the 4 antidect dashboard into one 3 panel dashboard
like we did here", meaning [the Projects dashboard](projects-dashboard.md).
The task is `workspace/tasks/Anti Detect/anti-detect-dashboard.md`.

## Tyler's answers, 12 Nov 2026

- **Overview's widgets:** "Browsers and proxies, Racks, Bans in 30 days,
  Waiting on you".
- **The second block on the left page:** "Projects", narrowing every section
  to what one project's accounts use.
- **The cards that sat above the Bans table:** "Overview widgets".
- **The name:** "Anti Detect", one left-menu link in place of the four, and
  the menu's Anti Detect heading gone.

## The left menu

One link, **Anti Detect**, where Browser profiles, Proxies, Racks and Bans
were. `drizzle/0235_promo_anti_detect_dashboard.sql` changed every saved
left menu: the first of the four links in a section became Anti Detect, the
other three went, and a section left holding only Anti Detect lost its
heading, its link moving to the end of the section above.

A link still saved as "Anti-detect" reads **Anti Detect**, under Projects
too, in the left menu and the top bar (Tyler, 1 Dec 2026: "Anti Detect
everywhere"). The menu job does it once per menu, `withAntiDetectSpelled` in
`src/server/content-app/navigation.ts`; a name an admin typed for the link in
Settings is kept.

## The frame

The Projects dashboard's: the shell's `ThreePanels`, `useCrmFrame` and record
frames, imported and never edited.

- **Left:** each person's own page of "/" blocks under a cover, stored in
  `promo_anti_detect_pages` (0159). Its header is the collapse button, "Anti
  Detect" and the ⋮: General (Cover photo, then Lock blocks as an action row) and
  Widgets. The first block follows Settings → Styling → Panel cards →
  Opacity.
- **Middle:** the section's list in one header and table shape, or
  Overview's widgets, which take the right panel's room too.
- **Right:** the row picked, carrying the left page's cover behind its
  header. A list's first row opens on arrival, so it is never empty unless
  the list is. An empty Profiles or Proxies says what to do with the button it
  names under it, New profile or New proxy, since a phone's header shows "+"
  alone. Every record is drawn as the shell's are (Tyler, 12 Nov 2026:
  "the right panel is mostly not using ui standards. Look at how shell does
  it"): its body is grey `PanelCard`s of label-and-value rows, each folding
  and remembering it; what can be changed is in its ⋮ as grouped rows that
  save themselves, with no Save button; the footer has its main button.
- **The address** holds the section, the project, the filters and the open
  row (`src/lib/anti-detect/search.ts`). A first visit lands on Profiles. The
  bare address goes back to the last section and row, so every link names
  its section, Profiles too.

## The left page's blocks

- **Dashboards**, fixed: Overview (how many widgets show), Profiles, Proxies,
  Phones, Bans, Emails and Numbers, each with its count. Its ⋮ hides a section or drags them
  into order, kept per person. It can't be deleted; its ⋮ moves it up or
  down.
- **The rack blocks**: Racks and Phones ([Phones](#phones)). A rack's
  program is the ⋮'s third tab, Rack program.
- **Projects**: every project, pinned first, with how many of the open
  section's rows its accounts use. Pressing one narrows every section, and
  pressing it again lets it go (`?project=`):
  - **Profiles:** the browser profiles its accounts sign in inside.
  - **Proxies:** the proxies those profiles, and its accounts' phones, go
    out through.
  - **Phones:** the phones its accounts are on.
  - **Bans:** its accounts' bans.
  - **Emails:** the emails its accounts are signed up with.
  - **Numbers:** the phone numbers bought for its accounts.
  - **Overview:** each widget the same way.

  What a project reaches is worked out from the accounts in use
  (`src/lib/anti-detect/project-reach.ts`).

## Overview

The person's own widgets in the shell's grid, starting with Waiting on you and
Bans in 30 days on top, Browsers and proxies and Racks under them. The gap under
a top widget is dragged to change its height, and the gap between two columns to
change their widths (`docs/shell/admin-blocks-and-widgets.md`).

- **Waiting on you:** each app the brake holds after two bans in a day, in
  plain words with the day alone, "Reddit accounts paused since Nov 29, after
  two bans in a day. Their jobs wait." (polish batch 13), with **Release**,
  and each ban screen Content did not know, with its picture, its
  line, and **It's a ban** or **Not a ban**. The account is stopped until it
  is answered. These were cards above the Bans table. Then each Bad proxy
  still carrying accounts, with **Release** and **Replace it**, and each proxy
  two projects share, with **Replace it**
  ([A proxy's quality](browser/proxy-quality.md#on-overview)).
- **Bans in 30 days:** how many each app banned in the last 30 days, each
  opening Bans filtered to it, then each seller's bans out of how many were
  bought and the dollars lost, each opening that seller's bans. Between the
  two, bans by the proxy's kind and the check most bans came after.
- **Browsers and proxies:** every browser running now (not one whose open
  waits on a browser program that has stopped, see
  [Profiles](browser/profiles-dashboard.md)), every proxy whose last
  test failed, and what the proxies with a cost come to a month, the figure
  the old Proxies toolbar showed. Then the grade counts, the spare proxies,
  a warning when most proxies sit on one network, and each seller's line.
- **Racks:** each rack's phones online and the ones to look at, saying so when
  it is not checking in, each showing that rack's phones in Phones; then No
  rack.
- **Emails tied to bans** (offered in the Widgets tab since 29 Nov 2026, not
  added to a saved Overview by itself): each banned email still holding
  accounts in use, then how many emails are free ([Emails](account-emails.md)).
- **Mail waiting** (offered in the Widgets tab since 22 Dec 2026, not added to
  a saved Overview by itself): each mailbox with a code, a ban email or a
  warning in the last day, read again every 30 seconds. A click opens its
  inbox ([Reading a mailbox](mailbox-inbox.md)).

## On a phone

Under 1280px one panel shows at a time, with a row of three names above it.
The left panel's name is "Anti Detect", the dashboard's own; it read "Page"
(polish batch 8, 30 Nov 2026). The middle is named for the section showing
and the right for its record, such as "Bans" and "Ban".

## Profiles

Where the Browser profiles screen was ([the record](browser/profiles.md)).

- **The table:** Profile (with its label and folder), Proxy, Browser, Signed
  in, Last ran, dropping columns as the middle narrows. It reads itself again
  every two seconds while a browser opens, closes, is checked or backed up.
  Each column after the name is as wide as its words, so Proxy and Signed in
  read whole up to a cap that grows with the middle (160px, 176px from an
  896px middle, 224px from 1,024px) before they are cut with "…". At 1440
  "Sample CA proxy" used to read "Sample CA ..." beside free room (polish
  batch 8, 30 Nov 2026).
- **The header:** search, Select, Filter (Folder, Label, Tag, and Email:
  None for profiles with no mailbox), **New
  profile**; the ⋮ holds **Folders and labels**. Ticked rows move to a
  folder, take a label or a tag, or are deleted. The tag window's Add tag is
  never greyed while its box is empty: pressed then, it says "Type a tag
  first.", on Emails too (Polish/14 Part 30).
- **A row** opens the profile on the right. Its actions column opens the
  browser, or shows it while it runs, then the bin. Its right-click menu adds
  Stop the browser, Duplicate and Make an email.
- **A profile on the right:** its name and the browser's state. Its ⋮
  holds Name and Notes, the proxy it goes out through, and its folder, label
  and tags, each saving itself, then Open or Show, Stop, Duplicate and
  Delete. The body's cards: Browser (no "· Stopped" after its title, which
  the narrowest panel cut to "Browser · Sto…" and the header already says;
  its proxy, last test, the country it
  last went out from, when it last ran; a warning when the proxy is in
  another country; Restart for a browser still on its old proxy), Accounts,
  Its machine (it read "This profile's machine", which the narrowest panel
  cut short), Site check (it read "What a site sees", cut the same way),
  Backups and History. The Signed in column and card spell each network its
  own way, "LinkedIn" and "YouTube", from `NETWORK_NAMES`; they read
  "Linkedin" and "Youtube" until polish batch 14. The footer says how many
  accounts are signed in and opens the browser, or shows it.
- **Accounts and the foot's count say different things** (polish batch 16).
  The card was called Signed in and counted every account on the profile, so
  "Reddit: needs a person" read as "Signed in · 1" and "1 signed in". The card
  is now Accounts, every account with its state and their number after the
  title; the foot counts only the ones signed in for real, with a handle read
  and nothing in the way (`isSignedIn` in `lib/browser/wording.ts`), else
  "Nobody signed in".
- **The Email card** lists the mailboxes made on the profile or signed in on
  it, with New email at its foot. While the browser shows, a **Newest mail**
  card comes first ([Emails](account-emails.md)).
- **The live browser** shows in the middle in place of the list, with a back
  arrow (Tyler, 22 Dec 2026; [the browser, inside the
  app](browser/profiles-dashboard.md#the-browser-inside-the-app)). Its header has
  **Type the code**, and a strip under it while an email is being made. Folders and
  labels stays a window.

## Proxies

Where the Proxies screen was ([the proxies](browser/proxies-dashboard.md)).

- **The table:** Proxy (with its kind and any app it is banned on),
  Endpoint, Test, Used by, Outside address, Cost. Used by names one profile,
  and says "3 profiles" for more, as the Overview does; the names are in the
  panel's Used by card. "Sample profile 1, Sample profile 2 and 1 more" was
  cut by 145px, and the room it took pushed "Banned on Reddit" over the
  Endpoint column (polish batch 13). A proxy's name keeps room
  for about 12 letters beside its badges, in the open row too: the red
  "Banned on" badge comes first and stays, and the grey kind badge drops out
  before the name gives up a letter. "Sample CA proxy" used to show its two
  badges and no name (polish batch 7, 30 Nov 2026; `dropping-badges.tsx` in
  `src/components/content-app/`). Emails' addresses keep their room the
  same way.
- **The header:** search, Select, Filter (Last test: working, failed or not
  tested; Kind), **New proxy**; the ⋮ holds **Paste in a list**. Ticked rows
  are tested or deleted.
- **A row** opens the proxy on the right, where a dead-proxy notice leads.
  Its actions column tests it, then the bin.
- **A proxy on the right:** its ⋮ holds its name, kind, protocol, host,
  port, username and password, a month's cost and the day it renews, each
  saving itself (the password row says "Stored", and only a typed password
  is sent), then Full check and Delete. The body's cards: Proxy check (its
  grade, its outside address, then every check with a tick or a cross; see
  [A proxy's quality](browser/proxy-quality.md)), Used by, and What it
  costs. The host, port and seller are in the ⋮, and the country is under
  its name. The footer has **Full check**. "Full check" is the one name for testing a
  proxy everywhere: the row's cog, the ⋮ and a ticked selection's "Full check
  ticked" (Tyler, 11 Dec 2026: "Full check"). A save the server
  refuses, such as a host inside the network, says why and changes nothing.

## ISP proxies and YouTube

A proxy's kind is residential, mobile, datacenter or **ISP**: a home address
sold from a data centre. Tyler, 29 Nov 2026: "Add another proxy type called
"ISP"", then "Youtube accounts can only use ISP but ISP proxy can be use
whereevr", and of phones, "phone is a different beast ... nobody uses phone
to upload long form content. However for shorts, youtube should not be
limited to just ISP proxy".

Since 9 Dec 2026 this is one of the rules on Settings → Proxies, where each
network has the kinds it takes on a browser profile and the lowest grade it
takes ([A proxy's quality](browser/proxy-quality.md)). It starts as before
(Tyler, "As today"): YouTube takes ISP only, every other network any kind.

- **A network's account on a browser profile goes out through a kind its rule
  takes.** Every door that could break this refuses it in plain words
  (`src/server/social/isp-only.ts`): putting the account on a profile
  (Add account, or moving it), giving its profile another proxy or none,
  changing that proxy's kind, and deleting that proxy.
- **The lists offer only what fits.** Add account and an account's Runs on
  list only the profiles whose proxy the network's rule takes, and none on a
  Bad proxy, with a line saying why (`freeProfiles` in
  `src/lib/api/social/reddit-accounts.ts`).
- **A channel placed before the rule** stops at Post and at the start of its
  YouTube work, uploads and the daily reading, saying to give its profile
  another proxy.
- **A phone is left out of the kinds.** A YouTube account on a phone uses any
  proxy or the phone's own SIM, as Shorts are posted from phones. A Wi-Fi
  phone's proxy is still held to the grade.

## Phones

Where the Racks screen and each rack's own page were ([phones and
racks](phones/racks-dashboard.md)). Tyler, 12 Nov 2026: "I dont think a rack
needs its own dashboard. The racks dashboard should list all the phones and
the phones can just be filtered by rack tags. So rack name on the dashboard
can be renamed to \"Phones\" and in phones dashboard can be filtered by
racks".

- **The middle** is every phone on every rack, in the phones list a rack's
  page had: a phone icon and "Phones", as Profiles, Proxies, Bans and Emails
  open (it was a lone underlined tab, "Phones 0", polish batch 13), and the
  tabs Phones, Shelf, Wall, Jobs and Log while one rack is picked; Mass select,
  search, Filter, saved views, **New phone**, and a ⋮ with New rack, Pause or
  Resume every rack (its window is titled the same, since it covers them all), and Self-test and app updates. The buttons sit at the
  header's right end, as on Profiles, Proxies, Bans and Emails; beside the
  plain "Phones" heading they sat right after it until polish batch 17.
- **The rack** comes from the Racks block on the left page (`?rack=<id>`, or
  `?rack=none` for the phones on no rack), from any section.
- **The right panel** is the open phone with its live screen, as on a rack's
  page; while there is no picture, a phone drawn with Apple's logo or
  Android's robot in its middle.
- **The rack blocks** on the left page: Racks (New rack, a rack's settings,
  Disconnect, Delete in its ⋮), Phones (the counts by status and the jobs
  waiting), showing the rack picked or every rack together. A
  rack's Shelf and Log are tabs of the list, and its program the Rack
  program tab of the left page's ⋮.

## Bans

Where the Bans screen was ([bans](bans.md)).

- **The table:** Account, When, App, Kind, Phone or profile, Proxy or SIM,
  Email, Appeal, Since. Phone or profile names the phone, or the browser
  profile: the one the ban recorded, else the account's own ("Sample profile
  5"). Every row said "Browser profile" until polish batch 17. "Browser
  profile" is left only for a profile since deleted. Every heading sorts, the words ones A to Z (Tyler,
  1 Dec 2026: "Every table header should be sortable"). Kind is red when the ban counts; one that is
  recorded and not counted is grey and says so in the same cell, "Mailbox
  disabled · not counted". That note was a badge beside the account's name,
  which left no room for the name (polish batch 7, 30 Nov 2026).
- **When reads in words** in the list, "Today", "Yesterday", "3 days ago",
  as the channel list and Accounts say it. The exact day and time are in the
  ban's right panel and at its foot. When still sorts by the time itself.
- **Every column fits.** Each is as wide as its words and comes in at the
  width where it fits beside the account's name: Kind from a 448px middle,
  When from 576px, App from 672px, Appeal from 768px, Phone or profile from
  896px, Email from 1,152px, Proxy or SIM and Since from 1,280px. At 1440
  the list used to be 170px wider than its panel, with Email cut at the
  edge. What a narrow list leaves out is in the ban's right panel.
- **On a phone**, where no column shows, each ban has a grey line under its
  account: the app, the kind and when, "Reddit · Suspended · Yesterday".
- **The header:** search, and Filter (App, Kind, Phone, Proxy, Seller, When:
  the last 7, 30 or 90 days). The project comes from the Projects block. No
  Select: nobody changes bans in bulk.
- **A ban on the right:** two cards. The account: its app, its kind, when, the phone
  or profile, the proxy or SIM, its age then, its posts in the week before,
  the seller, the project, and "After the ban" (Stopped, Let run again, Looks
  back, Cleaned up or Retired; the row read "Since", which did not say what it
  counted from, until polish batch 17). The app is the card's
  first row; beside the heading it cut "The account" short in a narrow
  panel. Then the ban card (the picture, the screen's
  words, the appeal, Clean up or Let it run again, the phone's last 20
  actions). **Open the account** at its foot goes to the account on the
  Projects dashboard, in the same tab, so the button and its right-click row
  carry no ↗, which means a new tab.

## Old addresses

`/admin/profiles`, `/admin/proxies`, `/admin/bans`, `/admin/racks`,
`/admin/racks/<id>` and `/admin/phones` are gone since 13 Nov 2026. Bell
notices that held them now hold the section's address, keeping the open row
and the filters, and every link in Promo names the new address
([Old addresses](old-addresses.md)).

## Where the code is

- **Screens:** `src/components/anti-detect/` (the frame, the left page, the
  overview, one file per section, the profile and proxy records, the rack
  blocks with their windows, and a rack's settings window). Phones draws the
  phones list and the open phone from `src/components/phones/`, and the phone
  drawing is `phone-graphic.tsx` there.
- **Shared with the Projects dashboard:** `src/components/dashboard-page/`
  (the Dashboards and Projects blocks, the page panel, Filter's rows, and
  the right panels' rows).
- **The right panels' pieces:** `detail-rows.tsx` (a card's label-and-value
  rows, Promo's copy of the shell user panel's: a value with no room beside
  its label goes under it, starting at the label's left edge and showing in
  full on as many lines as it needs, where it used to sit at the far right
  and be cut with "…") and `text-pick-row.tsx` (a ⋮
  row holding one typed field that saves itself) in
  `src/components/dashboard-page/`. New profile and New proxy are popovers
  under their buttons, in the shell's `NewRecordDropdown`:
  `NewProfileDropdown` in `src/components/browser/profile-dialog.tsx` and
  `new-proxy-dropdown.tsx`.
- **The address, the page and the widgets:** `src/lib/anti-detect/`.
- **The page's records:** `src/server/anti-detect/page.ts`, through
  `src/lib/api/anti-detect.ts`.
- **The route:** `src/routes/_authenticated/admin/anti-detect.tsx`, reading
  every section's rows at once so each Dashboards row has its count.
