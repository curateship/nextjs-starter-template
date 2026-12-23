# Public pages, search, and SEO

Custom Shell combines two types of public page:

- A coded page is a route with a nearby `*.page.ts` declaration. The declaration
  gives the page its public address, label, source, and visibility rules. The
  registry rejects duplicate or invalid addresses when the app starts.
- A page an admin added lives in the active workspace's database, as a row with
  its name, its address and its search settings. What is on it is blocks, like
  the front page's, and the Pages dashboard's first tab is where both are built.
  The words on such a page are a rich text block, which is a tree of named nodes
  rather than saved HTML.

A page can be visible to everyone, limited to signed-in members, or turned off.
A page is visible to everyone until an admin changes it. The one exception is a
coded page whose declaration says `startsOff`: it is turned off on a site until
an admin turns it on. No page the shell ships says so. The repo's
`docs/shell/shell-and-apps.md`, under "A page that starts switched off", says
how an app uses it and what is saved.

## Public frame and navigation

Signed-out pages share the public header and footer. Settings control the links,
footer wording, branding, and page-level overrides. Public links use the app
router when the destination belongs to this site, so moving around the public
site does not reload the whole application.

The missing-page screen can refresh the visited domain's public menu links and
search visibility through `loadPublicNotFoundDiscovery`. That endpoint is
intentionally available without a session and appears in the shell guard
test's public-endpoint list.

### What the header and footer look like

The public header and footer are the directory app's, copied across. They live
in `src/components/shell/public-navigation.tsx` and
`src/components/shell/public-footer.tsx`, and
`src/components/shell/public-page-frame.tsx` owns only what sits between them.

The header is a translucent bar with the page blurred behind it, so content
scrolling under it stays faintly visible instead of vanishing behind a solid
block. The branding is on the left, the menu words next to it, and the account
actions on the right. Menu words are full-contrast text spaced 32px apart that
dim on hover, rather than looking like buttons. A dropdown group opens as a
panel under its own word, with a chevron that turns over while it is open. The
bar is 1152px wide by default and follows the Page width setting.

The logo, the page content and the footer links all start at the same distance
from the window edge. `public-page-frame.tsx` sets the left and right padding
on `<main>` and hands the same number to the header and the footer, which never
choose one of their own. Until 25 September 2026 both of them carried 24px
inside their own 1152px box while the content column carried none, so on any
window wider than 1184px the logo and the footer links sat 24px further in than
the heading and the cards between them. Moving Content spacing in Settings →
Styling now moves all three edges together, and setting it to zero puts all
three flat against the window.

The desktop menu appears at 1024px and wider. Below that the menu button takes
over. The two menu icons are stacked and both drawn: pressing the button spins
the bars out as the cross spins in, rather than swapping one picture for
another. The menu opens as a rounded bordered panel directly under the bar,
inside the page, pushing the content down. It is not a floating list, so it
never covers what the visitor was reading, and it closes when a link inside it
is chosen or the page changes.

The header carries the account actions, set in Public > Navigation > User
panel. A signed-out visitor sees the Sign in and Register buttons on desktop,
each with its saved name, address, icon and style. On a phone, the ones set to
Show on phones sit behind one round account button, so they never squeeze the
logo. When neither is set to show on phones, the round button is not drawn. A
button whose address is empty is hidden everywhere. A signed-in visitor sees
their photo, and its menu holds their name and email, then the saved
signed-in links in their saved order, then Dashboard, Admin for an admin, and
Log out. Logging out from here reloads the site as a signed-out visitor,
because the session cookie the whole client was built around has just gone. The
session is read in the browser, so the account slot stays empty until that
answer arrives. Drawing the signed-out buttons first would flash them on every
page load for someone who is already signed in.

The phone menu closes when a link inside it is chosen, when the visitor presses
anywhere outside the header, and when the page changes under it through Back or
Forward.

The footer puts the branding centred at the top, the footer links centred in
one wrapping row, the social accounts under those, and the copyright line last.
It keeps 80px of space above it so it reads as the end of the page. The footer
appears on every signed-out page now, including one with nothing set, because
the branding alone is worth showing.

