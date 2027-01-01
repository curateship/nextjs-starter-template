# Course and Custom Shell

Course uses the shared Custom Shell code for accounts, billing,
automations, navigation, public pages and settings. Its own routes, tables,
migrations and app options belong to it.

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

**This app.** 41 shell files updated, 9 added and 1 removed. One migration was
carried: the shell's `0091_custom_shell_crm_blocked_senders.sql` keeps its own
number here, because this app's next free number was also 0091.

The single removed file was `lib/hooks/use-app-notification-links.ts`, which the
shell no longer has and nothing here imported.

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

## Shell merge, 6 October 2026

Two shell changes came across together, because the second needs the first.

- **A page an admin adds has a picture of its own** (shell commit 40b3c3270),
  chosen in the Add a page window and in Page settings and drawn at the top of
  the page. This app had not taken it yet.
- **The Pages list block and a description on every added page**, built in the
  shell for this app on 6 Oct 2026. Pages list is a grid of cards for the pages
  ticked in its panel, each card showing the page's picture, name and
  description. The shell's `workspace/docs/content/building-the-front-page.md`
  describes both.

Every app copy replaced was proved to be an unmodified shell version first:
the app's file matched either the shell's last committed copy or the copy from
just before the picture change. Nothing here was a fork. 22 shell files updated
and 2 added (`written-page-picture.tsx`, `front-page-listed-pages-editor.tsx`).

**Two migrations, keeping the shell's numbers**, since this app's next free
number was 0092: `0092_custom_shell_written_page_picture.sql` and
`0093_custom_shell_written_page_description.sql`. Both have been applied to
the local database only.

## Shell merge, 12 October 2026

Every shell change since the 6 Oct merge is in this app. 34 shell files were
replaced and 3 test files added. Each replaced file was first matched against
every version of that file in custom-shell's history, and all 34 were
unmodified older shell copies. Nothing was forked, deleted or added to the
route tree, and no migration was carried, because the shell has none after
0093.

**What arrived.**

- **AI has its own row in Settings**, at Platform settings → AI
  (`/admin/settings/ai`), below Payments. The provider keys card left General.
- **"Test this key" says why a key failed**, in the provider's own words, and
  Gemini runs on 3.8 Flash and 3.1 Pro preview instead of the retired 2.5
  models.
- **A Passkeys switch in Settings → General** turns passkey sign-in off for the
  whole app while keeping saved passkeys for when it goes back on.
- **Three billing fixes.** The checkout return page asks Stripe itself instead
  of waiting for the webhook, a monthly to yearly switch starts a new paid
  period that day, and the `billing.returnPaths` app option names where Stripe
  sends people back to.
- **CRM follow-up reminders read as follow-ups** in the bell and the admin
  Notifications table, instead of "Somebody commented on your feedback".
- **The shell option that lets an app draw its own sign-in frame**, which this
  app does not use.

**The AI keys.** The four keys in custom-shell's local Settings → AI
(Anthropic, OpenAI, Gemini and ElevenLabs) were copied into this app's local
database and read back. This app's `.env.local` had no
`CUSTOM_SHELL_SECRET_ENCRYPTION_KEY`, so the app could not read any saved
secret, including the Resend key already in its email settings. That Resend key
opens with custom-shell's encryption key, because this database started as a
copy of custom-shell's, so `.env.local` now carries custom-shell's value and the
AI keys are stored under it. There is no live deployment of this app yet, so
nothing was written anywhere but the local database.

## Shell change copied in, 17 October 2026

The Wait step and the "Segment, a few at a time" start were built in this
worktree's custom-shell and copied here byte for byte, so this app and the shell
carry identical files. Nine shell files were changed and eleven added, and
each changed file was identical to the shell's copy before the change. No migration:
both steps use tables that already exist. Trade, CMS and Video pick the steps up
at their next shell merge.

## Shell merge, 30 October 2026

Every shell change up to 30 Oct is in Course: 101 files replaced, 56 added and 6 deleted. Each replaced file was first matched against every version of that file in the shell's history, and each was an unedited older shell copy.

