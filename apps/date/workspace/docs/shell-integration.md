# Date and the shell

Date is a copy of `apps/shell`. Shell changes reach it by a merge from the shell's workspace, one way, as `docs/shell/shell-and-apps.md` explains. Each merge is recorded here.

## Shell merge, 30 October 2026

Every shell change up to 30 Oct is in Date: 10 files replaced, 1 added and 2 deleted. Each replaced file was first matched against every version of that file in the shell's history, and each was an unedited older shell copy.

**What arrived.**

- **Every table line is drawn from one rule**, and a panel header's bottom line
  becomes the table's top line when a table sits right under it.
- **Settings → Styling → Left menu shade**, a slider that sets the left menu
  and top bar between the page colour and a card's colour.
- **The panel view is gone.** Personal no longer frames apps that way, so the
  shell deleted `src/lib/layout/panel-view.ts` and its test, and the shell
  layout always draws the left menu and top bar.
- **A three-column dashboard's `place` can say `ready`**, for a screen that
  loads its own list. Nothing changes for a dashboard that does not pass it.

**No migration was new.** Date already had every shell migration.

**Kept as Date's own.** `src/app/` stays Date's own.

## Shell merge, 5 November 2026

Every shell change up to 5 Nov is in Date: 85 files replaced and 25 added, with nothing deleted. Each replaced file was first matched against every version of that file in the shell's history, and each was an unedited older shell copy.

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

**No migration was new.** The shell has added none since 0097, and Date already had every one.

**Kept as Date's own.** `src/app/` stays Date's own.

## Shell merge, 12 November 2026

Every shell change since the 7 Nov shell at `e69b7243e` is in Date, up to the shell at `9757749ff`: 267 files replaced, 179 added and 75 deleted. Each replaced or deleted file was an unedited older shell copy, so nothing Date changed was lost.

**What arrived.**

- **The Admin dashboard is one three-panel screen.** Overview, Users, Plans, Feedback, Announcements, Analytics and the Media library are sections of its Dashboards block, and Pages, Styling and Navigations sit inside it too. Their old separate screens are gone.
- **The CRM is one three-panel dashboard**, with accounts, subscribers and leads as three separate lists, Leads as its own section, lead tags, and Newsletter, Contacts, System emails and Dev outbox inside it.
- **Automations is one three-panel dashboard**, Automations and Waiting on you, with each flow's runs on its own tab and templates in the editor's palette. The old `/admin/automations/<id>` and template addresses are gone.
- **Settings → Styling gained Blocks, widgets, Side panels and Panel cards**, with Reset panels, Opacity for the first card in a side panel, and a border shade of its own for the left menu and top bar under Sidebar & Top navigation.
- **The header's Settings cog can hold links**, and Navigations' link editors open as popovers.
- **Nothing pops up when something works.** Success toasts and Undo bars are gone from the shell's screens. Failures still raise the red error toast.
- **Referrals and the changelog are gone**, along with their tables.

**Migrations.** Shell 0098 to 0114 are this app's 0124 to 0140. 0132 drops the referral and changelog tables, and 0137 deletes the mailing-list contacts marked Account. They run on the local database the next time the dev server starts, and on live at the next deploy.

**One Date file follows the shell.** `src/lib/layout/scaffold-styling.ts` keeps its values and takes the shell's renamed `ScaffoldStyling` type.

**Kept as Date's own.** `src/app/`, `scripts/setup-database.mjs` and the route list's own routes; the route list was rebuilt with the router generator, and the shell's `@tiptap/extension-list` package was added. The shell's sample scripts `crm-samples.mjs`, `crm-samples.test.mjs` and `send-sample-inbound.mjs` were already in Date and stay.

**Checked.** Typecheck is clean in both the app and node configs. Tests were not run. Not checked in a browser: no dev server on this app's port runs from workspace-4.

## Shell merge, 15 November 2026

Every shell change since `9757749ff` is in Date, up to the shell at `83d208d87`: 23 files replaced and 4 added. Each replaced file was an unedited copy of an older shell version.

**What arrived.**