The copyright line is `src/lib/pages/public-footer-copyright.ts`, and it
understands `{year}` and `{site}`. `{year}` becomes the
current year and `{site}` becomes the app name, so a line written once never
goes stale. A line left blank reads "© 2026 Custom Shell. All rights reserved."
with the real year and app name. A saved line that starts with a year and names
no token still has that year brought forward.

Social accounts have their drawing ready for Twitter, LinkedIn, Facebook,
Instagram, Threads, YouTube, TikTok, GitHub, Medium and Substack, and a generic
globe for anything else. Nothing saves them yet, so the row draws nothing until
Public > Footer gains a field for them.

### Breadcrumbs

A breadcrumb trail is the short line under the header that reads "Home /
Pricing". It tells a visitor who arrived on a deep page from a search result
where that page sits, and it gives search engines the same answer in a form
they can read.

The trail is switched on per kind of page in Public > Navigation > Breadcrumbs,
and every kind starts switched off. There are three kinds: written pages, the
search page, and the pricing page. Switching written pages on changes written
pages only, and the other two stay as they were.

The trail is always two levels: the front page, then the page the visitor is
on. The shell's public pages sit flat under the front page, so a deeper trail
would be invented rather than real.

Four pages never show a trail, whatever the switches say.

- The front page, because the trail would name the page the visitor is already
  on and nothing else.
- The sign-in, password and email-confirmation pages, because they are steps in
  a job rather than places in the site.
- The missing-page screen, because a dead address is not a place in the site.
- Any address whose page has no title, which is how a written page that has been
  removed behaves.

The last step names the page: the registry name for the search and pricing
pages, and the admin's own page title for a written page. It is deliberately the
page title rather than the browser title, which carries the site name and the
SEO wording after it. The first step is whatever the front page is called in its
declaration, so renaming the front page renames the trail's first word.

`src/lib/pages/public-breadcrumbs.ts` holds the settings and builds the trail,
`src/lib/hooks/use-public-breadcrumb-trail.ts` works out which trail this page
gets, `src/components/shell/public-breadcrumbs.tsx` draws it, and
`src/components/shell/public-page-frame.tsx` puts it above the page content. The
trail follows the Content alignment setting. A long page title wraps onto more
lines, breaking mid-word if it has to, so no title can push the page sideways
on a phone. A 103-character title takes three lines at 390px wide and the page
still does not scroll sideways.

Public > Navigation also controls the full header's layout across the app. The
header can scroll with the page or stay at the top, and its desktop menu can sit
in the normal header flow or in the exact centre of the page. Logo sizes are
fixed at 32px, 48px, or 64px high. The header's contents follow the page width
until Navigation width gives them their own, or Full width spreads them across
the window. Space after the logo is empty space between the logo and the first
menu word, 0 to 400 pixels, which is how the menu is moved along the bar. Glass
blur effect picks how strongly the header blurs the page scrolling under it. Phone navigation remains behind the menu button for both
positions. The header still shows the logo, site name, search,
and colour-mode choice when no menu or footer has been added. Empty navigation
adds no empty menu control.

Search is a built-in item in Public > Navigation. Dragging the Search chip
among the link chips sets the desktop header order. On phones the same position
becomes a Search entry in the menu because the full input would not fit there.
The Search chip's Visible checkbox hides both versions without removing the
chip or its saved position. Switching off the public search page also hides the
item from the public header and keeps its position for later.

Public menu links can stay in the header as individual links or sit inside a
named dropdown group such as Product or Resources. A group opens on click on
desktop and supports the usual keyboard controls, including Enter, arrow keys,
Escape, and moving focus through its links. The phone menu shows the group name
as a heading with its links beneath it. Groups stop at one level, so a group
cannot contain another group. The same address checks used by direct menu links
remove unsafe addresses inside groups too.

The public menu has no menu-specific link limit. The old 20-link limit existed
because every link occupied the flat header, which groups no longer require.
Menus saved before dropdown groups continue to render as the same flat list.
The missing-page screen flattens group links into its existing discovery list,
so a page does not disappear there just because its menu link moved into a
group.

