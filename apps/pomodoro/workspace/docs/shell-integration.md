# Pomodoro and Custom Shell

Pomodoro is a copy of Custom Shell. Accounts, billing, emails, automations,
media, the admin chrome and every settings screen are the shell's, and this app
does not edit them: a shell file changed here is a fork that conflicts on every
future merge. The app's own code is the `_pomodoro` product shell, the Flowfly admin
dashboard (`/admin/flowfly`, which the old `/admin/pomodoro-*` pages forward to), `src/lib/pomodoro/`, `src/server/pomodoro/`,
`src/components/pomodoro/` and the three files in `src/app/`.

**The tab icon comes from the app's own `public/`.** The shell writes icon
links only for an icon an admin uploaded. With none, the browser asks for
`/favicon.ico` and `/apple-touch-icon.png`, and this app serves the Flowfly f
at both, so no shell file changed. See [The Flowfly logo](brand-logo.md).

## What this app claims from the shell

`src/app/options.ts` claims two things. The first is the front door: `/` serves
the timer, guests included, so the shell's own front page — the pricing landing page and
the front page rows an admin builds in Settings → Public → Pages → Front page —
is not what a visitor to this app's root sees. Those rows still exist and are
still editable; nothing draws them here.

The second is the public brand colour. `publicTheme` names the Pomoder orange
and the Pomoder corner radius, so the signed-out pages that stay on the shell's
frame, `/pricing`, `/search` and the missing-page screen, at least share the
product's accent. Only those two fields are named: a value saved in Settings →
Styling replaces whatever is named there, and everything left out keeps the
shell's own look. Why those pages cannot have the product shell is in
[the plans page](plans-page.md).

The third is the sign-in pages' frame. `signIn.frame` hands the shell
`src/components/pomodoro/sign-in-frame.tsx`, so sign in, register, the password
pages and the rest draw inside the product shell around the shell's own card.
See "The sign-in pages" in [The product shell](product-shell.md).

`src/app/server-options.ts` adds four background workers: the room clock,
booked rooms, members' media re-encodes and AI generations. Each is this app's,
run by the shell's worker.

`src/app/open-endpoints.ts` names the one server function that answers before
sign-in, `pomodoro/rooms.ts:lookupRoomFn`, because an invite link has to say
what it points at.

The member pages draw their own sidebar from a fixed list in this app's code and
never read `config.memberSections`, so Settings → App settings → Members →
Navigation edits a saved record no page on this app reads. The shell allows an
app to take that row over with its own screen; this app has not, so the shell's
screen is still drawn there.

## What the merge of 27 Sep 2026 brought

Everything below was built in the shell and arrived here whole. No migration
came with it: the shell's newest table is still `0081`, and this app's own
migrations start at `0082`.

**The settings rail is two cards.** Platform settings holds General settings,
Navigation, Widgets, Styling, Email and Payments. App settings holds this app's
own rows first, then a Members heading over the two member-navigation editors,
then a Public heading over Navigation, Styling, Pages, SEO and Social. Security,
Notifications, Storage and AI are no longer rows: each is a card on General
settings. An old address such as `/admin/settings/storage` lands on General
settings, where the card now lives, with no rail row shaded.

**Every on-or-off setting is one shape.** A switch on the left, the sentence to
its right, longer guidance behind the info icon. The one exception is the small
square that shows or hides a single link inside a menu editor.

**A public page has one left and right edge.** The header, the content and the
footer share it, and Settings → Public → Styling → Content spacing moves all
three together. The header gained a Space after the logo setting and an Action
items row; the footer can now be told to sit left, centre or right rather than
always following the page. Public Styling is five cards and the public site has
a heading font of its own.

**The front page is per site**, each row carries its own alignment and
visibility, Add row opens a window of cards, and there is no cap on how many
rows a page has. This app does not draw that page, so the change is only
visible in its editor.

**One picture brands a site.** The favicon and the dark version are made from
the logo, so there is nothing else to upload.

