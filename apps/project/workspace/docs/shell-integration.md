# Project and the shell

Project is a copy of `apps/shell`. Shell changes reach it by a merge from the shell's workspace, one way, as `docs/shell/shell-and-apps.md` explains. Each merge is recorded here.

## Shell merge, 30 October 2026

Every shell change up to 30 Oct is in Project: 9 files replaced, 1 added and 2 deleted. Each replaced file was first matched against every version of that file in the shell's history, and each was an unedited older shell copy.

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

**No migration was new.** Project already had every shell migration.

**Kept as Project's own.** `scripts/setup-database.mjs` stays Project's own, because the shell's copy names the shell's own database; `src/app/` stays Project's own.

## Shell merge, 5 November 2026

Every shell change up to 5 Nov is in Project: 83 files replaced and 25 added, with nothing deleted. Each replaced file was first matched against every version of that file in the shell's history, and each was an unedited older shell copy.

**What arrived.**

- **Big uploads pick up where they stopped.** An upload carries on after a closed tab and can be paused. A line at the edge of the screen shows it on every page. The Media library shows storage used and its monthly cost. One video is still capped at 5GB unless the app sets `media.videoMaxBytes`, as `docs/shell/big-uploads.md` explains.
- **The 3 Nov shell clean-up.** The Settings cards share one auto-save hook, one secret key box and one dropdown row. The email and automation editors share one frame. Menu upgrade steps 1 to 12 are gone from `src/lib/workspaces.ts`. On 3 Nov every live site counted (Trade, Fitness, Video, Project, Date, Note, Flowfly, Course and course-de) was on step 12 or later.
- **One folding menu for every ⋮ and "+ Add" dropdown**, `src/components/shared/folding-menu.tsx`. See `docs/shell/folding-menu.md`.
- **Pages that open with no signal**, through `useOfflinePages` and `public/offline-worker.js`. Nothing switches it on until the app calls the hook, as `docs/shell/offline-pages.md` explains.
- **The Overview's widget tabs follow Settings → Styling → Dashboard tabs.**
- **`homeScreen.shareTarget`**, which can put the app in an Android phone's share menu. It does nothing until the app sets it.
- **The dev server leaves `playwright-core` out of its start-up scan**, in `vite.config.ts`. That package's Mac add-on stopped the dev server starting.
- **The document editor takes an app's own `clean` rule**, so an app can add kinds of content to a document. Leaving it out keeps today's rules. See `docs/shell/document-editor.md`.

**No migration was new.** The shell has added none since 0097, and Project already had every one.

**Kept as Project's own.** `src/app/` stays Project's own, and so does `src/app/open-endpoints.ts`, which lists Project's own open endpoints.

## 5 Nov 2026: Mass select in the header

Made in `apps/shell` and copied here unchanged, so neither forks: `src/components/shared/mass-select.tsx` gained `MassSelectButton`, and Contacts (`src/components/broadcasts/contacts-list-panel.tsx`) uses it, left of the search (Tyler, 5 Nov 2026: "Move the mass select button to here"). The other 12 apps get it at their next shell merge. Project's own task list uses the same button.

## Shell merge, 9 November 2026

Every shell change up to 860d43fa8 (9 Nov) is in Project, from the 7 Nov merge e69b7243e: 155 files replaced, 124 added and 62 deleted. Every replaced file was an unedited copy of the shell's file at e69b7243e, so none needed a three-way merge. Tyler asked for it on 9 Nov 2026 as the first half of "update the app's all 3 panel dashboard to match the improved shell's ui" (task `workspace/tasks/Shell look/three-panel-shell-look.md`).

**What arrived.**

- **The shell's Admin dashboard** at `/admin/dashboard`: Overview of widgets, Users, Feedback and the Media library as sections of one three-panel screen. The old `/admin/users`, `/feedback`, `/media`, `/notifications` and `/referrals` addresses go there.
- **The shell's CRM** at `/admin/crm`, a dashboard of sections (Overview, Inbox, People, Broadcasts). `/admin/contacts` goes to its People.
- **Changelog and Referrals are gone**, with the admin Notifications page. Project's Inbox card no longer has a changelog notice to show.
- **The pieces Project's own dashboards now use:** the block card, its rows with the sliding bar, the page cover and its tiles, the right panel's cover, the reopen and collapse buttons, and the middle's 24px gutter. How Project uses them is in [My dashboard](my-dashboard.md), [Notes and blocks](notes-and-blocks.md), [Projects and tasks](projects-and-tasks.md) and [Teams and invites](teams-and-invites.md).
- **No loading circles** in a panel's body: the shell's `LoadingRow` shows its words only, and Project's own `BlockLoading` follows it.
- **A lighter grey** on the picked link in the left menu and top bar.