A one-site app has one app-wide public menu and footer, so switching workspaces
in the admin area does not change the public site. A deployment with workspace
domains reads the menu and footer from the workspace named by the domain. Page
visibility still follows the workspace that owns the public content.

The root page load also puts the app-wide browser icons in the document head.
Public pages and signed-in pages therefore use the same icons: the admin's one
uploaded logo, the dark-mode twin the app made from it, and the generated sizes
of each. Only the version named by the Browser tab icon setting is linked, with
no colour-scheme query, so every browser shows the same mark. With no saved logo
the document adds no custom icon links, which keeps the app's built-in browser
behavior.

Apps that enable `workspaces.siteBranding` can override those images per public
domain. Custom Shell leaves that option unset and continues using app-wide
branding. The shared contract and site-settings fields are documented in the
repo's `docs/shell/shell-and-apps.md`.

Every public page also gets its sharing title and description in the first HTML
response. Coded pages use the summary in their page declaration. Written pages
use their title and the app-wide fallback description. This covers the front
page, pricing, search, written pages, sign-in and registration pages, password
recovery, the missing-page screen, and maintenance mode.

Public > Social can add one app-wide share image, choose a small or large X card,
and name the site's X account. The account is stored without its leading `@`.
Clearing the image still leaves title and description tags, and clearing the
account removes its tag. The image must belong to the admin's media library.
Selecting a replacement gives the public image URL a new version so social
preview caches see a different address.

Settings under Public > Styling control the site's brand colour, corner rounding
from 0 to 24px, font, colour mode, canvas colour, content width, content
alignment, vertical spacing, background pattern, button treatment, and the
header and footer divider lines. The system face, Inter, serif, and mono are
available. Inter comes from the app; the other choices use fonts already on the
visitor's device. Public pages never fetch a font from another site. Frame,
font, and corner choices are app-wide. Apps with public workspace domains keep
a brand colour per site. An app without
those domains uses one brand colour for its public frontend.

An admin can also upload one WOFF2 font under Public > Styling. The first page
response preloads the font and declares it before the browser paints. The
browser requests `/public-font.woff2` from the same site rather than
contacting the object store or a font service. The address includes the upload
version, so a replacement gets a fresh browser cache entry. If the file cannot
load, the saved built-in font remains the CSS fallback.

The app-wide colour mode follows the visitor's device by default. In that mode,
the public header or top-right corner offers Light, Dark, and System choices and
remembers the visitor's choice in the browser. An admin can instead pin the
public site to light or dark, which hides the visitor menu. The server puts the
pinned class in the page head before styles load, so a hard reload does not
briefly paint the other mode. Public settings never override a signed-in
person's own mode.

The public frame reads each coded page's layout declaration. The front page,
pricing, and search use the full shared width from the top. Auth pages use the
card layout, and written pages stay cards until
their own per-page layout choice is added. Main content is centred by default
in both layouts. The app-wide content alignment can move it left or right.

The root page load starts with the app's default public theme, then adds the
saved app-wide values and the brand colour for the domain being visited. An app
that supplies no default starts with Custom Shell's built-in look. The server
writes the resolved values into the first HTML response, before the browser
paints or React starts. Missing saved fields keep the app default. The resolver
checks saved values and app defaults before they reach the page. Saved manual
shades replace only matching app shades, and sending a shade back to automatic
removes that inherited manual value. The brand colour writes the shell's
primary and focus-ring variables. The shell derives the public button hover,
selection tint, readable button text, and dark-mode brand from the same colour
before the first paint. Public styling settings never change the signed-in app,
which keeps its own Styling settings.

Public search reads visible written pages and any search results supplied by the
app. It performs simple text matching and returns at most 40 results. Search
must apply the same visibility rule as opening the result.

On the Search page the whole result card opens the result, not only its
title. The title is still the one link, stretched over the card, so Tab
stops once per result and a middle click opens a new tab. The browser tab
names the word searched ("pasta · Search", cut at 60 characters), so two
search tabs can be told apart, and a search that finds nothing repeats the
word: Nothing matches "pasta". Try a different word or phrase.

