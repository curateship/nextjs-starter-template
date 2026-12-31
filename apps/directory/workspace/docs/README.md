# Directory docs

This folder belongs to the Directory app. The app lived in `apps/cms` under the
package name `cms` until 23 Oct 2026, when Tyler renamed it `directory`. The
older directory app moved to `apps/directory-old` on port 3011. This app keeps
port 3015, and its local database is still named `cms` so no data moved.

Nothing in this folder comes from Custom Shell, so nothing in it ever conflicts when the shell is merged in. Everything true of
every app built on the shell is in the repo's `docs/shell/` instead.

## What is in this folder

- `launch.md` — where the live site runs (server1, eatdrinktoronto.com, admin
  at directory.barelycompany.com), every live value, and the release record.
- `listings-dashboard.md` — the one three-panel Listings dashboard: its rows
  (Listings, Categories, Types, Custom fields and Outreach), the six tabs of
  Listings' header and the ⋮ where they are dragged into order, the featured
  plans in the left page's ⋮, the left page and its blocks, the open listing's
  lines,
  how a map pin fills in from the street address, the
  right-click and Select menus, records that save themselves, and where the
  old Listings pages' addresses go.
- `listing-types.md` — a listing's Type, such as Restaurant or Dentist: the
  Types row where a site makes its own list, giving one listing or many a type,
  and what deleting a type does.
- `shell-integration.md` — shell updates, storage settings, CMS extensions, site branding
  and the database and worker commands needed after an update.
- `directory-saves-featured-outreach.md` — saved collections, featured
  placement, owner card status, and the outreach that goes with them.
- `featured-spot-in-one-category.md` — the cheaper featured plan that sells the
  top of one category page, its spot limit, and how the last spot is held when
  two people buy at once.
- `featured-spot-that-renews-monthly.md` — the featured plan that charges
  every month until the owner cancels: renewals, the three days a declined
  card gets, the owner's Cancel renewal, and how Stripe tells Directory.
- `submission-review-email.md` — what an admin is told after approving or
  rejecting a submission, and why a failed email never undoes the decision.
- `submission-duplicate-warning.md` — the "already listed" warning on a
  submission, what counts as a match, and rejecting with a pointer to the
  existing listing's claim form.
- `embeddable-listing-badge.md` — the badge a listing owner can put on another
  website, and the setting that allows it.
- `who-may-frame-cms.md` — CMS refuses other sites' frames, except Personal
  on this Mac in development and the listing badge everywhere.
- `directory-radius.md` — when the directory distance picker becomes usable
  and how to check location-dependent filtering.
- `listing-view-counts.md` — where a listing's view figures come from and what
  each column counts.
- `public-forms.md`: how the public forms behave alike: the spinner on
  Send, a box's message drawn in the gap under it, the caps, windows that
  start empty, and what to do when a claim's email was lost.
- `missing-pages.md`: what a wrong address under Events, Jobs, Deals, Real
  estate or the Directory says, and where a page's browser tab gets the name
  after the dot.
- `junk-emails.md`: the error-tracking, placeholder and image-name emails the
  import brought in, the rule that hides them, and the one-off command that
  takes them out of the saved listings (owed on live).
- `directory-page-layout.md` — how the browse page, a category page and a
  listing are laid out, which card in Settings → Directory holds each page's
  settings, the search band and the Filters panel above the listings,
  the site's own fields as filters, the Open now chip and the clock it reads, what ticking two boxes means, what a
  day with two services stores, where neighbourhood labels come from, and how the "Also nearby" row
  at the foot of a listing page is filled.
- `site-links.md` — where a site's links in pages and emails point: its own
  domain on the live server, its local copy while the app runs on this
  computer.
- `readers-choice-vote.md` — the readers' choice awards: Tyler's rules for them,
  the Awards page and an award's page, voting by email link, what stops
  stuffing, the Awards row on the Listings dashboard, the owner's "Vote for us"
  link, QR poster and emails, and the Winner and Finalist badges.
- `import-eatdrinktoronto.md` — the one-off command that copies one old
  Directory site into one CMS site, and the second command that loads the
  fields it left behind.
- `sitemap-files.md` — the numbered sitemap files a site's listings, events,
  jobs, posts, properties and people come in, and what happens at the edges of them.
- `listing-problem-reports.md` — the "Report a problem" link on a listing, what
  stops it being used for spam, and the admin queue that listing and event
  reports land in.
- `directory-automations.md` — the directory triggers on the automation canvas,
  the "Email about the listing" and "Write newsletter draft" steps, the details each run carries,
  and why each one starts a flow only once and only on its own site.