**Overview reads shorter.** The five headline tiles are a name, a number and
how far it moved, with no small print under a dashed line; the widget headers
carry no grey caption; the dashboard card tabs are pills; a thin bar crosses the
top of the window while the next page loads.

Two fixes in the same merge matter to anyone setting this app up locally:
`db:setup` starts the app's Docker Postgres again when the database address is
on this machine, and the shell's worker build ships the files the worker points
at beside it.

## Shell merge, 5 October 2026

The shell was merged in again on 5 Oct 2026, from `apps/shell` in ws-4.
Shell-origin files were replaced wholesale after each one was proved to be an
unmodified older shell version: the app's copy was hashed and matched against
every version of that file in the repository's history. A file with no match is
a real fork and was left alone.

**Never overwritten, in any app.** `src/app/options.ts`,
`src/app/server-options.ts`, `src/app/open-endpoints.ts`, `src/routeTree.gen.ts`
and `src/lib/layout/scaffold-styling.ts`. The first three are the app's own
answers to the shell, the route tree is generated per app, and the styling file
is the live Custom Shell styling that Personal IDE writes into a generated app.

**What arrived.** The CRM, page blocks, the front page editor at
`/admin/pages/edit`, the sliding tab pill, the three-tier dark canvas, blocked
senders, and the smaller fixes between the app's last merge and this one. Plus
the three changes made in the shell the same day: the external-link button that
appears when the pointer is on the workspace block at the top of the sidebar,
Members and Public moving back into the Platform settings card, and
`src/border-first.css`, which stops every divider being drawn near-black for the
first frames of a fresh page load.

**What was deleted.** The shell replaced the settings-based front page row
editor with the page-blocks editor, and moved two of its files into
`src/components/pages/`. The old copies were still sitting in this app, out of
step with the shell they were written against. Every file removed was proved to
have come from the shell, to be gone from the shell now, and to be imported by
nothing outside the group removed with it.

**The route tree was regenerated** with `@tanstack/router-generator` rather than
by starting a dev server. The generator drops the trailing
`declare module '@tanstack/react-start'` Register block that the Vite plugin
writes, and it typechecks fine without it, so the block was put back from the
committed file and the resulting diff checked to be purely additive.

**This app.** 113 shell files updated, 45 added and 8 removed. Pomodoro had
never had the CRM, so four whole folders arrived with it: `components/crm`,
`lib/api/crm`, `lib/crm` and `server/crm`.

Ten migrations were carried, the shell's `0082` through `0091`, as Pomodoro's
`0103` through `0112`. They are the CRM's tables, the reply name, the
signature, the quote switch, page blocks, written pages as blocks, the cold
contact status, delivery clicks, the automation engagement index and blocked
senders.

**`landing-timer.tsx` was ported.** Its live-figure rows read
`branding.frontPageRows` from the root loader, which stopped carrying them when
the front page became blocks keyed by site and address. It now reads the page's
own blocks with `loadPublicPageBlocks(FRONT_PAGE_PATH)` and fills the app's own
kinds from `loadAppFrontPageRows`, which is what the shell's own landing page
does. Behaviour is unchanged: only this app's kinds are drawn, a row the app
answers nothing for comes off the page, and a failure leaves the rows off rather
than showing an error to somebody who has not signed up.

## Shell merge, 5 October 2026 (second)

A small one on top of the merge earlier the same day: eight files, no
migrations, no new routes, and nothing for the route generator to rebuild. Every
app was exactly seven files behind and gained one new file.

- **The Tag rule is a combobox.** Contacts → Filters → Tag, and the same field in
  the segment window, now picks from the tags contacts actually carry instead of
  taking comma-separated text. `src/components/ui/multi-combobox.tsx` is the new
  control, built from the Popover, ScrollArea and Badge already here rather than
  from a new dependency.
- **Each block in the page editor's list wears its kind's mark**, the same
  picture the cards on the left use.
- **Both states of the editor's right-hand panel have a button that shuts every
  card at once.** The cards hear it through an optional signal in
  `inspector-card.tsx`, so any panel that puts no button in its header — the
  newsletter editor, the automation panels — is unchanged.