Public SEO settings hold a home-page title, a home-page description, title and
description templates for written pages, a default description for pages
without one, and a default share image. A written-page template accepts
`{{page_title}}` and `{{site_title}}`. The server replaces those codes with the
current page and site names, removes HTML and extra whitespace, and trims a
leading or trailing `|`, `-`, or `:` when one code is empty. A written page's
own SEO value takes priority when per-page SEO supplies one. Empty templates
preserve the former browser and social titles.

The two home fields apply only at `/`. Other pages keep their own description
when they have one and use the site default only when they do not. Empty
settings preserve the former browser title and description. The default share
image is the same app-wide image used by Open Graph and X preview tags, and the
server changes its address when an admin replaces it so cached previews can
refresh.

### Keeping one page out of search

A written page has two search-engine settings of its own, in the Search engines
card at the bottom of the page window. Neither is a lock. Both are instructions
handed to Google about one address, and the page still opens for anyone holding
the link.

**Hide from search engines** puts `noindex` in the page's head and takes the
page out of `sitemap.xml`. It is for a page that should exist without being
found: a thank-you page after a form, a campaign landing page, a half-public
draft. Hiding the page from *people* is the visibility setting on the Pages
list, which is a different switch and says so. Switching the setting back off
puts the page back in the sitemap.

The site's own search at `/search` still finds a hidden page, on purpose. The
setting is about Google, not about the site, and a thank-you page that people
inside the site cannot look up is a different request.

**Canonical address** names the address that counts when the same words answer
on more than one address, so the site does not compete with itself in search
results. Left empty, which is how every page starts, the page emits no
canonical tag at all and counts as itself. The field takes either an address on
this site, like `/about`, or a full one, like `https://example.com/about`. An
address on this site is stored as a path and turned into a full address on the
domain the visitor actually used, so a deployment answering on several domains
never points one site's canonical tag at another's.

Anything that is neither of those two forms is refused when the window is
saved, with the reason shown in the error toast and the field marked, rather
than being stored and quietly dropped. `javascript:` addresses, protocol
relative `//example.com`, and an address carrying a username and password are
all refused. A stored value is cleaned again on its way out of the database, so
a row edited straight in SQL cannot reach a canonical tag either.

`src/lib/pages/page-indexing.ts` holds both rules. The columns are
`hidden_from_search` and `canonical_url` on `written_pages`, the tags are drawn
by the catch-all route in `src/routes/$.tsx`, and the sitemap skips hidden
pages in `listWrittenPageSitemapEntries`.

Coded pages have neither setting. An admin cannot create their addresses
freely, so the problem both settings solve does not arise there.

Every real public page also includes one JSON-LD structured-data script in its
first HTML response. The script holds one `Organization` record with the
current site name and visited site address, plus one `WebPage` record with the
resolved browser title, public address, and description. When a page shows a
breadcrumb trail, the same script also holds a `BreadcrumbList` record built
from that same trail, so the trail a visitor reads and the trail a search engine
reads cannot say two different things. A page with no trail publishes no
`BreadcrumbList`. The same path covers
the front page, coded pages, and written pages, so their machine-readable text
cannot drift from their visible search metadata. Signed-in screens, unknown
domains, and missing pages do not claim to be public web pages. Empty optional
organization fields are left out. The emitter already accepts a logo and
social profile addresses for Technical SEO to supply later.

The missing-page card includes the public search field while Search is
available and lists the site's saved main-menu links in their saved order. A
search moves to `/search` with the entered words. Switching Search off removes
both the header search and the missing-page search. With no saved menu, the
missing-page card adds no empty navigation section.

Dots and grid patterns are drawn in CSS over the public canvas in light and
dark mode. The public theme limits their opacity to 20%. None and 0% add no
pattern image, so the canvas matches an unpatterned site. Public primary buttons
can use their normal solid fill or a brand-coloured outline. Public button
labels can display as written or in capitals. These rules are attached only to
signed-out documents, so signed-in buttons keep the platform styling.

Public > Pages holds the app-wide heading and body for the 404 and maintenance
pages. Both are plain text and show a preview while the admin types. Empty
fields preserve the built-in wording. The maintenance page reads this copy
from the root branding response, so it does not add another settings query
while the app is deliberately unavailable.

