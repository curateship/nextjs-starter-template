# Old addresses keep working

When a listing, event, festival, post, series of posts, kind of post, deal, job,
property, person, role, City tracker place or kind, or category changes its address, the old
address forwards to the new one. Somebody following last year's link to
`/directory/joes-diner` lands on `/directory/joes-kitchen`, not on the
page-not-found page.

The admin never types a rule. Changing the "Address part" in a record's window
and saving is the whole of it, and the field's tooltip says old links forward.

## The rules

- **Permanent.** The forward is a 301, so Google swaps the old address for the
  new one in its index instead of keeping both.
- **One hop.** Each old address points at the record's address today. Renaming
  `joes-diner` to `joes-kitchen` and then to `joes-pub` leaves two rows, both
  pointing at `joes-pub`.
- **No loops.** Renaming `joes-kitchen` back to `joes-diner` removes the
  `joes-diner` row. The record holds that address again.
- **Reuse wins.** A new record at an address an old one held ends that
  forward, so a new listing at `joes-diner` opens at `joes-diner`.
- **Deleting forgets.** Tyler's call on 17 Oct 2026: a deleted record's old
  addresses show the page-not-found page, the same as its own address. A
  listing's deals, jobs and properties are deleted with it, and so are theirs.
- **Only to a public page.** The forward happens only when a record with a
  public page sits at the new address: a published or closed listing, or a
  published event, festival, post, or deal, an open or closed job, an active or
  ended property, a person who is published or off the lists, a published City tracker place, or any role, kind or
  category, since every one of those has a page. An old address of a record now in
  draft shows the page-not-found page, like the draft's own address.
- **A published post's new address waits for Update**, so its forward starts
  then and not while somebody is typing (`posts-dashboard.md`). A series or kind
  forwards only while its page has a published post.
- **Per site and per kind.** Two sites can each have once had a `joes-diner`,
  and a listing and a deal can both have once been `joes-diner` without
  touching each other.
- **A category's page forwards, and nothing else about it does.** A link that
  carries a category after a `?`, such as `/deals?category=pizza`, is not
  forwarded. After a rename it shows the page without that filter.

## What it costs a page

Nothing, on a page that exists. Each of the fifteen public pages
(`/directory/<address>`, `/directory/category/<address>`, `/events/<address>`, `/festivals/<address>`, `/posts/<address>`,
`/posts/series/<address>`, `/posts/kind/<address>`, `/deals/<address>`, `/jobs/<address>`,
`/real-estate/<address>`, `/people/<address>`, `/people/role/<address>`, `/city-tracker/<address>`, `/city-tracker/kind/<address>`) reads its record as before. Only
when that read finds nothing does it ask where the address leads, in one indexed query, and then
either forwards or says what isn't there (`missing-pages.md`).

## Where it lives

- `drizzle/0129_cms_old_addresses.sql`: the `old_addresses` table, one row per
  site, kind and old address. `drizzle/0182_cms_category_old_addresses.sql`
  lets a row be a category's, and `drizzle/0183_cms_event_festivals.sql` a
  festival's. `drizzle/0184_cms_posts_dashboard.sql` does it for a series and a
  kind of post, and `drizzle/0187_cms_people.sql` for a person and a role.
  `drizzle/0189_cms_city_tracker.sql` does it for a place and its kind. All five are owed on live until the next deploy runs them.
- `src/server/directory/old-addresses.ts`: writing a row in the same
  transaction as the save, ending a forward when a record takes the address,
  forgetting rows on delete, and the read.
- `src/lib/api/directory/old-addresses.ts`: the public lookup and the 301,
  used by the page routes.
- The writes sit in `updateListing`, `updateEvent`, `updatePost`,
  `updatePromotion`, `updateFestival` and `updateCategory`, beside the create, copy and delete of
  each, and in the repeating-event job that makes and clears dates.
- `src/server/directory/old-addresses.test.ts`: two renames, renaming back,
  reuse, delete, draft and closed, two sites, and listings, events, posts,
  deals and categories. A
  festival's forward is tested in `src/server/events/festivals.test.ts`.
