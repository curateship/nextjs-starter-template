# Proxies, on the Anti Detect dashboard

Every proxy the browser profiles can go out through, in one table, the
Proxies section of [the Anti Detect dashboard](../anti-detect-dashboard.md)
(`/admin/anti-detect?section=proxies`; the old `/admin/proxies` is gone,
[Old addresses](../old-addresses.md)). A proxy is bought
in a list and dies without warning, so this is where a dead one shows at a
glance. Tyler, 5 Oct 2026: "Proxies and profiles needs its own dashboard."

The behaviour is copied from anti-detect's proxies dashboard. The code is
`src/components/anti-detect/proxies-section.tsx` and `proxy-record.tsx` for
the screen, `src/components/browser/new-proxy-dropdown.tsx` for New proxy,
`src/lib/api/browser/proxies.ts` for the endpoints and
`src/server/browser/proxies.ts` for the records. Each proxy's grade, its
checks and what a Bad one is kept from are in [A proxy's
quality](proxy-quality.md).

## The table

- **Proxy.** Its name, its kind (residential, mobile, datacenter or ISP; see
  [ISP proxies and YouTube](../anti-detect-dashboard.md#isp-proxies-and-youtube)), its
  protocol and its country. A click on the row opens the proxy on the
  right, with `?open=<id>` in the address. A proxy that was in a counted ban
  is refused for that app on any phone or profile ([Bans](../bans.md), part
  13). Its panel says "Banned on Instagram." in red. The list shows a red
  "Banned" badge beside the name only while the list is too narrow for the Grade
  column; from that width on, the list leaves it out (Tyler, 10 Dec 2026:
  "this donrt need to be ehre").
- **Grade.** Good, Watch or Bad, with the reasons on hover
  ([A proxy's quality](proxy-quality.md)).
- **Endpoint.** Host and port.
- **Test.** The last test as a badge: country and speed when it worked, "Failed"
  with the reason when it did not, "Not checked yet" when nobody has tested it.
- **Used by.** The browser profiles and the phones pointing at it. Its panel
  names both, and so does Delete's question, since a phone left with no proxy
  shows the house's own address. Anti-detect has no such column.
- **Outside address.** What the record of its outside address says: "Same
  address for 12 days", or "Address changed 14 times today". This is how a
  rotating proxy sold as a fixed one gets spotted.
- **Cost.** What it costs a month and when it renews: "$12.00 a month" over
  "Renews in 5 days". Shows once the list is about 980px wide.
- **Actions.** Test and delete; the row opens the proxy on the right.

The header has the search, Select (ticked rows get a Full check or are
deleted), Filter (last test, kind, grade, seller, country) and **New proxy**,
which opens a popover under the button; its ⋮ holds **Paste in a list** and,
while any proxy is Bad, **Replace every Bad proxy**.
The month's total for the proxies with a cost ("$84.00 a month for 7
proxies") is on Overview's Browsers and proxies widget.

## What a proxy costs

The proxy on the right has two cost lines in Details: a month's cost in dollars and the
day it renews, both optional and both typed in by a person. A pasted list
leaves them empty. Three days before the renewal the bell rings once, "Renews
soon: US residential 3", saying the day, the proxy's grade, the bans through
it and the cost, and opens the proxy. Past its renewal day with a failed last
test, a proxy shows **Expired** and is left out of every pick list.
A new renewal date rings again; one already past is left alone. The pass runs
once an hour beside the proxy re-tests (`ringProxyRenewals` in
`src/server/social/upkeep.ts`). The columns are `promo_proxies.monthly_cost`
and `renews_on`, added by `drizzle/0208_promo_new_features.sql`.
[Promo's bell notices](../notices.md) has the rest.

## Adding, editing and deleting

- **The password never comes back out.** Its line on the proxy's Address tab says
  "Stored" and its box starts empty. Leaving it empty keeps the stored one;
  typing replaces it.
- **A host inside the network is refused** on save, on paste and on test. Promo
  had this and anti-detect does not, so it was kept: without it a proxy row is
  a way to make the server fetch its own neighbours.
- **Deleting says who loses it.** The question names the profiles using the
  proxy. They are kept and go out from this computer's own address until they
  are given another. An open browser keeps the old proxy until it is closed.

## Pasting in a list

One proxy per line, as `host:port`, `host:port:user:password`, or an address
such as `socks5://user:password@host:port`. A colon inside the password
survives. A line naming no protocol is tried as http, socks5 and https by its
first test, which keeps the one that works, and each proxy's kind comes from
its network. They are named after their host. The seller, the cost each and
the renewal day typed above the list go on every line, a line already saved
is skipped and listed as "already saved", and **Test them first** saves only
the lines that answer ([A proxy's quality](proxy-quality.md)).

A line is named by its own number in the paste, also after **Test them first**,
where only the lines that passed are sent on to be saved. **Add them** on an
empty box says "There are no proxies in that paste." and stays open.

Unlike anti-detect's paste, one bad line does not throw the rest away. The good
lines are saved, each bad line is listed with its line number and what was
wrong ("Line 4: points inside the network"), and the box is left holding only
the bad lines, so fixing them and pressing **Add them** again is the whole
repair. At most 500 lines at a time.

## Keeping them honest

- **The regular re-test reaches every proxy.** Each pass of the shell's ticker
  tests the three that have waited longest, never-tested ones first, side by
  side, and leaves any proxy tested in the last ten minutes alone. Three dead
  proxies hold the shared ticker for one 12-second wait, not three. Ten new proxies are all tested
  within four passes, about a minute.
- **A test gives up after 12 seconds, whatever it is waiting on.** Node's own
  timeout only counts silence on a connection that already exists, so a proxy
  that dropped the connection attempt kept a test hanging past a minute, and
  the ticker with it. Measured on 5 Oct 2026 against 8.8.4.4:8080.
- **A dead proxy rings the bell once.** The notice goes out only when a proxy goes
  from working, or never tested, to failing, so one that stays dead does not
  ring every ten minutes. Copied from anti-detect's `proxyBecameDead`. The
  notice's id is the proxy's id, so clicking it opens that proxy here, and a
  proxy that dies again after recovering brings the same notice back to the
  top as unread rather than adding a second one.
- **The outside address is kept, one row per change.** A test that sees the same
  address as last time adds nothing. Each proxy keeps its newest 200 rows.

## Changing a profile's proxy

A profile picks its proxy in its own window in the Anti Detect dashboard's Profiles.
Two things are said before saving:

- **An open browser keeps the old proxy.** The row says "On its old proxy" and the
  window offers **Restart it now**, which queues a close and then an open.
- **A change of country is warned about, not refused.** The cookies carry over,
  and the same signed-in account arriving from Germany an hour after it was in
  Texas is the kind of jump a site notices.
- **A change of city is warned about too.** The same country from another
  city says the accounts move cities. Each browser run records the city it
  went out from (`promo_browser_sessions.exit_city`).

The proxy lists put Good proxies first with their grade and country, and leave
out Bad ones.
