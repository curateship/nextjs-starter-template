# App shell and navigation

The signed-in shell draws:

- The sidebar, top bar, and page area.
- The account menu and notification tray.
- The feedback window and maintenance notice.
- The global toast region.

The shell also applies the active workspace's:

- Name and workspace-switcher image.
- Colors and font.
- Border style and width choices.

The browser title and tab icon are app-wide. The tab icon is one version of the
signed-out logo, named by the Browser tab icon setting and the same on signed-in
and public pages. There is no second icon for the browser to choose between.

## Who the sidebar says this site is

The top of the sidebar names the site and shows its logo, for everybody. That
logo is the one uploaded in Settings → General. A per-site picture wins over it
only in an app that builds distinct sites, meaning `workspaces.siteBranding` is
on. With neither, the plain shape from the site editor's Icon list is drawn
instead.

An admin gets a chevron that opens the list of sites they may switch between. **A member gets the name and the logo and no chevron**, because
a member may not change site. Clicking either the logo or the name goes home,
for both.

The address under the name is drawn only for an admin. It is there to tell two
sites apart, and a member has only the one.

### Hovering the name shows its buttons

The external-link button and the chevron appear only while the pointer is on
that block (Tyler, 16 Nov 2026: "make both icon appear only hover and make it
appear over the text and logo"). The external-link button opens the site in a
new tab. It is for the question an admin asks all day, which is what this
looks like to somebody who is not signed in, and it saves retyping the address
or going through the switcher menu.

- **They sit on top of the end of the name**, not beside it, so the name and
  address use the whole width the rest of the time. The left menu's own colour
  behind them hides the letters they cover.
- **Hidden, they ignore the pointer**, so a click on the end of the name still
  goes home.
- **A keyboard reaches them**, because focus reveals them the same way hover
  does. They also stay up while the site list is open.
- **On a phone they are simply always drawn beside the name**, since a touch
  screen has no hover and a button nobody can reveal is a button nobody has.
- **The external-link button carries no tooltip.** Tyler's instruction on 5
  Oct 2026. The button only appears once the pointer is already on the block, so a label arriving a beat
  later repeats what the icon has just said. It keeps its `aria-label`, because
  a screen reader never sees the icon. Since 30 Dec 2026 no button has a tooltip
  that only repeats its name.
- **It goes to the active site's own address**, the same rule the switcher
  menu's Open buttons use: a workspace's real domain only from a deployment,
  `name.localhost:3002` on a developer's machine, and the deployment's own front
  page where there is no workspace to ask about. `workspace-switcher.tsx` holds
  that rule once and both buttons read it. Opening the real domain from
  localhost showed somebody the live site when they had asked to see their own
  edits.

The header used to render nothing at all for a member. The workspace list is
the sites a person may switch to, a member owns none, so their list arrived
empty and there was nothing to name. The name and logo now come from the shell
config instead of from that list, and the config answers for everybody — see
below. With no site on the deployment at all, the header is drawn as nothing
rather than as an empty box.

## Whose settings a page is drawn with

Everything a site decides about itself is saved on its workspace row: the
content gutter and card borders from Admin → Styling, the name, the logo.

**The site being looked at decides, not who owns a site.** `readShellSettings`
asks for the workspace the person is IN first, so an admin who picked Beta in
the switcher while sitting on Alpha's domain gets Beta. A member is in no
workspace, so it falls back to the workspace this REQUEST belongs to, which is
the same row the admin edits.

Without that fallback a member was handed the built-in defaults, and the same
page was spaced two different ways depending on who opened it: a gutter saved
at 6px drew at 6px for an admin and 14px for a member, and the site's logo and
name were missing from their sidebar entirely.

## The sidebar width belongs to the person

**How wide somebody likes their sidebar is saved on them, in
`users.sidebar_width`, not on the site.** Dragging the rail writes that one
column and nothing else. Null means they have never dragged it, and they get
218px.

It used to be saved in the workspace's settings, which made it one width for
everybody in that workspace. On an app that is one site everybody is in the
same one, so a member dragging their rail resized the admin's. Moving it onto
the person also removes the question of who is allowed to write it: the save is
open to any signed-in person because the only row it can touch is their own.

The admin's full Settings save no longer carries a width at all, and the old
workspace copy is left in the jsonb unread. Nobody's sidebar changed width in
the move: the migration started each person on the width their workspace was
saving for them.

Navigation comes from the shell catalog plus app options. The server removes
items the current role may not see, then the browser applies saved labels, order,
groups, and visibility. Route loaders and server functions still enforce access.
Navigation is a way to find permitted work, not the permission itself.

A spacer among a link's child links sections off a group (Tyler, 29 Dec 2026:
'Add the "|" in light gray as a divider spacer as default but I want to be able
to change it to empty or to a dot'):

- **In the header's top left** it is a small upright light grey line, a light
  grey dot, or only a gap.
- **In the left menu's nested links, and in the header's dropdowns**, the links
  sit under each other, so the line lies flat between them. It is as long as
  the header's line is tall, 14px (Tyler, 29 Dec 2026: "make it the same length
  as the top left divider").
- **Top left max items counts links only.** The row always ends on a link, so a
  spacer never sits against the three-dot button.
- **Breadcrumb and Shortcuts have no spacers.** A link holding only spacers is
  drawn as a link with no child links.
- **It is saved as a child link** with a blank name and address and a `spacer`
  of `line`, `dot` or `empty`.

The link for the current page carries `aria-current="page"` in the sidebar and
the top bar. A parent section can stay highlighted while one of its children is
current, but both links never claim the page. The child carries the current-page
state while it is visible. The parent carries it when the group or the whole
sidebar is collapsed.

Every signed-in page starts with one visually hidden level-one heading. The
shell uses the current navigation label, including a saved custom label. A
fixed route title covers pages that are not in the saved navigation. Cards,
tables, and dashboard panels then start at level two. A dialog title is level
two, so cards inside account dialogs use level three.

## The top left of the header

The top left shows one of three things, picked in "Top left shows". Admins and
members each have their own choice. Tyler, 13 Oct 2026: admins and members get
separate choices.

- **Left menu links** is the default, and what every install showed before the
  choice existed. It is the active sidebar section's link and its children.
  The one marked is the closest link the page is under, so a page with no link
  of its own, such as one project, keeps Projects marked.
- **Breadcrumb** shows where you are, built from the sidebar: the sidebar link
  you are under, then its child link, then the record's name on a page that
  shows one record (for example Automations › Welcome email). Every step but
  the last is a link. A page outside the sidebar shows its own name alone. On
  a phone a trail of three or more keeps the first and last steps and folds
  the middle into a "…" menu.
- **Shortcuts** shows one list of links an admin builds, in the same order on
  every page. Tyler, 13 Oct 2026: the admin builds one list, members do not
  build their own. A member never sees a shortcut to an admin page, and the
  server leaves those out of the member's copy of the list. The link for the
  page you are on is highlighted the way Left menu links highlights it. When
  nothing in the list is left to show this person, the top left falls back to
  Left menu links rather than an empty bar.

The record's name comes from the page's loader. A page that shows one record
returns its name as `recordTitle` alongside its data, and the shell reads it
off the same route match the page draws from. The header and the page
therefore change in the same frame, including between two records on one
address (the page builder opens Home and About inside Admin's Pages section,
`/admin/dashboard?tab=pages&edit=…`; `/admin/pages/edit?path=…` forwards there).
While the next page is still loading, the old page's name is not used. The
page editor, automation, automation template, newsletter and system email
pages return a name today. A page that does not ends on its route's known
title, or on the sidebar step.

Top left max items applies to Left menu links and Shortcuts, for admins and
members alike. Links beyond the saved limit appear in the vertical three-dot
menu without changing their order. Show all removes that overflow limit. The
vertical three-dot menu uses the same outlined light-gray button as the other
header controls, so it remains visible as a control beside the links.

An app can replace the top left with its own component
(`header.leftContent` in its options, read by `appHeaderLeftContentForRole`).
That component wins over all three choices. While it loads, and whenever it
draws its `fallback`, the top left shows whatever the choice says.

The code: `getTopLeftContent` in `src/components/shell/shell-layout.tsx`
picks by role, `src/lib/nav/header-breadcrumb.ts` builds the trail,
`sticky-header-breadcrumb.tsx` draws it, and `shortcutsForRole` in
`src/lib/custom-shell.tsx` decides which shortcuts a person sees.

## Responsive behavior

Responsive navigation has two modes:

- On a wide screen, the sidebar can stay open and its width persists. A save
  queue prevents a slow earlier request from overwriting the latest drag.
- On a narrow screen, navigation opens as an overlay and closes after a route
  change. The main page remains the scroll owner.

Public pages use a separate signed-out frame with their own header, footer,
navigation, and sign-in actions. Internal public links use router navigation.
External links remain normal document navigation. The header search uses the
same clearable field as signed-in lists and submits its current `q` value to the
public search page. The header is a blurred translucent bar, the phone menu
opens as a panel inside the page rather than as a floating list, and the footer
follows the site's content alignment. [Public pages, search, and
SEO](../content/public-pages-search-and-seo.md) describes that look in full.