**What arrived.**

- **Contacts and Segments are one three-column dashboard**, with CSV import,
  notes on a contact, Filter, New and mass select. The old contacts page,
  segments page and contact window are deleted.
- **App roles.** An app can add its own kinds of account beside admin and
  member. Course declares none, so every account works as before.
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

**Migrations owed:** `0094_custom_shell_app_roles.sql` (shell 0094), `0095_custom_shell_test_run_contact.sql` (shell 0095), `0096_custom_shell_contact_notes.sql` (shell 0096), `0097_custom_shell_saved_views.sql` (shell 0097). None is applied, locally or live.

**Kept as Course's own.** `scripts/setup-database.mjs` stays Course's own, because the shell's copy names the shell's own database; `src/app/` stays Course's own.

## Shell merge, 5 November 2026

Every shell change up to 5 Nov is in Course: 85 files replaced and 25 added, with nothing deleted. Each replaced file was first matched against every version of that file in the shell's history, and each was an unedited older shell copy.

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

**No migration was new.** The shell has added none since 0097, and Course already had every one.

**Kept as Course's own.** `src/app/` stays Course's own, and so does `src/app/open-endpoints.ts`, which lists Course's own open endpoints.

## Shell merge, 11 November 2026

Every shell change since the 7 Nov merge (`e69b7243e`) is in Course, up to the shell at `32a7c20fe`: 243 files replaced, 179 added and 75 deleted. Each replaced or deleted file was an unedited older shell copy, so nothing Course changed was lost.

**What arrived.**

- **The CRM is one three-panel dashboard**, with accounts, subscribers and leads as three separate lists and Leads as its own section, lead tags, unanswered and forwarded mail, and files on messages.
- **Automations is one three-panel dashboard**: Automations and Waiting on you, with each flow's runs on its own tab and templates in the editor's palette. The old `/admin/automations/<id>` and template addresses are gone.
- **Pages, Styling and Navigations sit inside the Admin dashboard.** Navigations' link editors open as popovers, and the header's Settings cog can hold links.
- **Settings → Styling gained Blocks, widgets, Side panels and Panel cards**, with every Blocks setting on panel cards, edge to edge, Reset panels, and each widget's ⋮ holding its own options.
- **Referrals and the changelog are gone**, along with their tables.

**Migrations.** Shell 0098 to 0114 are this app's 0098 to 0114. 0106 drops the referral and changelog tables, and 0111 deletes the mailing-list contacts marked Account. They run on the local database the next time the dev server starts, and on live at the next deploy.

**Kept as Course's own.** `src/app/`, `scripts/setup-database.mjs` and the route list's own routes. The route list was rebuilt with the router generator, and the new `@tiptap/extension-list` package was added as the shell has it.