- **The block list's header links to the page itself**, opening it in a new tab.

Nothing was deleted and nothing forked. CMS's `lib/format/bulk-result.ts` is no
longer a fork at all: the previous merge folded its "already that way" count
into the shell's own copy, and this merge confirms the two are identical again.

## Shell merge, 10 October 2026

Done the same way as the 5 Oct merge, from `apps/shell` in ws-4. 43 shell
files were older shell copies and were replaced, 6 new shell files arrived, and
nothing was deleted or forked. No routes were added, so the route tree was left
as it is.

- **AI has its own row in Settings.** The AI keys moved off General settings to
  Settings → AI at `/admin/settings/ai`.
- **"Test this key" says why a key failed**, in the provider's own words, and
  Gemini's models are 3.8 Flash and 3.1 Pro preview.
- **Passkeys can be switched off** for the whole app from Settings → General.
- **Pages an admin adds can have a picture and a description**, and a Pages list
  block shows chosen pages as cards.
- **Two migrations were carried**, the shell's `0092` and `0093`, as Pomodoro's
  `0152_custom_shell_written_page_picture.sql` and
  `0153_custom_shell_written_page_description.sql`. Both are applied to the local
  database and not to live.

The four AI keys (Anthropic, OpenAI, Gemini, ElevenLabs) were copied the same
day from custom-shell's local database into Pomodoro's local one on port 54393.
Each key was unscrambled with custom-shell's `CUSTOM_SHELL_SECRET_ENCRYPTION_KEY`
and scrambled again with Pomodoro's, because a key scrambled for one app cannot
be read by another. Live Pomoder already had its keys.

## Shell merge, 30 October 2026

Every shell change up to 30 Oct is in Pomodoro: 111 files replaced, 70 added and 6 deleted. Each replaced file was first matched against every version of that file in the shell's history, and each was an unedited older shell copy.

**What arrived.**

- **Contacts and Segments are one three-column dashboard**, with CSV import,
  notes on a contact, Filter, New and mass select. The old contacts page,
  segments page and contact window are deleted.
- **App roles.** An app can add its own kinds of account beside admin and
  member. Pomodoro declares none, so every account works as before.
- **Big video uploads** go to storage in pieces, up to 5GB, which needs
  `@aws-sdk/s3-request-presigner`, added to `package.json` at the shell's
  version.
- **An automation's test run picks a contact**, and webhooks skip in tests.
- **Saved views and a Dashboard tabs setting** for three-column dashboards.
- **The front page and `/login` are the sign-in card alone**, and a web app
  manifest is served at `/manifest.webmanifest`, added to
  `src/routeTree.gen.ts` by a three-way merge with no other change.
- **The worker build drops stylesheets**, so a CSS import can no longer stop
  the worker from starting.
- **Every table line is drawn from one rule**, and a panel header's bottom line
  becomes the table's top line when a table sits right under it.
- **Settings → Styling → Left menu shade**, a slider that sets the left menu
  and top bar between the page colour and a card's colour.
- **The panel view is gone.** Personal no longer frames apps that way, so the
  shell deleted `src/lib/layout/panel-view.ts` and its test, and the shell
  layout always draws the left menu and top bar.
- **A three-column dashboard's `place` can say `ready`**, for a screen that
  loads its own list. Nothing changes for a dashboard that does not pass it.

**Migrations owed:** `0159_custom_shell_app_roles.sql` (shell 0094), `0160_custom_shell_test_run_contact.sql` (shell 0095), `0161_custom_shell_contact_notes.sql` (shell 0096), `0162_custom_shell_saved_views.sql` (shell 0097). None is applied, locally or live.

**Kept as Pomodoro's own.** `scripts/setup-database.mjs` stays Pomodoro's own, because the shell's copy names the shell's own database; `src/app/` stays Pomodoro's own.

## Shell merge, 5 November 2026

Every shell change up to 5 Nov is in Pomodoro: 85 files replaced and 25 added, with nothing deleted. Each replaced file was first matched against every version of that file in the shell's history, and each was an unedited older shell copy.

