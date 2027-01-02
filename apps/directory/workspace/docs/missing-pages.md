# "That job isn't here"

An address under one of five lists with no record behind it says which kind of
thing is missing, and links to that list.

| Address | The page says | Its button |
| --- | --- | --- |
| `/events/…` | That event isn't here | See all events |
| `/jobs/…` | That job isn't here | See all jobs |
| `/deals/…` | That deal isn't here | See all deals |
| `/real-estate/…` | That property isn't here | See all properties |
| `/directory/…` | That listing isn't here | See all listings |

- **Every one also has "Go to the front page"**, and the browser tab says the
  same words with the site's name: "That job isn't here · Eat Drink Toronto".
- **It is still a 404**, so a search engine drops the address.
- **An old address forwards first.** Only one that leads nowhere gets this page
  (`old-addresses.md`).
- **A list that is switched off** gives the app's plain page-not-found instead.
  A hidden page has to look as if it never existed.
- **Posts, festivals and categories** keep the plain page-not-found.

## The browser tab

A page with no record of its own to name it says its own name and then the
site's or the app's: "Your business · CMS", "Your viewing · Eat Drink Toronto".

- **Which pages:** the business dashboard, Saved, My applications, My enquiries, the
  Listings, Events, Posts, Jobs and Real estate dashboards, and the four pages
  opened from Real estate emails, which stay out of search engines.
- **`titleHere` finds the name after the dot.** On a first load the router asks
  for a page's title with a list of routes made before any was read, so the
  root's name is missing from it. `titleHere` then reads the name itself. A page
  that took it from that list said "Custom Shell" until the browser took over.

## Where it lives

- `src/lib/directory/missing-record.ts`: the words, and the tab's title.
- `src/components/directory/public/missing-record.tsx`: the page, used as
  `notFoundComponent` on the five routes.
- `src/lib/api/directory/old-addresses.ts`: `forwardOldAddress`, which says
  what is missing and names the site.
- `src/lib/api/directory/page-title.ts`: `titleHere`.
