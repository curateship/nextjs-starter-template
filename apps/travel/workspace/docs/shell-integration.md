# Travel and the shell

Travel is a copy of `apps/shell`. Shell changes reach it by a merge from the shell's workspace, one way, as `docs/shell/shell-and-apps.md` explains. Each merge is recorded here.

## Shell merge, 5 November 2026

Every shell change up to 5 Nov is in Travel: 83 files replaced and 22 added, with nothing deleted. Each replaced file was first matched against every version of that file in the shell's history, and each was an unedited older shell copy.

**What arrived.**

- **Big uploads pick up where they stopped.** An upload carries on after a closed tab and can be paused. A line at the edge of the screen shows it on every page. The Media library shows storage used and its monthly cost. One video is still capped at 5GB unless the app sets `media.videoMaxBytes`, as `docs/shell/big-uploads.md` explains.
- **The Views button keeps the picked view picked.** It remembers the view last opened on each screen in this browser. It opens that view again on arrival, and has a "No view" row to leave it.
- **The 3 Nov shell clean-up.** The Settings cards share one auto-save hook, one secret key box and one dropdown row. The email and automation editors share one frame. Menu upgrade steps 1 to 12 are gone from `src/lib/workspaces.ts`. On 3 Nov every live site counted (Trade, Fitness, Video, Project, Date, Note, Flowfly, Course and course-de) was on step 12 or later.
- **The Overview's widget tabs follow Settings → Styling → Dashboard tabs.**
- **`homeScreen.shareTarget`**, which can put the app in an Android phone's share menu. It does nothing until the app sets it.

**No migration was new.** The shell has added none since 0097, and Travel already had every one.

**Kept as Travel's own.** `src/app/` stays Travel's own.

## Shell merge, 11 November 2026

Every shell change since the 7 Nov merge (`e69b7243e`) is in Travel, up to the shell at `5131991aa`: 244 files replaced, 179 added and 75 deleted. Each was an unedited older shell copy.

**What arrived.**

- **The CRM is one three-panel dashboard**, with accounts, subscribers and leads as three separate lists and Leads as its own section, lead tags, unanswered and forwarded mail, and files on messages.
- **Automations is one three-panel dashboard**: Automations and Waiting on you, with each flow's runs on its own tab and templates in the editor's palette. The old `/admin/automations/<id>` and template addresses are gone.
- **Pages, Styling and Navigations sit inside the Admin dashboard.** Navigations' link editors open as popovers, and the header's Settings cog can hold links.
- **Settings → Styling gained Blocks, widgets, Side panels and Panel cards**, with every Blocks setting on panel cards, edge to edge, Reset panels, and each widget's ⋮ holding its own options.
- **Referrals and the changelog are gone**, along with their tables.

**Migrations.** Shell 0098 to 0114 are this app's 0109 to 0125. 0117 drops the referral and changelog tables, and 0122 deletes the mailing-list contacts marked Account. They run on the local database the next time the dev server starts, and on live at the next deploy.

**One Travel file follows the shell.** `src/lib/layout/scaffold-styling.ts` keeps its values and takes the shell's renamed `ScaffoldStyling` type.

**Kept as Travel's own.** `src/app/`, `scripts/setup-database.mjs` and the route list's own routes; the route list was rebuilt with the router generator. The shell's migrations follow Travel's own 0108, so they are numbered from 0109.

**Checked.** Typecheck is clean, and 2,669 of 2,685 tests pass. These failed before the merge too: delivery and public-branding, which fail in the shell as well, and the styling test expecting no Sidebar shade, which Travel's own saved styling sets to 100. features-4 (10 tests) and unsubscribe timed out in the full run and pass when run alone. Not checked in a browser.

## Shell merge, 12 November 2026

Every shell change since `5131991aa` is in Travel, up to the shell at `9757749ff`: 85 files replaced. Each was an unedited copy of the shell at `5131991aa`.

**What arrived.**