**What arrived.**

- **Big uploads pick up where they stopped.** An upload carries on after a closed tab and can be paused. A line at the edge of the screen shows it on every page. The Media library shows storage used and its monthly cost. One video is still capped at 5GB unless the app sets `media.videoMaxBytes`, as `docs/shell/big-uploads.md` explains.
- **The Views button keeps the picked view picked.** It remembers the view last opened on each screen in this browser. It opens that view again on arrival, and has a "No view" row to leave it.
- **The 3 Nov shell clean-up.** The Settings cards share one auto-save hook, one secret key box and one dropdown row. The email and automation editors share one frame. Menu upgrade steps 1 to 12 are gone from `src/lib/workspaces.ts`. On 3 Nov every live site counted (Trade, Fitness, Video, Project, Date, Note, Flowfly, Course and course-de) was on step 12 or later.
- **One folding menu for every ⋮ and "+ Add" dropdown**, `src/components/shared/folding-menu.tsx`. See `docs/shell/folding-menu.md`.
- **Pages that open with no signal**, through `useOfflinePages` and `public/offline-worker.js`. Nothing switches it on until the app calls the hook, as `docs/shell/offline-pages.md` explains.
- **The Overview's widget tabs follow Settings → Styling → Dashboard tabs.**
- **`homeScreen.shareTarget`**, which can put the app in an Android phone's share menu. It does nothing until the app sets it.
- **The dev server leaves `playwright-core` out of its start-up scan**, in `vite.config.ts`. That package's Mac add-on stopped the dev server starting.
- **The document editor takes an app's own `clean` rule**, so an app can add kinds of content to a document. Leaving it out keeps today's rules. See `docs/shell/document-editor.md`.

**No migration was new.** The shell has added none since 0097, and Pomodoro already had every one.

**Kept as Pomodoro's own.** `src/app/` stays Pomodoro's own, and so does `src/app/open-endpoints.ts`, which lists Pomodoro's own open endpoints.

## Shell merge, 11 November 2026

Every shell change since the 7 Nov merge (`e69b7243e`) is in Pomodoro, up to the shell at `32a7c20fe`: 243 files replaced, 179 added and 75 deleted. Each replaced or deleted file was an unedited older shell copy, so nothing Pomodoro changed was lost.

**What arrived.**

- **The CRM is one three-panel dashboard**, with accounts, subscribers and leads as three separate lists and Leads as its own section, lead tags, unanswered and forwarded mail, and files on messages.
- **Automations is one three-panel dashboard**: Automations and Waiting on you, with each flow's runs on its own tab and templates in the editor's palette. The old `/admin/automations/<id>` and template addresses are gone.
- **Pages, Styling and Navigations sit inside the Admin dashboard.** Navigations' link editors open as popovers, and the header's Settings cog can hold links.
- **Settings → Styling gained Blocks, widgets, Side panels and Panel cards**, with every Blocks setting on panel cards, edge to edge, Reset panels, and each widget's ⋮ holding its own options.
- **Referrals and the changelog are gone**, along with their tables.

**Migrations.** Shell 0098 to 0114 are this app's 0166 to 0182. 0174 drops the referral and changelog tables, and 0179 deletes the mailing-list contacts marked Account. They run on the local database the next time the dev server starts, and on live at the next deploy.

**Kept as Pomodoro's own.** `src/app/`, `scripts/setup-database.mjs` and the route list's own routes. The route list was rebuilt with the router generator, and the new `@tiptap/extension-list` package was added as the shell has it.