The signed-in action on the public front page opens Overview directly for an
admin and Home directly for a member. The action does not pass through the
configurable home redirect, because a stale home setting must not turn the
front page into a missing-page link.

Public > Pages can replace that built-in front page with up to six ordered
rows. A plain-text row shows its heading and optional introduction. A plans row
adds the app's current public plans beneath the same two fields. Full-width rows
use the configured public page width, while narrow rows stop at 768px and still
follow the site's content alignment. The first row owns the page's main
heading, and later rows use section headings.

A hero row is the page's opening block. Its heading is drawn large, in the
site's heading font, and its introduction sits under it at reading size. Under
those come a button, and a short line of proof with up to five stars beside it.
A chosen picture puts all of that in a left column and the picture in a right
one. Without a picture the words run across the page and stop at 768px so the
lines stay readable. On a screen narrower than 768px the columns stack and the
words come first, which is also the order they sit in the page source, so a
screen reader reads the heading before it reaches the picture.

The hero picture keeps its own shape. It fills the width of its column and is
as tall as that shape makes it, so a tall picture draws a tall column and a
wide one draws a short column. It used to sit in a fixed 16:9 box, which drew
anything that was not 16:9 small in the middle of that box with grey bars
either side of it. A 720 by 720 picture in a 556px column is now 556 by 556,
where before it was 313 by 313 inside a 556 by 313 grey box. Nothing is
cropped, so a picture is never cut to fit.

A hero button needs both its wording and its link, and a row saved with only
one of them keeps neither. The link has to start with `/`, `https://`,
`mailto:` or `tel:`, so a saved `javascript:` address never reaches a browser.
A link inside this app is drawn as the router's own link, so pressing it does
not reload the page.

Testimonials, FAQ, logo-strip, and screenshot rows add fixed marketing content
without allowing arbitrary page blocks. Testimonials hold a required quote and
name plus an optional role and picture. FAQ entries require a question and
answer. Logos require an image and accessible name, while screenshots require
an image and caption. Testimonial and screenshot rows hold up to six entries;
FAQ and logo rows hold up to twelve. Cards and images collapse into a readable
single column on phones.

An FAQ row draws three questions across on a wide screen, two on a tablet and
one on a phone, and numbers each card Q1, Q2 and so on. The number tells a
reader working down a column where they are, and lets one person point another
at a question without quoting it. The numbers come from the saved order, so
dragging the entries renumbers them.

## The footer

The footer is two blocks with a rule between them. The upper block carries the
logo and the app name, the site's own description under those, and the social
accounts as buttons with their name beside the mark. The lower block is one
line: the copyright, then the footer links beside it.

The description is the Default page description from Public > SEO, the same
sentence a search engine is given when a page has none of its own. Nothing new
to fill in, and an empty one draws no line at all rather than a gap.

The footer follows the site's content alignment, but it is handed that choice
as a prop rather than reading it from the page. It renders outside the public
content column, so the alignment classes that work inside the column have no
group to read out there.

The social accounts come from Public > Navigation, under the Public footer
card, and they draw in the order they are dragged into there. A site with none
draws no row at all. Each button opens in a new tab and carries
`rel="noopener noreferrer"`, because the address belongs to somebody else.

Rows are app-wide and render in the order saved by the drag editor. A saved row
without its required heading is dropped before it reaches the public page. An
incomplete content entry is dropped too, and a content row with no complete
entries does not render. If no usable rows remain, the former pricing front page
renders unchanged. An app that answers `/` through its catch-all or replaces
the landing page through app options still wins before the shell considers
these rows.

## Robots and sitemap

`robots.txt` and `sitemap.xml` come from the public page registry and the active
site configuration. The sitemap includes public pages, can split a large set
into chunks, and excludes member-only or disabled pages and any written page
hidden from search engines. `robots.txt` stays app-wide. There are no per-page
entries in it, because the `noindex` tag on the page does that job. The repo's
`docs/shell/public-files.md` holds the exact discovery and multi-site rules.

See [Public page load errors](public-page-load-errors.md) for the difference
between a missing page and a page whose data failed to load.