- `message-the-owner.md` — the "Message the owner" form on a listing with an
  approved owner, the two emails it sends, what the site keeps for 30 days, and
  what stops it being used for spam.
- `public-image-sizes.md` — the smaller copies each public picture is offered
  in, which pictures load at once and which wait for a scroll.
- `recently-viewed-listings.md` — the "Recently viewed" row on the browse page
  and listing pages, what the browser keeps, and why its cards are always
  fresh.
- `directory-search-suggestions.md` — the listings and categories the public
  search box offers as a visitor types, its keyboard, and how often it asks the
  server.
- `home-page-rows.md` — the fourteen kinds of row this app adds to the shell's front
  page builder, and the rules that hold for every one of them.
- `image-fields.md` — what happens when an image field is clicked, why the
  picker opens as a window inside an editing window, and the words a screen
  reader hears for each public photo.
- `posts.md`: Tyler's rules for posts, what a post is, listing cards in a post,
  featured posts, how views are counted across a rename, and where posts appear
  once published.
- `posts-dashboard.md`: Admin → Posts as one three-panel dashboard: its Overview,
  Posts, Series, Kinds, Post templates and Custom fields rows, the four stages,
  how a change to a published post waits for Update, the blocks a post can
  hold, and which posts need work.
- `post-pages.md`: what readers see: the Posts page and its settings, a post's
  page with its extras, the kind and series pages, the card, More to read, a
  shared link's picture, and the newsletter sign-up box.
- `festivals.md` — one page for many events: making a festival, the three ways
  an event joins one, the Festivals page, its one line on the Events page, the
  calendar file, and Tyler's rules for all of it.
- `events-dashboard.md` — Admin → Events as one three-panel dashboard: its
  Overview, Events, Festivals, Sign-ups, Featured events and Custom fields rows, the
  left page and its blocks, and the event record that saves itself.
- `events.md` — each site's events: writing them, the Events page's list and
  month and its category, date and distance filters, featured events, the site's time zone and why times are stored as a day and a clock
  time, when an event counts as over, the event page, where events appear in
  search, the sitemap and the feed, Google's event markup, the share card,
  adding events to a calendar or subscribing to them, duplicating an event,
  private events, the Suggest an event form with its review queue,
  listing owners adding events from My listings, the Draft events
  automation step that reads a page and drafts the events on it,
  reporting a problem on an event, free sign-ups with a seat limit, the
  waiting list that offers a freed seat to the front of the queue by email,
  the site's own event fields like "Age limit", cancelled and postponed
  events and the emails they send, and the view counts on Admin → Events and
  on an owner's own events.
- `newsletters.md`: a newsletter written from the site's own content: Tyler's rules,
  what it shares with the CRM, what a site needs before a first send, and what
  Canada's anti-spam law asks.
- `newsletters-dashboard.md`: Admin → Newsletters: a draft and what To check
  lists, Needs you, Subscribers, the right-click choices and the settings.
- `newsletter-templates-and-blocks.md`: templates, every block and its settings, and
  how the next content type gets a block.
- `newsletter-drafts-and-the-ai.md`: which places go in a draft, what the AI does,
  what happens when it can't answer, and what it costs.
- `people.md`: people listed on a site, such as dentists and restaurant owners:
  Tyler's rules for them, what a person holds, publishing, leaving the lists,
  and what deleting, merging and copying do to them.
- `people-dashboard.md`: Admin → People as one three-panel dashboard: its tabs,
  Roles, the open person, and how each thing that waits is answered.
- `people-pages.md`: what visitors see: the People page, a role's page, one
  person's page, and every other page people show on.
- `people-claims.md`: "Is this you?", changing your own page, Suggest a person,
  invitations, messages, featured people and the badge.
- `city-tracker.md`: what is opening, open, being built and closed in a site's
  city: Tyler's rules, statuses, rough dates, stages and the timeline.
- `city-tracker-dashboard.md`: Admin → City tracker: what waits, tips, and closing
  a listing into it.
- `city-tracker-pages.md`: what visitors see: the City tracker page, the status,
  kind, month, year and neighbourhood pages, Send a tip, and every other page
  places show on.
- `jobs.md`: each site's jobs: Tyler's rules for them, pay and the switch that
  requires it, how a job opens and closes, owners posting jobs from My
  listings, applying with no account, how a résumé stays private, the 90 days
  an application is kept, where jobs appear, and what Google and Ontario ask.
- `jobs-dashboard.md`: Admin → Jobs as one three-panel dashboard: its Overview,
  Jobs, Applications, Kinds and Custom fields rows, the left page and its
  blocks, and the job record that saves itself.
