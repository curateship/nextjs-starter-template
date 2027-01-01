# A proxy's quality

Every proxy gets one grade, **Good**, **Watch** or **Bad**, worked out from a
set of checks, and a Bad proxy is kept away from accounts. Tyler, 9 Dec 2026,
pasting a checklist of what makes a proxy good: speed under 100ms, the
network behind the address, a blacklist check, leak tests and a Google test.
The task is `workspace/tasks/Features/10-proxy-quality.md`.

The code:

- `src/server/browser/proxy-checks.ts` runs each check.
- `src/lib/browser/proxy-quality.ts` turns what the checks read into one line
  per check and the grade.
- `src/server/browser/proxy-quality.ts` runs the checks, stores what they
  read, and stores the grade.
- `src/server/browser/proxy-hold.ts` keeps a Bad proxy's accounts waiting and
  holds Replace it.
- `src/server/browser/proxy-settings.ts` holds the ⋮ of Anti Detect, under Proxies.
- `src/lib/browser/proxy-rules.ts` holds each network's rule.

## What Tyler decided

- **What makes a proxy Bad** (9 Dec 2026, "Middle"):
  - Bad means it is dead, blacklisted, blocked by Google or a network, the
    wrong kind, or leaking.
  - Slow, or location databases that disagree, is only Watch.
- **An ISP or residential proxy whose network the lookup calls "hosting" is
  Bad**, as the wrong kind (10 Dec 2026, "Keep it Bad"). The databases sites
  buy flag the same addresses, so a site likely sees a data centre too. It
  stops its accounts' jobs until Release or Replace it, like any Bad proxy.
- **IPQualityScore is on the free plan** ("Free plan"): about 1,000 lookups a
  month. An address is looked up when it changes, when a person runs a Full
  check, and once a week.
- **One account of each network per proxy** ("1 of each network"):
  - A Reddit, an Instagram and a YouTube account may share one proxy.
  - A second Reddit account on it gets a warning. He turned down a wording
    that read as each network needing its own proxy: "Why would reddit, IG and
    youtube gets its own proxy?"
- **Proxies two projects already share keep running** ("Warn, keep running").
  Only new sharing is refused.
- **Opening a browser on a Bad proxy is refused** ("Refuse, offer Replace it").
- **The Google test and the site reach test run daily and on Full check**
  ("Daily and on Test"; Full check has been the button's one name since 11
  Dec 2026, Tyler: "Full check"), never on every re-test, so the searches do not get the
  address flagged.
- **The per-network rules start as they were** ("As today"):
  - YouTube on a browser profile takes ISP only.
  - Every other network takes any kind.
  - Bad is refused everywhere.
- **New proxy and New profile open a popover** under their button: "Clicking
  on add new proxy should open a popover and not a modal", then "Both become
  popovers". Paste in a list is a dropdown too, since 1 Jan 2027.

## The checks

Each check stores what it read on the proxy, in `promo_proxies.quality`, with
the time it ran. Nothing is judged when it is stored. The lines and the grade
are worked out from the readings, the proxy's own facts and the limits in
the ⋮ of Anti Detect, under Proxies. That way a changed limit grades every proxy again without
running a check.

| Check | What it reads | When |
| --- | --- | --- |
| Speed | The time to open a connection to the proxy itself. Fast under 100ms, Slow from 300ms, both changeable. | Every test |
| Upload | 2MB sent through the proxy to Cloudflare. | Test only, since it uses the seller's data |
| Network | ip-api.com, asked from the server about the exit address: network name, number, host name, and whether it is a data centre or a mobile network. | Test, an address change, before a browser opens |
| Blacklist | IPQualityScore's fraud score, recent abuse and proxy, VPN or Tor flags. Watch from 75, Bad from 85. | Test, an address change, weekly |
| Spam lists | Spamhaus, SpamCop and DroneBL, asked by DNS for free. Spamhaus's list of home addresses is ignored, and so is a list that refused to answer. | With the blacklist |
| Headers | A proxy judge (azenv.net) shows whether the proxy adds Via or X-Forwarded-For. | Test, before a browser opens |
| Google | A search for "my ip" through the proxy. A captcha or "unusual traffic" page is a block. | Test, daily |
| Sites | The home pages of Reddit, Instagram, YouTube, X and LinkedIn, side by side. | Test, daily |
| Pool | For a proxy that changes address: 20 fresh connections, counting the different addresses. | Test only |
| Connection | What operating system the connection itself looks like, from incolumitas. | Test, before a browser opens |

Some lines come from facts rather than checks:

- **Kind.** A proxy sold as residential or ISP that comes out on a data
  centre is Bad, with the network named. A mobile proxy not on a mobile
  network is Bad.