- **Settings -> Styling -> Sidebar & Top navigation has a Style choice.** Own shade is the look the left menu and top bar always had. Same grey as the page makes the left menu, the top bar and the page one grey, with no line along the left menu's edge or under the top bar. It is `sidebarStyle`, saved with the site's styling, so no migration. Tyler, 14 Nov 2026: "add an option in styling settings to choose between the currant sidebar/topnav styling to this (the bg and the side and top as one gray shade)".
- **Shell polish.** The media picker rings only the picture Select will use. Review and send no longer sends on a stray Enter, and refuses to send until it has counted who gets it. Adding everybody the filters match to a segment asks first. Renaming a big hand-picked segment works. Typed page settings survive opening a block. The Cloudflare R2 card tests new details before saving them instead of saving on a timer.

**No migration was new**, nothing was deleted, and no route changed. `scripts/setup-database.mjs` keeps Date's own version.

**Checked.** Typecheck has 2 errors in Date's own `dates-month.tsx`, both there before the merge. The 140 tests in the 9 changed test files pass. Not checked in a browser: no dev server on this app's port runs from workspace-4.

## Shell merge, 23 December 2026

Every shell change since the 14 Dec shell at `0d61d6756` is in Date, up to the shell at `88a35e62f`: 17 files replaced and 1 added, with nothing deleted. Each replaced file was an unedited copy of the 14 Dec shell version. The merges between 15 Nov and 14 Dec went in with every other active app and have no entry here. The git history of `apps/date` holds them.

**What arrived.**

- **The signed-in pages and the public site keep separate light and dark choices.** The public site still saves its choice as `theme` in the browser, so a visitor keeps what they picked. The signed-in pages save theirs as `admin-theme`. Tyler, 15 Dec 2026: "the light dark theme changing in admin also changes on the frontend. it should be sepearte". Somebody who had picked dark in admin starts on the default there once, because `admin-theme` starts empty.
- **Tabs no longer blink as they appear.** The pill behind the chosen tab used to fade in, so the tab showed no background for a fifth of a second.
- **One line under a side panel's header, never two.** The first card under the header used to draw its own top line against the header's. Tyler, 20 Dec 2026: "there's a double border here".
- **A page can start switched off**, with `startsOff: true` in its `*.page.ts` file, as `docs/shell/shell-and-apps.md` explains. No Date page uses it, so every Date page starts on as before.
- **A long value in a pick row is cut at its end with "…"**. Date already had this file from 22 Dec.

**No migration was new**, nothing was deleted, and no route changed.

**Kept as Date's own.** `src/app/` stays Date's own.

**Checked.** Typecheck is clean in both the app and node configs. The 102 tests in the 8 changed test files pass, and so do the 4 in `scripts/worker-page-registry.test.mjs`. Not checked in a browser: the dev server on Date's port 3023 runs from workspace-24, not workspace-4.

## Shell merge, 26 December 2026

Every shell change since the 23 Dec merge is in Date, up to the shell at `f73356887`: 121 files replaced and 7 added. Each replaced file was an unedited copy of the 14 Dec shell version.

**What arrived.**

- **Overview widgets drag to size**, on Admin, the CRM and Dating. The gap under a top widget changes that widget's height, and the gap between two columns changes the columns' widths. The rules are in `docs/shell/admin-blocks-and-widgets.md`. Tyler, 26 Dec 2026: "just that widget", then "just make it drag whole col".
- **19 polish fixes to the CRM, the CSV imports, Search and Settings.** Send answers an empty click with "Write a reply first." A file that is not a CSV is refused by name, and a running import has a Stop button. A search result opens from anywhere on its card. A failed read of sequence statistics has Try again. Unblocking a sender asks first.

**No migration was new**, nothing was deleted, and no route changed.

**Changed in Date for it.** Saving the Dating Overview takes the dragged sizes (`src/lib/api/dating/page.ts`), or a widget would jump back when let go.

**Checked.** The type check is clean, and the 328 tests in the 27 changed shell test files and three of Date's own pass. Not opened in a browser: nothing runs on Date's port 3023 from workspace-4.