**A page being left behind keeps its own layout until its replacement
arrives.** The router moves to the new address the moment a link is clicked,
while the page on screen stays put for as long as the next one takes to load.
Anything that decides how the current page is drawn reads
`usePaintedPathname()` rather than `useLocation()`, or the page on screen
redraws itself as the page arriving. Tyler saw that on 27 Sep 2026: clicking
from the public front page into the admin centred the hero for about half a
second, because the public frame asked whether `/admin/dashboard` was a
marketing page while the front page was still on the screen.

An error that escapes a route's own handling uses a smaller public frame rather
than the signed-in shell. The fallback shows the root logo and app name, applies
the public canvas and fixed light or dark choice, and offers retry and front-page
actions. The fallback avoids page loaders and the full public frame so it can
still render when those dependencies caused the crash. Missing branding falls
back to the default app name and normal theme tokens.

Settings pages use the document's vertical scroll instead of adding another
scrolling panel inside it. Long settings therefore show one scrollbar at the
edge of the window while the shared page gutter still owns their spacing.

## Shared state

The shell owns shared state for:

- Refreshing feedback and notifications after an action changes them.
- Watching session policy while a signed-in page is open.
- Watching automation pause and maintenance state.

The repo's `docs/shell/user-interface.md` holds the shared layout and component
rules. The `Ui-standards` skill is the authority before changing anything drawn
on screen.