**One Course file follows the shell.** The course editor puts the shell's remembered panel widths on its panels with `groupRef`, as the shell's layout hook now asks, instead of rebuilding the panels to take them.
**Tests.** `delivery.test.ts` (expects the shell's port 3002) and `public-branding.test.ts` fail in the shell too.

## Shell merge, 11 November 2026 (no success toasts)

Every shell change since `04d976ea4` is in Course, up to the shell at `3d6037c83`: 82 files replaced. Each was an unedited copy of the shell at that commit, which is newer than the `32a7c20fe` the last record names: a later shell fix had already been copied in.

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

**Checked.** Typecheck is clean, and the 345 tests in the changed folders pass. Not checked in a browser: this app's port runs its own
worktree, not workspace-4.

## Shell merge, 12 November 2026

Every shell change since `3d6037c83` is in Course, up to the shell at `9757749ff`: 6 files replaced. Each was an unedited copy of the shell at `3d6037c83`.

**What arrived.**

- **The Automations dashboard block has a ⋮.** Automations and Waiting on you each have an eye and a grip, so an admin can hide one or drag it into a new place. The choice is saved with the site's styling (`hiddenAutomationSections`, `automationSectionOrder`), so no migration.
- **Dashboards block rows are 34px tall instead of 36px**, so 16px sits between one name and the next. Tyler, 11 Nov 2026: "add this same feature for all apps that has dashboards block" and "decrease the gap between the items by 10%".

**No migration was new**, no file was added or deleted, and no route changed.

**Checked.** Typecheck is clean, and the 39 tests in the styling, automations and notes folders pass. Not checked in a browser: no dev server on this app's port runs from workspace-4.

## Shell merge, 15 November 2026

Every shell change since `9757749ff` is in Course, up to the shell at `83d208d87`: 23 files replaced and 4 added. Each replaced file was an unedited copy of an older shell version.

**What arrived.**

- **Settings -> Styling -> Sidebar & Top navigation has a Style choice.** Own shade is the look the left menu and top bar always had. Same grey as the page makes the left menu, the top bar and the page one grey, with no line along the left menu's edge or under the top bar. It is `sidebarStyle`, saved with the site's styling, so no migration. Tyler, 14 Nov 2026: "add an option in styling settings to choose between the currant sidebar/topnav styling to this (the bg and the side and top as one gray shade)".
- **Shell polish.** The media picker rings only the picture Select will use. Review and send no longer sends on a stray Enter, and refuses to send until it has counted who gets it. Adding everybody the filters match to a segment asks first. Renaming a big hand-picked segment works. Typed page settings survive opening a block. The Cloudflare R2 card tests new details before saving them instead of saving on a timer.

**No migration was new**, nothing was deleted, and no route changed. `scripts/setup-database.mjs` keeps Course's own version.

**Checked.** Typecheck is clean. The 140 tests in the 9 changed test files pass. Not checked in a browser: no dev server on this app's port runs from workspace-4.

## Shell merge, 4 December 2026

Every shell change since the 1 Dec merge (`78c5811ef`) is in Course, up to the shell at `4f7e1bdf5`: 32 files replaced and 8 added, with nothing deleted. Each replaced file was an unedited copy of the shell at `78c5811ef`.

**What arrived.**

- **"Send a test" in a newsletter's ⋮** opens a small box that starts on your own address and sends a test copy to any address typed. Tyler, 4 Dec 2026: "The send myself a test should open a popover that i can put any email to test, not just whats in the setting".
- **25 fixes to newsletters, sequences, system emails and the email blocks.** A sent newsletter's subject and From name show as plain rows. Picking a template asks before replacing the email. Deleting a sequence email asks first. A wait keeps its length when the unit changes. A system email says when its wording has been changed. Rich text's Image opens the media library.
- **The unsubscribe link asks first.** Opening it shows one Unsubscribe button, because email scanners open links. The inbox's own one-click unsubscribe still works at once, and Subscribe again follows. Links in emails already sent will ask too.
- **Upload progress fixes** from the Content app's work in the shell: uploads and video preparation show their real progress.

**No migration was new**, and no route was added. `src/app/` and `scripts/setup-database.mjs` stay Course's own.

**Checked.** Type check is clean, and the 139 tests in the 15 changed email test files pass. Not checked in a browser: nothing runs on Course's port 3019, and dev servers are never started.

## Shell merge, 26 December 2026

Every shell change since the 14 Dec shell at `0d61d6756` is in Course, up to the shell at `f73356887`: 138 files replaced and 8 added. Each replaced file was an unedited copy of the 14 Dec shell version. The merges between 4 and 14 Dec went in with every other active app and have no entry here. The git history of `apps/course` holds them.

**What arrived.**

- **Overview widgets drag to size**, on Admin and the CRM. The gap under a top widget changes that widget's height, and the gap between two columns changes the columns' widths. The rules are in `docs/shell/admin-blocks-and-widgets.md`. Tyler, 26 Dec 2026: "just that widget", then "just make it drag whole col".
- **The signed-in pages and the public site keep separate light and dark choices.** The public site still saves its choice as `theme` in the browser, and the signed-in pages save theirs as `admin-theme`. Tyler, 15 Dec 2026: "the light dark theme changing in admin also changes on the frontend. it should be sepearte". Somebody who had picked dark in admin starts on the default there once, because `admin-theme` starts empty.
- **19 polish fixes to the CRM, the CSV imports, Search and Settings.** Send answers an empty click with "Write a reply first." A file that is not a CSV is refused by name, and a running import has a Stop button. A search result opens from anywhere on its card. A failed read of sequence statistics has Try again. Unblocking a sender asks first.
- **Tabs no longer blink as they appear**, and a side panel shows one line under its header, never two.
- **A page can start switched off**, with `startsOff: true` in its `*.page.ts` file (`docs/shell/shell-and-apps.md`). No Course page uses it.

**No migration was new**, nothing was deleted, and no route changed.

**Checked.** The type check is clean, and the 310 tests in the 27 changed test files pass. Not opened in a browser: nothing runs on Course's port 3019.

## Shell merge, 31 December 2026 (shared three-panel pieces)

Every shell change since the merge earlier the same day (shell `fe43f3b5e`) is in Course, up to the shell at `8d4a9f5c5`: 100 files replaced, 44 added and 2 deleted. Each replaced file was an unedited copy of the shell's file at `fe43f3b5e`. The merges of 29, 30 and 31 Dec before this one have no entry here. The git history of the app's folder holds them.

**What arrived.**

- **Admin, the CRM and Automations have one left panel.** Its ⋮ says Settings where it said General, every row in it has an icon, and every row opens inside the same box. The Dashboards block has a ⋮ that hides its rows and drags them into order for the whole site.
- **Every table on those three dashboards has a ⋮ at the end of its headings.** It hides, shows and drags the columns, saved for the whole site.
- **Lists take the keyboard.** Tab stops once in a list, the up and down arrows move between rows, and Enter is a press on the row. With Select on, Shift and a click ticks every row in between.
- **An open record shows how it stands as one coloured dot** after its name, on a lead, a broadcast, a user, a run, an announcement and a feedback thread.
- **From 1000 to 1280px wide the list and the open record stand side by side**, on every dashboard the shell's `ThreePanels` draws.
- **Typing that saves itself sends one save at a time**, each with the value as it stands when its turn comes, and a failed save keeps what was typed (`useAutoSave`).
- **The pieces of a three-panel dashboard are in the shell**, in `src/components/shared/three-panel/`, with the rules in `docs/shell/three-panel-pieces.md`. Course's own dashboards don't use them yet.
- **An app can keep emails of its own beside the CRM's, add email blocks, put one thing in the public footer, and let a test run really run one of its own automation steps.** The options are `email.blockKinds`, `email.blocks`, `pages.footerSection` and `automations.testRunKinds` in `docs/shell/shell-and-apps.md`. Course sets none of them.

**Three shell fixes made during this merge**, in `apps/shell` and copied here unchanged.

- **A window opened from a dropdown keeps the keyboard.** The two could hand it to each other without end (`src/components/shared/dropdown-view.tsx`, with a test beside it).
- **`recordShowsBesideList()`** in `src/lib/layout/wide-screen.ts` says whether the list and the open record are on screen together, for a click that depends on it.
- **The billing tests' plan ended on 1 Jan 2027**, so 15 of them began failing that day. Their dates are now in 2099 (`src/server/billing/saas.test.ts`).

**Migration.** The shell's 0125 is Course's 0125, the same file renumbered. It adds `app_area` to `broadcasts` and `broadcast_templates`, and keeps one default template for each area. It only adds, so the release before it keeps working. It has run on no database yet: the local one takes it at the next `db:setup`, and live at the next deploy.

**Changed in Course for it.** Nothing.

**Checked.** The type check is clean. Course's whole suite ran: 2,887 tests passed and 16 failed. 15 were the billing dates above, which pass now. The other is `public-branding.test.ts`, which fails in the shell too. Not opened in a browser: nothing runs on Course's port 3019. Travel, Content, Trade and Project were opened as built apps in its place.