- **Nothing pops up when something works** on the shell's screens: Admin, the CRM, Automations, Settings and the rest. Success toasts and Undo bars are gone. Failures still raise the red error toast. Tyler, 11 Nov 2026: "remove success toast across all these active apps".
- **No space under side panel headers**, and **Panel cards → Opacity**, which lets the panel's cover photo show through the first card in each side panel.
- **The Automations dashboard block has a ⋮** to hide or drag Automations and Waiting on you, saved with the site's styling.
- **Dashboards block rows are 34px tall instead of 36px.**

**No migration was new**, no file was added or deleted, and no route changed.

**Checked.** Typecheck is clean, and 2,679 of 2,684 tests pass, with 2 skipped. The 3 failures were there before the merge: delivery and public-branding, which fail in the shell too, and the styling test expecting no Sidebar shade, which Travel's own saved styling sets to 100. Not checked in a browser: no dev server on this app's port runs from workspace-4.

## Shell merge, 15 November 2026

Every shell change since `9757749ff` is in Travel, up to the shell at `83d208d87`: 23 files replaced and 4 added. Each replaced file was an unedited copy of an older shell version.

**What arrived.**

- **Settings -> Styling -> Sidebar & Top navigation has a Style choice.** Own shade is the look the left menu and top bar always had. Same grey as the page makes the left menu, the top bar and the page one grey, with no line along the left menu's edge or under the top bar. It is `sidebarStyle`, saved with the site's styling, so no migration. Tyler, 14 Nov 2026: "add an option in styling settings to choose between the currant sidebar/topnav styling to this (the bg and the side and top as one gray shade)".
- **Shell polish.** The media picker rings only the picture Select will use. Review and send no longer sends on a stray Enter, and refuses to send until it has counted who gets it. Adding everybody the filters match to a segment asks first. Renaming a big hand-picked segment works. Typed page settings survive opening a block. The Cloudflare R2 card tests new details before saving them instead of saving on a timer.

**No migration was new**, nothing was deleted, and no route changed. `scripts/setup-database.mjs` keeps Travel's own version.

**Checked.** Typecheck is clean. The 140 tests in the 9 changed test files pass except one: the sidebarShade test expects no saved shade, and Travel's own `scaffold-styling.ts` sets 100. Not checked in a browser: no dev server on this app's port runs from workspace-4.

## Shell merge, 26 December 2026

Every shell change since the 14 Dec shell at `0d61d6756` is in Travel, up to the shell at `f73356887`: 137 files replaced and 8 added. Each replaced file was an unedited copy of the 14 Dec shell version. The merges between 15 Nov and 14 Dec went in with every other active app and have no entry here. The git history of `apps/travel` holds them.

**What arrived.**

- **Overview widgets drag to size**, on Admin, the CRM and Trips. The gap under a top widget changes that widget's height, and the gap between two columns changes the columns' widths. The rules are in `docs/shell/admin-blocks-and-widgets.md`. Tyler, 26 Dec 2026: "just that widget", then "just make it drag whole col".
- **The signed-in pages and the public site keep separate light and dark choices.** The public site still saves its choice as `theme` in the browser, and the signed-in pages save theirs as `admin-theme`. Tyler, 15 Dec 2026: "the light dark theme changing in admin also changes on the frontend. it should be sepearte". Somebody who had picked dark in admin starts on the default there once, because `admin-theme` starts empty.
- **19 polish fixes to the CRM, the CSV imports, Search and Settings.** Send answers an empty click with "Write a reply first." A file that is not a CSV is refused by name, and a running import has a Stop button. A search result opens from anywhere on its card. A failed read of sequence statistics has Try again. Unblocking a sender asks first.
- **Tabs no longer blink as they appear**, and a side panel shows one line under its header, never two.
- **A page can start switched off**, with `startsOff: true` in its `*.page.ts` file (`docs/shell/shell-and-apps.md`). No Travel page uses it.

**No migration was new**, nothing was deleted, and no route changed.

**Changed in Travel for it.** Saving the Trips Overview takes the dragged sizes (`src/lib/api/travel/trips-dashboard.ts`), or a widget would jump back when let go. On a short widget the two maps shrink to fit, and Next trip, Next trip's money and the small card on a clicked pin scroll. At the shortest, the World map used to lose 140px at its foot.

