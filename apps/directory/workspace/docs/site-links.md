# Where a site's links point

Every link Directory builds for one site, whether it goes on a page or in an
email, starts with that site's address. Examples are the owner's "Vote for us"
link and poster, the deal emails, claim and event emails, and saved-list links.
One function, `directorySiteUrl` in `src/server/directory/site-url.ts`,
decides that address.

- **On the live server,** a site with its own domain links there, such as
  `https://eatdrinktoronto.com`. A site without one links to its subdomain of
  the app's base domain.
- **While the app runs on this computer,** every site links to its local
  copy, such as `http://eat-drink-toronto.localhost:3015`, even a site that
  has its own domain. That domain is the live site, and a link tested locally
  has to open the local copy. Otherwise a page that is not live yet answers
  "That page does not exist". (Tyler, 14 Dec 2026, on the "Vote for us" link:
  "it goes to a live url".)

"This computer" means the app is not running as production and its own
address is `localhost`. The live server always runs as production, so its
links never change. A live server whose address is missing still links a
site with its own domain there.

`src/server/directory/site-url.test.ts` covers all three cases.