**Styling copied.** The shell's saved styling, all 37 values, was copied onto Pomoder in the local database on 11 Nov 2026 (Tyler: "Also transfer the styling settings too").
**Tests.** `delivery.test.ts` (expects the shell's port 3002) and `public-branding.test.ts` fail in the shell too.
`room-clock-store.test.tsx` fails on files this merge did not touch (its snapshot has no member list), and two Pomodoro test files do not typecheck for the same reason: they are behind Pomodoro's own code.

## Shell merge, 11 November 2026 (no success toasts)

Every shell change since `04d976ea4` is in Pomodoro, up to the shell at `3d6037c83`: 82 files replaced. Each was an unedited copy of the shell at that commit, which is newer than the `32a7c20fe` the last record names: a later shell fix had already been copied in.

**What arrived.**

- **No success toasts.** Nothing pops up when something works on the shell's
  screens either: Admin, the CRM, Automations, Settings and the rest. Failures
  still raise the red error toast, and work only partly done says the part
  that was not done. `useAsyncAction` takes no success sentence any more.
  Tyler, 10 and 11 Nov 2026: "Remove all success toast", "All of trade and
  shell too", "remove success toast across all these active apps".
- **Panel cards → Opacity** for the first card in each side panel, and no
  space under side panel headers.

**No migration was new**, no file was added or deleted, and no route changed.

**Checked.** Typecheck is clean apart from the two Pomodoro test files that were already behind its own code. The 397 tests in the changed folders pass. Not checked in a browser: this app's port runs its own
worktree, not workspace-4.

## Shell merge, 12 November 2026

Every shell change since `3d6037c83` is in Pomodoro, up to the shell at `9757749ff`: 6 files replaced. Each was an unedited copy of the shell at `3d6037c83`.

**What arrived.**

- **The Automations dashboard block has a ⋮.** Automations and Waiting on you each have an eye and a grip, so an admin can hide one or drag it into a new place. The choice is saved with the site's styling (`hiddenAutomationSections`, `automationSectionOrder`), so no migration.
- **Dashboards block rows are 34px tall instead of 36px**, so 16px sits between one name and the next. Tyler, 11 Nov 2026: "add this same feature for all apps that has dashboards block" and "decrease the gap between the items by 10%".

**No migration was new**, no file was added or deleted, and no route changed.

**Checked.** Typecheck is clean, and the 39 tests in the styling, automations and notes folders pass. Not checked in a browser: no dev server on this app's port runs from workspace-4.

## Shell merge, 15 November 2026

Every shell change since `9757749ff` is in Pomodoro, up to the shell at `83d208d87`: 23 files replaced and 4 added. Each replaced file was an unedited copy of an older shell version.

**What arrived.**

- **Settings -> Styling -> Sidebar & Top navigation has a Style choice.** Own shade is the look the left menu and top bar always had. Same grey as the page makes the left menu, the top bar and the page one grey, with no line along the left menu's edge or under the top bar. It is `sidebarStyle`, saved with the site's styling, so no migration. Tyler, 14 Nov 2026: "add an option in styling settings to choose between the currant sidebar/topnav styling to this (the bg and the side and top as one gray shade)".
- **Shell polish.** The media picker rings only the picture Select will use. Review and send no longer sends on a stray Enter, and refuses to send until it has counted who gets it. Adding everybody the filters match to a segment asks first. Renaming a big hand-picked segment works. Typed page settings survive opening a block. The Cloudflare R2 card tests new details before saving them instead of saving on a timer.

**No migration was new**, nothing was deleted, and no route changed. `scripts/setup-database.mjs` keeps Pomodoro's own version.

**Checked.** Typecheck is clean. The 140 tests in the 9 changed test files pass. Not checked in a browser: no dev server on this app's port runs from workspace-4.

## Shell merge, 31 December 2026 (shared three-panel pieces)

Every shell change since the merge earlier the same day (shell `fe43f3b5e`) is in Pomodoro, up to the shell at `8d4a9f5c5`: 100 files replaced, 44 added and 2 deleted. Each replaced file was an unedited copy of the shell's file at `fe43f3b5e`. The merges of 29, 30 and 31 Dec before this one have no entry here. The git history of the app's folder holds them.

**What arrived.**

- **Admin, the CRM and Automations have one left panel.** Its ⋮ says Settings where it said General, every row in it has an icon, and every row opens inside the same box. The Dashboards block has a ⋮ that hides its rows and drags them into order for the whole site.
- **Every table on those three dashboards has a ⋮ at the end of its headings.** It hides, shows and drags the columns, saved for the whole site.
- **Lists take the keyboard.** Tab stops once in a list, the up and down arrows move between rows, and Enter is a press on the row. With Select on, Shift and a click ticks every row in between.
- **An open record shows how it stands as one coloured dot** after its name, on a lead, a broadcast, a user, a run, an announcement and a feedback thread.
- **From 1000 to 1280px wide the list and the open record stand side by side**, on every dashboard the shell's `ThreePanels` draws.
- **Typing that saves itself sends one save at a time**, each with the value as it stands when its turn comes, and a failed save keeps what was typed (`useAutoSave`).
- **The pieces of a three-panel dashboard are in the shell**, in `src/components/shared/three-panel/`, with the rules in `docs/shell/three-panel-pieces.md`. Pomodoro's own dashboards don't use them yet.
- **An app can keep emails of its own beside the CRM's, add email blocks, put one thing in the public footer, and let a test run really run one of its own automation steps.** The options are `email.blockKinds`, `email.blocks`, `pages.footerSection` and `automations.testRunKinds` in `docs/shell/shell-and-apps.md`. Pomodoro sets none of them.

**Three shell fixes made during this merge**, in `apps/shell` and copied here unchanged.

- **A window opened from a dropdown keeps the keyboard.** The two could hand it to each other without end (`src/components/shared/dropdown-view.tsx`, with a test beside it).
- **`recordShowsBesideList()`** in `src/lib/layout/wide-screen.ts` says whether the list and the open record are on screen together, for a click that depends on it.
- **The billing tests' plan ended on 1 Jan 2027**, so 15 of them began failing that day. Their dates are now in 2099 (`src/server/billing/saas.test.ts`).

**Migration.** The shell's 0125 is Pomodoro's 0194, the same file renumbered. It adds `app_area` to `broadcasts` and `broadcast_templates`, and keeps one default template for each area. It only adds, so the release before it keeps working. It has run on no database yet: the local one takes it at the next `db:setup`, and live at the next deploy.

**Changed in Pomodoro for it.** Nothing.

**Checked.** The type check is clean, and the 1,785 tests in the merged areas and in Pomodoro's own screens pass. Not opened in a browser: nothing runs on Pomodoro's port 3017. Travel, Content, Trade and Project were opened as built apps in its place.

## Shell merge, 1 January 2027 (three-panel pieces, second half)

Every shell change up to the shell at `d627d029f` is in Pomodoro, and two changes made in this worktree's `apps/shell` for Flowfly: 44 files replaced and 13 added. Each replaced file was an unedited copy of an older shell version.

**What arrived.**

- **A list can show cards**, open a record's own page on a double click, and carry a line under its header. Backgrounds' grid is those cards.
- **A table's heading has a ×** that goes back to the list's usual order. Each Flowfly list hands the shell its `usualSort`.
- **Flowfly is drawn with the shared pieces**, where the last merge said it was not yet. See [The Flowfly admin dashboard](admin-dashboard.md).

**Four shell changes made for it.**

- **Tabs under more than one row each keep their own order** (`three-panel/dashboard.tsx`). Dragging one section's tabs used to forget another's.
- **Signing up goes back to the page it started from**, such as a room invite, the way logging in does. The address goes through the confirm-your-email link and Google, and anything outside the site is dropped.
- **A "go back to" address can no longer hide another site behind a tab or a line break** (`lib/nav/redirect-path.ts`). Logging in with Google followed such an address off the site.
- **The ⋮ with tabs is never taller than the room on screen** (`shared/notes/tabbed-menu.tsx`). Its list scrolls, and the tabs and the row at its foot, such as Lock blocks, stay put. On a phone a long list used to run past the bottom.

**No migration was new.**

**Checked.** The type check is clean in Pomodoro and the shell, and the changed files' tests pass in both. Opened as a built app on sample data at 1440px and 390px, light and dark.

**Still to come.** `settings.moved`, which sends an old settings address to its new place, is built in workspace 29 and not in `develop`. See [Admin settings](admin-settings.md).