**Checked.** The type check is clean. The 733 tests in the 27 changed shell test files and Travel's own widget and Trips test files pass. The Trips widgets were drawn at their shortest and dragged in Chromium with made-up data. The card on a clicked pin was drawn over a stand-in map. The Google map itself was not drawn, because that check had no map key. The app itself was not opened in a browser: nothing runs on Travel's port 3026 from workspace-4.

## Shell merge, 31 December 2026 (shared three-panel pieces)

Every shell change since the merge earlier the same day (shell `fe43f3b5e`) is in Travel, up to the shell at `8d4a9f5c5`: 100 files replaced, 44 added and 2 deleted. Each replaced file was an unedited copy of the shell's file at `fe43f3b5e`. The merges of 29, 30 and 31 Dec before this one have no entry here. The git history of the app's folder holds them.

**What arrived.**

- **Admin, the CRM and Automations have one left panel.** Its ⋮ says Settings where it said General, every row in it has an icon, and every row opens inside the same box. The Dashboards block has a ⋮ that hides its rows and drags them into order for the whole site.
- **Every table on those three dashboards has a ⋮ at the end of its headings.** It hides, shows and drags the columns, saved for the whole site.
- **Lists take the keyboard.** Tab stops once in a list, the up and down arrows move between rows, and Enter is a press on the row. With Select on, Shift and a click ticks every row in between.
- **An open record shows how it stands as one coloured dot** after its name, on a lead, a broadcast, a user, a run, an announcement and a feedback thread.
- **From 1000 to 1280px wide the list and the open record stand side by side**, on every dashboard the shell's `ThreePanels` draws.
- **Typing that saves itself sends one save at a time**, each with the value as it stands when its turn comes, and a failed save keeps what was typed (`useAutoSave`).
- **The pieces of a three-panel dashboard are in the shell**, in `src/components/shared/three-panel/`, with the rules in `docs/shell/three-panel-pieces.md`. Travel's own dashboards don't use them yet.
- **An app can keep emails of its own beside the CRM's, add email blocks, put one thing in the public footer, and let a test run really run one of its own automation steps.** The options are `email.blockKinds`, `email.blocks`, `pages.footerSection` and `automations.testRunKinds` in `docs/shell/shell-and-apps.md`. Travel sets none of them.

**Three shell fixes made during this merge**, in `apps/shell` and copied here unchanged.

- **A window opened from a dropdown keeps the keyboard.** The two could hand it to each other without end (`src/components/shared/dropdown-view.tsx`, with a test beside it).
- **`recordShowsBesideList()`** in `src/lib/layout/wide-screen.ts` says whether the list and the open record are on screen together, for a click that depends on it.
- **The billing tests' plan ended on 1 Jan 2027**, so 15 of them began failing that day. Their dates are now in 2099 (`src/server/billing/saas.test.ts`).

**Migration.** The shell's 0125 is Travel's 0151, the same file renumbered. It adds `app_area` to `broadcasts` and `broadcast_templates`, and keeps one default template for each area. It only adds, so the release before it keeps working. It has run on no database yet: the local one takes it at the next `db:setup`, and live at the next deploy.

**Changed in Travel for it.** Two things in the Trips table (`src/components/travel/trips-table-section.tsx`), both written up in `trips-dashboard.md`. Enter on the trip already open is taken before the shell's row hears it, because the shell's row now answers Enter too and the trip's page was opened twice. And a click on the trip already open goes to its page from 1000px wide, where the trip now shows beside the list. It used to need a second click up to 1280px. With Mass select on, Enter on a row now ticks it or takes its tick off, as in every shell list.

**Checked.** The type check is clean, and every test in the merged areas and in Travel's own screens passes, about 2,480 of them. The built app was opened in Chromium on a throwaway database: Admin, the CRM, Automations and Trips drew with no console errors. On Trips, Enter and a click on the open trip each went to its page once, and at 1100px wide one click did. Nothing was saved.