- **Country paid for.** Two letters typed on the proxy. Coming out anywhere
  else is Bad.
- **Location.** ipinfo and ip-api naming different countries is Watch.
- **Keeps its address.** Ticked on the proxy, so an address change is Bad and
  rings the bell.
- **Sticky for.** Minutes the seller promised a session holds. An address held
  for less is Watch.
- **Shared.** Another saved proxy on the same address, or the same block of
  256, is Watch. On a proxy that changes address, it is only noted. Each proxy
  is compared with every other saved proxy of the same person. When one comes
  out on a new address, the others in that block are graded again at once.
- **Leaks.** A profile on the proxy whose site check, in the last two days,
  found video-call addresses, DNS servers or IPv6 outside the proxy. This is
  Bad.
- **Captchas.** How many captchas jobs met through it this week. A captcha is
  counted when a sign-in look on Reddit, YouTube, X, Medium or LinkedIn finds
  a challenge the account did not have at its last look. A challenge still on
  screen at the next look is the same one and is not counted again.

A failed test now says what kind of failure it was:

- The password was refused.
- The seller's data has run out.
- The proxy wants an allow list.
- There are too many connections.
- The seller's gateway is down.
- Nothing answers on that port.

If ipinfo does not answer, the test reads the address from geojs instead.
When neither echo answers from this computer either, the test sites are down,
not the proxy: nothing is recorded and the bell stays quiet.

## The grade

- **Bad** if any line is Bad.
- **Nothing yet** until the proxy has been tested.
- **Watch** if any line is Watch.
- **Good** only once every check has run and none failed. One passing
  connection test is not enough.

The grade is stored in `promo_proxies.grade`, with its reasons in
`grade_reasons`, because the rules below read it.

- **Re-check before Bad.** Suppose a proxy that was not Bad would drop to Bad
  on the regular re-test. It is marked pending (`bad_pending_since`), and
  about a minute later the next pass of the ticker tests the connection again
  and runs the checks again. Only a second Bad stores it. A person's own Test,
  and the check before a browser opens, store the answer at once.
- **The bell.** It rings once when a proxy turns Bad, or when the blacklist,
  spam lists, Google, sites, speed, network, headers, leaks or country check
  starts failing. The heading is "Proxy quality dropped:" and the notice opens
  the proxy. A proxy that only stopped answering does not ring here, since
  "stopped working" already did.
- **The bell for a shared block** (Tyler, 20 Dec 2026). "Same address block:
  US-3" rings when a proxy comes out next to another saved one, and names the
  others. It opens the proxy.
  - A proxy's first address rings whatever **Its address** says, because a new
    proxy starts on "May change". The Grade only drops to Watch once it is set
    to "Stays the same".
  - After its first address, only a proxy set to "Stays the same" rings.
  - A block has one notice. Another proxy landing in it brings that notice
    back as unread.
- **A changed address.** The network check and the blacklists run on the new
  address. A proxy that changes address more than twice a day only gets the
  free lookups, so it cannot use up the month's IPQualityScore lookups in an
  afternoon.
- **Kind filled in.** A pasted proxy, or a New proxy left on "From its
  network", takes its kind from the network check once. After that the kind is
  the person's to change, and it is never set to a kind that an account's
  network rule would refuse.

## The ticker

The proxy re-test worker runs about every 15 seconds. On each pass it:

1. Re-tests the three proxies that have waited longest. Each re-test now times
   the connection too.
2. Takes at most one proxy's heavier checks, in this order:
   - a pending Bad that has waited its minute;
   - the daily Google and site tests for the proxy longest without them;
   - the weekly blacklist for the proxy longest without it.
3. Queues "Check what a site sees" for every open browser whose last site
   check is more than a day old. It is the profile's own job, so it runs
   between that browser's other jobs. Only a browser this process can drive
   is checked, so the daily check never starts or restarts one. A profile
   with a site check filed in the last day, even a failed one, is skipped
   until the next day.

## The browser's own checks

"Check what a site sees" runs inside the profile's browser
(`docker/browser/routines/browser.py`). Besides the outside address, country,
clock, language and video-call addresses, it now reads:

- **DNS servers.** bash.ws's DNS leak test lists the servers that looked up
  names for the browser. A server in another country from the proxy's address
  is "differs".
- **IPv6.** An IPv6-only echo. No IPv6 passes. Reaching it with an address
  that is not the proxy's is "differs".
- **Connection.** incolumitas reads which system the connection looks like it
  came from. It is set beside the system the browser claims. Linux under a
  Windows browser is "differs".