**Migrations.** The shell's 0098 to 0110 are Project's 0160 to 0172, the same files renumbered, as Trade did. Applied to the local database only. **Warning for the next deploy:** 0168 (the shell's 0106) drops the referrals and changelog tables on the live database.

**One shell change made here.** `src/components/shared/three-panels.tsx` exports `SideTogglesProvider`, so Project's own frame (`src/components/project/three-panels.tsx`, which keeps `narrowStart`, the extra phone tab and the remembered task) can use the shell's `PanelReopenButton` and `SidePanelCollapseButton` unchanged. Made in `apps/shell` and copied here, so the two files match. The other 12 apps get it at their next merge.

**Kept as Project's own.** `src/app/` and `routeTree.gen.ts`, which the dev server rebuilt with the new and removed routes.

## Shell merge, 10 November 2026

Every shell change up to 33c87ec4b (10 Nov) is in Project, from the 9 Nov merge 860d43fa8: 170 files replaced, 56 added and 14 deleted. Every replaced file was an unedited copy of the shell's file at 860d43fa8, except `src/components/shared/three-panels.tsx`, whose one extra line (the `SideTogglesProvider` export) the shell now has too. Tyler asked for it on 10 Nov 2026: "merge shell to project".

**What arrived.**

- **Accounts, subscribers and leads are three separate lists.** Signing up no longer puts someone on the mailing list, and Leads is its own CRM section. Conversations lost open, closed and snooze.
- **Automations is one three-panel dashboard** at `/admin/automations`, with Automations and Waiting on you on its left page. The old `/admin/automations/<id>` and template addresses are gone, and the templates sit in the editor's Templates tab.
- **Pages, Styling and Navigations are sections of the Admin dashboard**, out of Settings.
- **Settings → Styling** gained Blocks (body shade, border, edge to edge), widget styling, Side panels widths with a Reset panels button, and "Modal and popover".
- **The header's Settings cog can hold links**, and every link editor in Navigations opens as a popover.
- **A widget's ⋮** holds the widget's own options, then Manage widgets.

**Two Project files changed to follow the shell.** The Inbox card's automation notice opens the run in the Automations dashboard, as the bell does: an approval in Waiting on you, a failure on its flow's Runs tab (`src/components/project/inbox-card.tsx`). `src/lib/layout/scaffold-styling.ts` keeps its values and takes the shell's renamed `ScaffoldStyling` type.

**Migrations.** The shell's 0111 to 0114 are Project's 0175 to 0178, the same files renumbered. Applied to the local database only. **Warning for the next deploy:** 0175 (the shell's 0111) deletes every mailing-list contact marked "Account" on the live database, and 0168 from the last merge drops the referrals and changelog tables.

**Kept as Project's own.** `src/app/`, `workspace/`, and `routeTree.gen.ts`, rebuilt without the two removed automation routes.

## Shell merge, 11 November 2026

Every shell change since the 10 Nov merge (`33c87ec4b`) is in Project, up to the shell at `5131991aa`: 47 files replaced, nothing added or deleted. Each was an unedited older shell copy.

**What arrived.**

- **Settings → Styling → Panel cards has every Blocks setting**: Rounded corners, Grey shade, Edge around the tile, Body shade, Border, Border shade, Shadow and "Panel cards reach the panel's edges". With nothing changed the cards look as before, and a card's heading no longer grows when pointed at.
- **The automation step panel's cards are the side panels' `PanelCard`**, and the line describing the step under its name is gone.
- **The panel cards fold together** with a side panel header's collapse-all button, where a screen has one.

**No migration was new**, and no route changed.

**Checked.** Typecheck is clean, and the 256 tests in the admin, automations, broadcasts, CRM, pages, settings, shared, shell, project, API and layout folders pass. Not checked in a browser.

## Shell merge, 11 November 2026 (no success toasts)

Every shell change since `5131991aa` is in Project, up to the shell at `3d6037c83`: 82 files replaced. Each was an unedited older shell copy.

**What arrived.**

- **No success toasts.** Nothing pops up when something works on the shell's
  screens either: Admin, the CRM, Automations, Settings and the rest. Failures
  still raise the red error toast, and work only partly done says the part
  that was not done. `useAsyncAction` takes no success sentence any more.
  Tyler, 10 and 11 Nov 2026: "Remove all success toast", "All of trade and
  shell too", "remove success toast across all these active apps".
- **Panel cards → Opacity** for the first card in each side panel, and no
  space under side panel headers.
- **The sidebar and top bar border have a shade of their own** (Settings → Styling → Sidebar & Top navigation).

**No migration was new**, no file was added or deleted, and no route changed.

**Checked.** Typecheck is clean, and the 423 tests in the changed folders pass. Not checked in a browser: this app's port runs its own
worktree, not workspace-4.

## Shell merge, 12 November 2026

Every shell change since `3d6037c83` is in Project, up to the shell at `9757749ff`: 6 files replaced. Each was an unedited copy of the shell at `3d6037c83`.

**What arrived.**

- **The Automations dashboard block has a ⋮.** Automations and Waiting on you each have an eye and a grip, so an admin can hide one or drag it into a new place. The choice is saved with the site's styling (`hiddenAutomationSections`, `automationSectionOrder`), so no migration.
- **Dashboards block rows are 34px tall instead of 36px**, so 16px sits between one name and the next. Tyler, 11 Nov 2026: "add this same feature for all apps that has dashboards block" and "decrease the gap between the items by 10%".

**No migration was new**, no file was added or deleted, and no route changed.

**Checked.** Typecheck is clean, and the 39 tests in the styling, automations and notes folders pass. Not checked in a browser: no dev server on this app's port runs from workspace-4.

## Shell merge, 15 November 2026

Every shell change since `9757749ff` is in Project, up to the shell at `83d208d87`: 23 files replaced and 4 added. Each replaced file was an unedited copy of an older shell version.

**What arrived.**

- **Settings -> Styling -> Sidebar & Top navigation has a Style choice.** Own shade is the look the left menu and top bar always had. Same grey as the page makes the left menu, the top bar and the page one grey, with no line along the left menu's edge or under the top bar. It is `sidebarStyle`, saved with the site's styling, so no migration. Tyler, 14 Nov 2026: "add an option in styling settings to choose between the currant sidebar/topnav styling to this (the bg and the side and top as one gray shade)".
- **Shell polish.** The media picker rings only the picture Select will use. Review and send no longer sends on a stray Enter, and refuses to send until it has counted who gets it. Adding everybody the filters match to a segment asks first. Renaming a big hand-picked segment works. Typed page settings survive opening a block. The Cloudflare R2 card tests new details before saving them instead of saving on a timer.

**No migration was new**, nothing was deleted, and no route changed. `scripts/setup-database.mjs` keeps Project's own version.

**Checked.** Typecheck is clean. The 140 tests in the 9 changed test files pass. Not checked in a browser: no dev server on this app's port runs from workspace-4.

## Shell merge, 31 December 2026 (shared three-panel pieces)

Every shell change since the merge earlier the same day (shell `fe43f3b5e`) is in Project, up to the shell at `8d4a9f5c5`: 100 files replaced, 44 added and 2 deleted. Each replaced file was an unedited copy of the shell's file at `fe43f3b5e`. The merges of 29, 30 and 31 Dec before this one have no entry here. The git history of the app's folder holds them.

**What arrived.**

- **Admin, the CRM and Automations have one left panel.** Its ⋮ says Settings where it said General, every row in it has an icon, and every row opens inside the same box. The Dashboards block has a ⋮ that hides its rows and drags them into order for the whole site.
- **Every table on those three dashboards has a ⋮ at the end of its headings.** It hides, shows and drags the columns, saved for the whole site.
- **Lists take the keyboard.** Tab stops once in a list, the up and down arrows move between rows, and Enter is a press on the row. With Select on, Shift and a click ticks every row in between.
- **An open record shows how it stands as one coloured dot** after its name, on a lead, a broadcast, a user, a run, an announcement and a feedback thread.
- **From 1000 to 1280px wide the list and the open record stand side by side**, on every dashboard the shell's `ThreePanels` draws.
- **Typing that saves itself sends one save at a time**, each with the value as it stands when its turn comes, and a failed save keeps what was typed (`useAutoSave`).
- **The pieces of a three-panel dashboard are in the shell**, in `src/components/shared/three-panel/`, with the rules in `docs/shell/three-panel-pieces.md`. Project's own dashboards don't use them yet.
- **An app can keep emails of its own beside the CRM's, add email blocks, put one thing in the public footer, and let a test run really run one of its own automation steps.** The options are `email.blockKinds`, `email.blocks`, `pages.footerSection` and `automations.testRunKinds` in `docs/shell/shell-and-apps.md`. Project sets none of them.

**Three shell fixes made during this merge**, in `apps/shell` and copied here unchanged.

- **A window opened from a dropdown keeps the keyboard.** The two could hand it to each other without end (`src/components/shared/dropdown-view.tsx`, with a test beside it).
- **`recordShowsBesideList()`** in `src/lib/layout/wide-screen.ts` says whether the list and the open record are on screen together, for a click that depends on it.
- **The billing tests' plan ended on 1 Jan 2027**, so 15 of them began failing that day. Their dates are now in 2099 (`src/server/billing/saas.test.ts`).

**Migration.** The shell's 0125 is Project's 0193, the same file renumbered. It adds `app_area` to `broadcasts` and `broadcast_templates`, and keeps one default template for each area. It only adds, so the release before it keeps working. It has run on no database yet: the local one takes it at the next `db:setup`, and live at the next deploy.

**Changed in Project for it.** Nothing. Project's own frame (`src/components/project/three-panels.tsx`) draws its narrow view itself, so under 1280px its dashboards still show one panel at a time.

**Checked.** The type check is clean, and the 1,941 tests in the merged areas and in Project's own screens pass. The built app was opened in Chromium on a throwaway database: Admin, the CRM, Automations, My dashboard, Projects, Team and Teams drew with no console errors, a CRM row opened, and the left ⋮ and the columns ⋮ opened. Nothing was saved.

## Small shell merge, 1 January 2027 (the changes made with Date's and Travel's dashboards)

Every shell change from `d627d029f` to `21c3f5ab1` is in Project, as straight copies. Project's dashboards were moved onto the shell's shared pieces on the same day, and that work needed them.

**What arrived.**

- **A sorted heading has an × after its arrow** that puts the list's usual order back. Project's own lists pass `usualSort` for it.
- **A ⋮ row with one field or a few choices drops a small box under itself**, in place of opening a view.
- **An open record can have tabs and a picture in its header**, and a list can keep its folded headings and draw something beside its table.
- **A person can arrange a list's columns and a record's footer buttons in their own browser** where only the site admin may save the site's settings.
- **A widget can explain how it counts behind an "i".**

**Fixed in the shell the same day, and copied here** (Tyler: "yea fix it"): a value in a Details card no longer runs past the card in a narrow panel. Under 9.25rem the icon stands for the line's name, and the value has the rest (`src/components/shared/property-rows.tsx`). The other apps get it at their next shell merge.

**No migration was new,** and no shell file in Project differs from the shell's own.

## Shell merge, 1 January 2027 (every app made to match the shell)

The shell's changed files were merged into Project as part of the task `apps/shell/workspace/tasks/Misc/misc.md` (Tyler, 1 Jan 2027: "all apps MUST be consistence Ui wise").

**What arrived that Project uses.**

- **Tabs in a Details block** (`tabs` on `RecordDetails`). A teammate's page and an open meeting use them. They follow Settings → Styling → Dashboard tabs, and a block has three at most.
- **Lines in a right panel are 28px tall.** They were 32px. Project's records already used the shell's rows, so nothing of Project's own changed for it.
- **A row in a ⋮ can be opened from an address** (`?setting=`). The shell's `MenuViews` gained `asked` and `answered` for it.

**Changed in Project for it.**

- **`SettingsRows`** (`src/components/project/settings-rows.tsx`) is the ⋮'s rows opened from a row of the Projects or Teams table. No address can ask for one of its rows, so it hands the shell `asked: null` and an `answered` that does nothing.
- **The Projects table's Active and Archived tabs** are the shell's `DashboardTabs`, so they follow the Styling setting like every other row of tabs.
- **The ⋮ on a chat message, an announcement and a habit** is the shell's `FoldingMenu`.

**What Project still draws itself,** because the shell's piece lacks something it needs: the rows of its left ⋮ that drop a month or a list (`SettingsBoxRow`, `SettingsDayRow`), its own frame for the three panels, and its "are you sure?" windows.

**No migration came with it.**