- `real-estate.md`: each site's properties for sale and for rent: Tyler's
  rules for them, what a property holds, a rental's extra answers, a building
  with units, the price that must always show, how a property goes up and
  ends, sold and rented, the reminder with its Keep it up link, and where
  properties appear.
- `real-estate-finding.md`: how a visitor finds a property: the search box,
  the Filters panel, Sort by, the New tag, the map, neighbourhood pages, Hide
  the exact address, search, the sitemap, the feed, a listing's box, Recently
  sold and rented, Typical prices by area, and a shared link's picture.
- `real-estate-property-page.md`: what sits on a property's page: what's
  nearby, similar properties, Recently viewed, the monthly payment estimate
  and its rate in Settings, the Compare tick with its page, price drops worked
  out by the site, and Report a problem with the two reasons Needs you shows
  at once.
- `real-estate-enquiries.md`: what a visitor sends about a property: Ask
  about this property, My enquiries, open houses with their calendar and the
  weekend chip, viewing times with booking and the cancel link, Apply to rent
  with locked files, the stages, views, and the 90 and 30 days they are kept.
- `real-estate-saves-and-alerts.md`: saving a property into the visitor's
  own lists, "Email me new ones" on the Real estate page, the emails about a
  saved property, the one real estate email a day, the Real estate emails
  card on the Saved page, and the stop link.
- `real-estate-featured.md`: featured properties: the admin's free switch,
  a plan an agent pays for, the top of one neighbourhood, the Featured
  properties row, and why a spot ends.
- `real-estate-posting.md`: who posts properties and what they pay: the
  Settings card, an agent's properties on My listings with what Ontario asks,
  the Post a property form, the confirm link, the private link, approving and
  paying, the unpaid return, the emails, and the invitation to post
  properties.
- `real-estate-dashboard.md`: Admin → Real estate as one three-panel
  dashboard: its Overview, Properties, Enquiries, Viewings, Rental
  applications, Featured properties, Kinds and Custom fields rows, the left
  page and its blocks, the property record that saves itself, and why the list
  is read again before the open property moves.
- `closed-listings.md` — marking a listing permanently closed: what its page
  keeps and hides, the lists it leaves, why it stays in the sitemap, and how
  closing ends a featured spot with no refund.
- `changing-many-records.md` — the Change button beside Delete on Listings,
  Events, Posts, Promotions and People: which actions each screen offers and
  why, what "add" and "replace" do to a record's categories, how a part-done
  batch is counted and reported, and why featuring a listing is not among them.
- `old-addresses.md` — why a renamed listing, event, post, deal, person or category still opens
  at its old address: the permanent forward, one hop, reuse, and what deleting
  does to it.
- `the-root-address.md` — what `/` is on a site's address and on the
  deployment's own, and why "no page" never means "send them to sign in".
- `record-windows.md` — what the listing, event, post and deal windows share:
  the link to the public page, the categories combobox, the listing picker, the
  square cover image, and why a weekday's opening hours are one stretch and no
  longer two.
- `promotions.md` — each site's deals: writing them in Admin → Promotions,
  the Deals page with its band, its search, its "when" chips and its Cuisine
  and Neighbourhood buttons, each deal's page, deal types and headlines, the times
  of day a deal runs and how "On now" is worked out, the rules Tyler set, how
  the site's time zone decides when a deal is over, the deal marker and
  "Deals only" on the directory's map, claiming a deal and using the code at
  the counter, the Show code button and the views and taps the owner and
  admin see, following a listing for an email about its new deals, featured
  deals (the admin's free switch and the owner's paid spot that ends with the
  deal), and the one filter every public read goes through.

## Adding a doc

One file per subject, named after the subject, plus its line above in the same
turn as the code. Write it the way `.agents/skills/unslop/SKILL.md` says.
- `duplicate-listings.md` — the Duplicates row: which two listings count as
  the same place and why the rule needs the same street address, Not a
  duplicate, and everything a merge moves, refuses and forwards.
- `needs-work.md` — the Needs work row: the four gaps a published listing can
  have, filling them in place, and the two gaps an owner sees on My listings.
- `owner-opening-hours.md` — the Opening hours box on My listings: what an
  owner sends, the day that is refused for missing a time, what the server
  cleans, and the two weeks the admin reads before approving.
- `where-my-listing-ranks.md` — the line on My listings that says where an
  owner's listing stands in its category over 30 days, and why only the top
  ten say anything.
- [No success toasts](no-success-toasts.md): nothing pops up when something works, and errors and part-done work still say so.