A "differs" on DNS servers, IPv6 or video-call addresses is a leak, which makes
the proxy Bad through its Leaks line. A new leak, one the profile's last check
did not have, rings the bell once ("Leak found:"), opening the profile. Each
read is best effort: one that fails says so on its line, and a browser started
from an image older than these reads shows "Not read" on all three.

An open browser's ⋮ on Profiles has **Open whoer.net** and **Open
browserleaks**. Each opens that page in a new tab of the profile's own browser
and shows the browser, for a person to read. Only those two pages can
be opened this way.

These reads need the browser image rebuilt before they run anywhere. Until
then the three lines read "Not read".

## Keeping a Bad proxy away

- **Jobs wait.** An account whose profile, or Wi-Fi phone, goes out through a
  Bad proxy has every job put back, as the app brake does, until a person
  presses **Release its accounts** in the proxy's ⋮ or the grade gets better.
  A release lasts until the proxy next turns Bad.
- **No browser opens on it.** Before a browser opens, a proxy not fully
  checked in the last day is checked, without the upload test and the pool
  count. A Bad result refuses the open, names the reasons, and points to
  Replace it. A released proxy opens.
- **A missing kind is said in plain words.** When no Good proxy of a kind is
  free, the line reads "No Good ISP proxy is free… Add an ISP proxy", with ISP
  in capitals and "a" or "an" by how the word is said, and the other kinds in
  lower case ("a residential proxy").
- **Not offered.** Add account leaves out profiles on a Bad proxy, and the
  profile, phone and New profile proxy lists leave out Bad proxies. Every list
  puts Good first, then Watch, then not checked, and names the grade and
  country.
- **Each network's rule.** The ⋮ of Anti Detect, under Proxies, has, for each network, the kinds
  of proxy it takes on a browser profile and the lowest grade it takes, Good
  or Watch. These rules are kept at every place the fixed YouTube rule used to
  be kept: placing an account, changing a profile's proxy, changing a proxy's
  kind or deleting it, and starting the account's work. A Wi-Fi phone is held
  to the grade only.
- **One project per proxy.** A proxy carrying one project's accounts is
  refused for another project's, both when the account is placed and when it
  joins a project.
- **One account of each network.** Add account's list notes a profile whose
  proxy already carries an account of the same network ("its proxy already
  carries u/sample").
- **Replace it.** In a proxy's ⋮. Each profile on it moves to a Good proxy
  nobody uses, of the same kind, from the same country when there is one, one
  spare each. The question lists each move and each profile with no spare left.
  **Replace every Bad proxy**, in Proxies' ⋮, does the same for every Bad
  proxy, so two never take the same spare. An open browser picks up its new
  proxy the next time it starts.

## The ⋮ of Anti Detect, under Proxies

Every change saves itself; there is no Save button.

- **IPQualityScore.** The key, stored scrambled like the other keys. Test
  uses one lookup.
- **A failed read** of these settings says why with Try again, rather than
  spinning.
- **Blacklist lookups this month.** How many are used and left ("0 used,
  1,000 left.", with the comma as the description writes 1,000), and the
  monthly allowance. At 9 in 10 used, the bell rings once that month for every
  admin ("Blacklist lookups nearly used: 900 of 1000"). When they run out,
  only the free spam lists are asked until the month turns.
- **Quality limits.** Fast and Slow in milliseconds, and the fraud scores for
  Watch and for blacklisted. Saving grades every proxy again.
- **Which proxies each network takes.** Each network's kinds, ticked, and its
  lowest grade.

## On the Proxies screen

- **A Grade column**, with the reasons on hover. The grade can be reached
  with Tab too, and a screen reader hears the grade and its reasons.
- **The Proxy check card** on the right, the one card for how the proxy is
  doing (Tyler, 10 Dec 2026: "consolidate all the proxy status into one
  "Proxy check" block that goes through each check one by one with a green
  checkmark if its good and x mark with reason if its bad"). The grade is a
  round pill with a dot in the card's heading; on a panel too narrow for
  "Proxy check" whole beside it (under 224px, as at 1280 wide), the pill is
  the card's first row instead. Then the outside address, then every check
  in the order they run, each in its own box tinted to match:
  - a green tick beside a check that passed, with no sentence;
  - a red cross and the reason beside one that failed;
  - amber and the reason beside one worth watching;
  - a grey dash and what happened when a check could not decide, such as no
    IPQualityScore key.
  Each row says how long ago it ran. A proxy in a counted ban ends the list
  with a red "Bans" row. A SIM phone's address, in the setup check on its Health tab,
  uses the same rows.
- **Filter** has Grade, Seller and Country beside Last test and Kind.
- **One name for a test: Full check.** The row's cog, a proxy's ⋮ and footer,
  and a ticked selection's **Full check ticked** all run the same check.
  "Full check" with nothing ticked checks every proxy. Each run keeps every
  failure and says them in one message, "US-3's Full check failed. Timed
  out.", then a line above the list: "5 checked: 2 Bad, 1 Watch", or "all
  Good" only when every one is.
- **Replace it**, **Replace every Bad proxy** and **Release its accounts**
  say what is running ("Replacing US-3…") on that line while they work, and
  a second press waits for the first.
- **What the seller promised** (Its address: Stays the same or May change, and Sticky for) is the Seller card, and the
  country paid for is in Details. The footer's ⋮ has **Copy a note for the seller** when
  a check failed or is worth watching, **Replace it**, and **Release its accounts** while
  it holds them.
- **Copy a note for the seller** copies the failed checks with when each ran,
  ready to paste into a support chat, and the line above the list says
  "Copied the note for US-3."
- **Replace every Bad proxy with none carrying a profile** says just that in
  its question, "No Bad proxy carries a profile", with nothing under
  it to contradict it.
- **New proxy** is a popover. Create tests the proxy first:
  - One that answers is saved and fully checked, so it arrives graded.
  - One that does not is not saved. The reason shows as a sentence, "Its test
    failed. Timed out. Fix it, or save it anyway and run a Full check later.",
    and the button becomes **Save anyway**.
  - Its cost reads "Cost a month ($)", and the list's "Cost each a month ($)",
    with the same date picker for the renewal day in both.
- **Paste in a list:**
  - The seller, the cost each and the renewal day go on every line.
  - **Test them first** tests each line before saving, a few at a time, and
    saves only the ones that answered.
  - A line naming no protocol is tried as http, socks5 and https.
  - A line already saved is skipped and listed as "already saved".

## On Overview

- **Browsers and proxies** adds the grades ("2 proxies graded Bad, 3 graded
  Watch."), the
  spares ("2 spare US ISP": Good proxies no profile or phone uses), a warning
  when more than half of four or more proxies sit on one network ("14 of 20
  proxies are on Comcast's network"), and each seller's line: how many were
  bought, how many are Bad, the bans through them and the month's cost.
  Worst share of Bad first. A seller opens Proxies filtered to that seller.
- **Waiting on you** lists each Bad proxy still carrying accounts, saying
  whether their jobs wait, with **Release** and **Replace it**. It also lists
  each proxy carrying accounts of two projects. Those keep running, with
  **Replace it** beside them.
- **Bans in 30 days** adds bans by the proxy's kind against the accounts on
  each kind now ("Residential: 3 bans out of 10 accounts now."), and the
  failing check that most bans came after ("7 of 9 bans were on proxies whose
  Google test line was failing.").

## Elsewhere

- **Profiles** shows the proxy's grade in its own Grade column, next to Proxy.
- **The Projects block** on Proxies shows each project's proxies by grade
  ("8 Good, 1 Bad") in place of the count.
- **A ban** keeps the proxy as it was then: grade, kind, fraud score, network
  and failing checks, worked out from the same facts as the grade, leaks and
  captchas included. They show in the ban's Details, and a later
  check never changes them. The fraud score reads "82 out of 100".
- **A banned fixed address stays banned.** A ban through a proxy ticked
  "Stays the same" keeps the address. A new proxy row on that same address,
  say one deleted and pasted again, carries the ban, so the app it was banned
  on refuses it. A proxy that changes address is left out.
- **The renewal bell** says the proxy's grade and how many bans went through
  it, so it is clear whether it is worth renewing.
- **Expired.** A proxy past its renewal day whose last test failed shows
  Expired on Proxies and is left out of every pick list. Its ⋮ still offers
  Delete.
- **An account's History** (in its ⋮) includes every proxy change of its
  browser profile, with each named proxy's grade today.
- **A SIM phone's address** is checked like a proxy's: its network, the free
  spam lists and, with a key, IPQualityScore. It is asked again only when the
  setup check sees a new address. It shows on the phone's Setup tab as "Its
  SIM's address".

## Where it is stored

`drizzle/0307_promo_proxy_quality.sql` adds:

- **New columns on `promo_proxies`:**
  - seller, bought_country, fixed_address, sticky_minutes
  - quality, grade, grade_reasons, graded_at
  - bad_since, released_at, bad_pending_since
  - full_checked_at, site_tested_at, blacklist_checked_at
  - protocol_guessed, kind_guessed
- **`promo_proxy_captchas`**
- **`promo_proxy_settings`**
- **Columns on other tables:**
  - `video_settings.ipqs_key`
  - the proxy's grade, kind, fraud score, network, failed checks and fixed
    address on `promo_bans`
  - `promo_phones.address_quality`
  - `promo_browser_sessions.exit_city`
