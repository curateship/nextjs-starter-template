# The isolated browser

Everything the app does on Reddit happens inside a real browser running in a
container, routed through a proxy, with its own fingerprint and its own cookies.
It is not an extra: Reddit does not answer anything else.

Which proxy, which fingerprint and which cookies is a browser profile's
business, not the Reddit account's. [Browser profiles](profiles.md) explains
that record.

## What it is

Camoufox, a Firefox built to be hard to fingerprint, running inside Neko, which
streams the window over video so a person can watch and take over. The image is
built from `docker/browser/`.

It was copied from `apps/anti-detect`, not shared with it. Pointing promo at that
app's image would put two apps in one file, which is the thing the shell's rules
exist to prevent: anti-detect's browser sleeps forever on purpose, waiting for a
human, and promo's has to take instructions.

**The image is pinned.** Neko's base is pinned to the digest its "latest" pointed
at on 6 Oct 2026, and Camoufox's Python package to 0.5.7, which pins its own
browser build (Firefox 156.0.1, Camoufox beta.34). A build with no cached
layers made that day came out with the same browser. Moving to a newer one is
a deliberate edit to two lines in the Dockerfile, and a thing to test, rather
than whatever was newest on the day of a rebuild.

**The compiler never ships.** One dependency builds itself from C, so the image is
built in two stages: the compiler, the build and the download happen in the
first, and only Python, the browser and the launcher are copied into the
second. The old single stage installed the compiler in one layer (351MB) and
"removed" it in a later one, which saved nothing. The image went from 6.43GB to
5.95GB. Most of what is left is the browser's bundled fonts, 2.1GB for all
three operating systems.

**Each run records its build.** A session row keeps Docker's id for the image it
ran on, and a profile's history marks the first run on a new build.

## One identity per profile, the same on every launch

An identity is what a site can read about the machine: its screen, graphics
card, fonts, operating system and browser. A profile is meant to look like the
same machine every time.

**It did not.** Only the operating system reached the browser and Camoufox made
the rest up at every launch. Measured on 6 Oct 2026, one profile launched three
times read 1536x864, 1536x864 and 1920x1080, an AMD, an Intel and an AMD
graphics card, and 42, 39 and 39 fonts.

**Now the first launch makes one and every later launch is handed it back.**
Camoufox draws everything from a fingerprint and salts each draw with that
fingerprint, so the same fingerprint gives the same machine. Measured after the
change: one profile launched three times read the same screen, graphics card
and 42 fonts each time, and a second profile read differently on all three.
Through the app, Main kept the same identity across three launches and a check
a page made later read the same screen, card and fonts.

- **Where it is kept.** In the profile's own volume, beside its cookies, as a
  file. It is about 400KB, mostly the media types the machine plays, too big
  for a container's settings. Kept with the cookies, it lives and dies with
  them: a new volume is a new machine, which is why a duplicate profile gets its
  own on its first launch.
- **What the app keeps.** The identity's id, so it can tell the machine changed,
  and what a page read through it, so the Anti Detect dashboard's Profiles shows the
  machine without asking a browser.
- **What follows the proxy.** The clock and the language follow the proxy's
  country at every launch. The screen, graphics card, fonts and operating system
  never change.
- **Every profile claims Windows,** the most common desktop.
- **A new identity is deliberate:** a button on the profile's Identity tab, with a
  warning that every signed-in site will see a different machine. The next
  launch makes it, once.

## What a website sees

The proxy test proves a proxy works from the server. It says nothing about
whether the browser itself uses it for everything, or what else the browser
gives away. "Check what a site sees" on a profile's Identity tab writes a job;
the browser program opens a tab of its own and reads the outside address and
country a site sees, from the same echo service the proxy test uses, the clock,
the languages, and every address the browser offers for a video call, the usual
way a real address leaks past a proxy. At the same moment the proxy is tested
from the server, or this computer's own address is read when there is no proxy.

Each line says what was seen and whether it matches. A line only gets a verdict
when the comparison is certain; otherwise it says what was seen and leaves the
conclusion to the reader. The result is kept on the profile with when it was
taken.

**Found on its first run, 6 Oct 2026:** with no proxy, the browser's clock was
on UTC and its language en-US while this computer's address is in Toronto. The
clock only follows an address when there is a proxy, so a profile with none
sits on UTC.

## How code drives it

The container runs a small server on its command port, and it accepts named
instructions and nothing else. On a Mac the port is published on this machine
only; on the live server it is reached by the container's name on a private
Docker network ("On the live server" below). Reddit's are:

- **what it can see** — signed in as whom, and whether a challenge is in the way.
  Goes to Reddit's front page to find out.
- **a quick look** — the same two answers without moving the page. It reads
  Reddit's own "who am I" with the page's cookies and looks at what is already
  on screen. If the page is not on Reddit it says it could not tell, rather than
  "signed out".
- **search** — a keyword, and the posts come back as data. Reader only.
- **thread** — a post, and its replies come back. Reader only.
- **rules** and **comment check** — a subreddit's rules, a sent comment read
  again. Reader only.
- **stranger profile** — an account's profile as a stranger sees it. Reader
  only.
- **health** — the account's karma, age and its own view of its profile.
- **comment** — a post and some words, inside a visit to the feed, and the new
  comment's address and the visit's record come back
- **warm up** — a warming account's daily visit: the feed, a few posts, a
  subreddit or two joined

**A crashed tab is replaced.** Every instruction runs in one tab. When that
tab crashes, which the log calls "Target crashed", the next instruction
opens a fresh tab in the same browser first, so the sign-in, which lives in the
profile, carries on. If the browser itself is gone, the launcher stops and
supervisord starts it again. Before 13 Oct 2026 a crashed tab stayed in use,
and every later search, post read and rules read failed on it in under a
second each until the queue was empty. That crash came with the reader near the
1.5GB memory limit it had then. The code is the driver loop at the end of
`docker/browser/launch.py`, and the image has to be rebuilt for a change there
to reach a browser (`docker build -t promo-browser:latest docker/browser`).

**Each browser gets 2.5GB of memory, and a browser that dies is started again
within seconds.** On 14 Dec 2026 a person's window on Reddit's front page, with
its video ads playing, went past the old 1.5GB cap within two minutes. The
kernel killed Firefox (its extensions process alone held 656MB), and the
window turned black while the container, Neko and the launcher carried on.
Two changes since:

- **The cap is 2,560MB** (`BROWSER_MEMORY_MB` in
  `src/server/browser/settings.ts`). With it, the same window peaked at
  1.77GB and stayed up for three minutes, settling near 1.3GB. Three open
  browsers, the default limit, fit under the 7.6GB Docker has on this Mac.
- **The launcher looks every 5 seconds while idle** whether Firefox is still
  there, by asking it for the cookies of a site that cannot exist. When it is
  gone the launcher leaves, and supervisord starts it again with the same
  identity and the profile's cookies. Before, nothing noticed a dead browser
  until the next instruction arrived, so a person watching the window could
  wait forever.

## The reader browser

One profile, signed in to nobody and with a proxy of its own, does every read
for every account: searches, reply reads, rules, comment checks and the
stranger's look at a profile. It is picked in the ⋮ of Projects, under Behaviour. An
account's own browser only visits Reddit: the feed, the post it comments on,
and the warm-up. Without a reader, those reads are refused rather than run in
the account's browser. The rules and the reasons are in
`accounts/behaving-like-a-person.md`.

Reader jobs are filed under the reader's lane, so they run one at a time in the
reader and beside an account's comment, never behind it. A reader job found
under another lane, from before readers or from before the reader was changed,
is filed again under the reader's and waits its turn. Two such jobs once
opened the reader at the same moment, and the second failed with "already has
a browser open".

Named instructions rather than a general way to drive a browser. The page
knowledge lives in one Python file beside the browser, so when Reddit redesigns
the fix is in one file. Everything else, the queue, the order, the drafting and
the database, stays in TypeScript.

Every instruction carries a secret the container was started with. Without it the
port is a way for anything on the machine to post from a signed-in Reddit
account.

## Reading Reddit two ways

Adding `.json` to a Reddit address returns the page as data, in a shape that has
barely moved in ten years. A plain program gets a 403 for it, but this browser
has already solved Reddit's puzzle and holds the cookie that proves it, so the
same request from inside the page answers. That is the first choice, and it is
only ever taken in the reader. A person's browser does not ask Reddit for raw
results, so an account's browser does not either.

A request made from inside the page gives up after 20 seconds and reports no
answer. The browser has one driver, so a request that never answered would
hold up every later job in that browser.

When it is refused, the posts are read off the rendered page instead. Less
steady, so it is the fallback, and a search says which of the two answered.

## Signing in happens once

Open the profile's browser in the Anti Detect dashboard's Profiles and the browser
shows inside the app, in the middle panel in place of the list. Click the
picture, sign in, and the cookies land in the profile's own storage, which
outlives every restart of the container. It is not asked again. Then press
**Check who is signed in**, so the Projects dashboard knows the name.
[The Anti Detect dashboard's Profiles](profiles-dashboard.md) has the details.

**A click on the picture takes the mouse and keyboard.** Neko lets one view of
a browser hold them at a time. Each browser is started with
`NEKO_SESSION_IMPLICIT_HOSTING=true`, so clicking in another view, such as
**Open in a new tab**, moves them there, and clicking back moves them back.
Until 22 Dec 2026 a person had to press Neko's keyboard button, and whichever
view pressed it first kept control: in a new tab both the mouse and the keyboard
were greyed out while the picture inside Content held them. The browser
program hands it over when a browser starts, so it needs the program rebuilt and
restarted, then a Stop and an Open for a browser that was already running.
Checked that day with two views of one browser: "AbC-123 @#" typed in the new
tab and "XyZ-9 @#" typed back inside the frame both arrived as typed.

**Pressing Open does not open anything itself.** It writes an `open` job, and the
browser program opens the browser. The panel says what it is waiting for until
the browser answers: the browser program to pick the job up, then the container.

**Nobody types the window's password.** The stream asks for a name and a password
before it shows anything, and Neko's own page reads both from `?usr=` and `?pwd=`
in its address. The window is handed that address. The password is new every
time the browser opens and is stored on the session row encrypted with the
shell's `encryptSecret`, because the dashboard is not the program that opened
the browser. On a Mac the address is the stream's own port on this computer,
with the real password in it. On the live site the password in the address is
only a stand-in and the real one never reaches the page (below).

**A cold start takes a while.** The image has to come up, Neko has to bring up a
display, and Camoufox has to launch a patched Firefox on it: between 30 and 90
seconds on a Mac, and 14 seconds once the image is warm. The browser counts as
ready when it answers, not when Reddit has finished loading.

The same window is where a captcha gets cleared. When Reddit shows one mid-search
the job stops, the post keeps the status it had, and the Projects dashboard links
to the profile in the Anti Detect dashboard's Profiles rather than retrying.

## The proxy

Optional, and the thing to set before posting regularly. Without one, Reddit sees
this computer's own address. A profile picks its proxy on the Browser profiles
dashboard, and proxies are added, tested and deleted on the
[Anti Detect dashboard's Proxies](proxies-dashboard.md).

**A browser never opens behind a dead proxy.** When a profile's proxy failed its
last test, opening is refused at once with the proxy's name: "The proxy
US-residential-3 failed its last test at 14:02. Run a Full check on it in the
Anti Detect dashboard's Proxies." Before, it waited five minutes and blamed the browser.

Testing a proxy sends one request through it to a service that echoes back what
the far end saw: the address, the country, the city, the network and the clock.
The clock matters as much as the address, because a browser with a US exit
address sitting on a Moscow clock is an obvious mismatch.

A proxy host that resolves to an address inside the network is refused outright.
Otherwise a proxy row would be a way to make the server fetch its own
neighbours. The proxy test connects to the very address it checked, whatever
the name answers a moment later, so a name cannot answer public for the check
and private for the test. The browser in its container still looks the name
up itself each time it connects. Proxy companies change what their names
point to, so saving the address once would go stale.

The password is encrypted where it is stored and never comes back out to a
browser. The only things that ever decrypt it are the code starting the
container and the proxy test.

## Who is signed in, without asking the browser

After every job, the browser program takes the quick look and writes down what
it saw on the Reddit account: the signed-in name, whether Reddit is asking the
browser something, what, and when that was read. A job that failed still gets
the look, because a failed search is often a sign-out or a captcha.

The Projects dashboard and Settings read those saved answers and never ask a
browser. They used to, and the question sent the page to Reddit's front page.
The Projects dashboard asks every two seconds while a search runs, so a sign-in
form being typed into in the window was replaced every two seconds.

The look that moves the page runs only for a `check` job, which is the **Check
who is signed in** button.

## One browser per profile, closed gently

One live browser per browser profile, held to one by the database rather than by
hoping. A second container opening the same cookie storage would corrupt it.

**Closing asks first.** The browser is asked to stop and given ten seconds,
then removed, the way anti-detect does it. The launcher answers the ask by
closing Firefox properly, because Firefox writes cookies to disk on a delay and
a browser removed seconds after a sign-in could lose the sign-in. The cookies
stay; only the container goes.

**An idle one is closed.** A browser nobody has used for an hour is shut down,
because an idle one still holds memory. The hour is a setting, in the
⋮ of Anti Detect, under Browsers, from 5 minutes to a day.

**A dead one is noticed.** Every pass of the shell's ticker asks Docker whether
each browser marked running still is. One that stopped on its own, or was
removed by hand, is marked `error` with the reason and the time. The next job
opens a fresh one instead of failing three times against a port nothing
answers on.

**A leftover one is removed.** Every promo browser carries promo's label and the
id of its session row. On the same pass, any container no live row claims is
closed and removed, keeping its volume. Several worktrees share this Mac's
Docker, each with its own promo database, so a container also carries a mark
made from its database's address, and only containers with this database's
mark are ever touched.

## How many run at once

**A limit, for the whole machine.** The ⋮ of Anti Detect, under Browsers, says how
many browsers may be open at once: 3 by default, from 1 to 20. It saves itself
1.2 seconds after the last keystroke, or at once on Enter, and says "Saved" in
the top bar; there is no Save button. It counts every
person's, because the memory is the machine's. Opening one more is refused at
once, in words, never queued: "2 browsers are open, which is the limit. Stop
one in the Anti Detect dashboard's Profiles, or raise the limit in the ⋮ of
Anti Detect, under Browsers." Before
the limit, the only ceiling was the forty ports the code tries, about 60GB.

The ⋮ of Anti Detect, under Browsers, says what each browser takes and what that many take
together from one number, `BROWSER_MEMORY_GB` in `src/lib/browser/limits.ts`,
the same one the server caps a browser with: 3 browsers take up to 7.5GB.

The count and the opening happen as one step under a database lock every copy
of the browser program shares, so two opens at the same moment cannot both
slip under it. Lowering the limit closes nothing: the browsers already open
stay, and no more open until enough have closed.

**A ceiling on each browser.** Each runs with 2,560MB of memory, no swap on
top, and one processor. Past the memory line the kernel kills Firefox, and the
launcher starts it again. The figures started from anti-detect's 1,536MB and
half a processor, then were measured on 6 Oct 2026 with real Reddit searches:
memory peaked at 1.04GB; half a processor sat at its cap the whole time and a
warm search took 9 to 10 seconds against 1 to 2 on a full one, so it became
one. Memory went to 2,560MB on 14 Dec 2026, when a person's window on Reddit
went past 1,536MB (see "Each browser gets 2.5GB of memory" above).

**A port something else holds is stepped over.** Each browser takes three ports
counted up from 7900, 8900 and 9900, and the database says which are free. A
port can still be held where the database cannot see it: by a browser being
closed, which keeps its ports for up to ten seconds after its row says stopped,
or by another program on the machine. When Docker refuses one, that attempt is
removed without a trace in the profile's history and the next free ports are
tried. Running profiles side by side found this on the first try.

**Every viewer of a window shares one video port.** The third port carries the
picture, and Neko is told to put every viewer on it together
(`NEKO_WEBRTC_UDPMUX` in `containerEnv`, `src/server/browser/session.ts`).
Until 14 Dec 2026 it was a range of one port, which each viewer took for
itself. A viewer that left while still connecting kept the port, and from then
on every window failed with "Failed to listen udp" in Neko's log and showed
Neko's PLEASE LOG IN page, until the browser was restarted. It happened after
about six quick opens of the window. Checked after the change: eight opens in
a row, each cut off mid-stream, all showed the picture, and so did a second
viewer in its own tab while the window was open.

## Why it runs in its own process

A search through a real browser takes tens of seconds. The app's shared
background loop fires every fifteen and runs every other job in turn, so a
browser search sitting on it would hold up everything else.

So the browser has a process of its own, started with `npm run social:browser`,
and the two talk through a job table. The Jobs list shows whether that process is
running and lists the table ([Jobs](jobs-dashboard.md)). Pressing Search writes a row and returns;
the browser process picks it up. Two copies of that process are safe: a job is
claimed before any work starts, and a claim that goes stale is handed back after
ten minutes and given up after three tries. Ten, because opening a cold browser
can take five and a comment typed at a person's pace up to four more; a comment
is never handed back at all.

**Several profiles work at the same time.** Each job is filed under the
profile it works in, its lane: a dashboard job names its profile, and a Reddit
job works in its account's, the person's oldest Reddit account when the job
names none. The queue and the runner pick that account by one rule, so a job
always runs in the profile it was filed under. Jobs in one lane run one at a time and in order,
because a browser has one page and one driver. Jobs in different lanes run side
by side, as many at once as the limit above allows, so a two-minute comment on
one profile no longer holds up a search on another. The claim skips any profile
that already has a job running, in the same statement, under a lock every copy
of the program shares, so two copies cannot both start work on one profile.
Measured on 6 Oct 2026: site checks on two profiles both started in the same
second, while a second check on the first waited for the first to finish.

Told to stop, the program takes no new work and waits for every job in flight.
A raised limit is used within fifteen seconds, without a restart.

**It is the only program that opens, drives or closes a browser.** The command
key a browser is started with lives in that program's memory and nowhere else.
Inside the container, `docker/browser/launch.py` checks that key with
`hmac.compare_digest`, which takes as long whatever the guess, so timing an
answer says nothing about how much of the key was right. A container already
running keeps the older check until the browser image is built again.
When Settings opened browsers from the site, the site and the browser program
each held keys the other did not, and each closed any browser it had no key
for. Signing in from Settings and then pressing Search closed the browser that
had just been signed in. Now open, close and check are jobs like a search.

A restart of the browser program loses its keys. On the next job it closes the
browser it can no longer talk to and opens a fresh one on the same cookies.
With one owner there is no other program's browser to close by mistake.

The shared loop keeps only the quick jobs: re-testing a proxy every ten minutes,
and the three browser checks above, none of which needs a key.

## On the live server

A profile's browser opens on content.barelycompany.com the same way it opens on
a Mac. Tyler, 14 Dec 2026: "it doesnt make sense to use browser on my mac".
The browsers run on server1, the window shows inside Content, and a person can
take control, type and sign in, for example to make an email through the
profile's own proxy.

**Content Browser is a third Content app** on server1, beside Content Web and
Content Worker (Tyler: "server1"). It is the browser program above, built from
Content's own `docker/program/Dockerfile`, and exactly one copy runs. It
reaches the server's Docker through its socket: Coolify mounts the server's
`/run` folder at `/host-run`, and `PROMO_DOCKER_SOCKET_PATH` and `DOCKER_HOST`
point at `/host-run/docker.sock`. A folder is mounted, not the socket itself,
because Coolify's docs do not say whether a file mount made through its API
writes to the server's copy, and a file written over Docker's socket would
stop every app on server1. It has the live database and the same encryption
key as Content Web, because it writes the window's password on the session
row and Content Web reads it.

**One switch says where browsers run.** `PROMO_BROWSER_NETWORK` names the
Docker network the browsers join, `coolify` on server1, and both live apps get
it (`src/server/browser/placement.ts`). On a Mac it is not set and nothing has
changed: ports on 127.0.0.1, the window on the stream's own port.

| | On a Mac | On server1 |
| --- | --- | --- |
| A browser's command port | published on 127.0.0.1 | reached by its container's name, never published |
| The window | the stream's own port on this computer | `/browser-window/<session>/` on Content's address |
| The video port | published on 127.0.0.1 | published on the server's public address, UDP and TCP |
| Idle, dead and leftover browsers | Content Web's ticker | Content Browser, every 15 seconds |
| A deleted profile's cookies | removed by Content Web at once | removed by Content Browser on its next pass |
| The browser image | built by hand (`docker build -t promo-browser:latest docker/browser`) | built by Content Browser |

**A deploy restarts it.** Browsers already open keep running and their
windows keep working, because the window needs only the password on the
session row. The new copy holds no command key for them, so the next job for
one of those profiles closes it and opens a fresh one on the same cookies,
and one nobody uses still closes after an hour.

**What it can reach.** Content Browser runs as root with the server's Docker,
which is the same as root on server1, and it also serves the windows to the
internet. A flaw in the window's server would therefore be a flaw on the
whole server, which is why it checks the sign-in before anything else and
passes nothing on but Neko's own page.

The network is shared with every app on server1, so a container on it could
knock on a browser. What keeps it out is what kept everything out on a Mac:
the command key, which lives only in Content Browser's memory, and Neko's
password, which is new at every open.

### The window, through Content's own address

Tyler, 14 Dec 2026: "Content's own address". The window opens at
`/browser-window/<session id>/` on content.barelycompany.com, and Content
Browser serves it (`src/server/browser/window-gateway.ts`). Content Web cannot:
the picture and the keyboard travel over a websocket, and passing one on from
Content Web would mean changing the shell every app shares (Tyler, 20 Dec
2026: "Content Browser").

- **Who gets through.** Every request, the websocket included, needs Content's
  sign-in cookie, of an admin who owns that browser's profile, and the browser
  has to be running. Somebody signed out is sent to Content's sign-in page.
  Anybody else, another admin included, gets "Not found". Nobody ever sees
  Neko's own sign-in page.
- **The password never reaches the page.** The address carries `pwd=content`,
  a stand-in, because Neko's page only signs in by itself when it has a
  password. Neko's page sends it back when it opens its websocket, and the
  window's server swaps it for the real password on the way to the browser.
  Copying the address gives nobody anything.
- **Content's cookie never reaches Neko.** It is taken off every request
  before it goes to the browser.
- **A websocket from another site is refused,** even with the owner's cookie:
  it has to come from a page on the same address.
- **When a viewer leaves, both connections close.** Node keeps a server's
  connection open after the other side finishes, so the window's server ends
  both sides as soon as either goes.
- **Where the browser is** comes from the session row, never from the
  address.

Coolify sends `content.barelycompany.com/browser-window/...` to Content
Browser and everything else to Content Web, because the longer route wins.

### The picture

The video does not go through Content: it goes straight from the browser to
the viewer's computer, which is why it needs a port of its own.

- Each browser's video port, 9900, 9901 and 9902 for three browsers, is
  published on server1's public address for UDP, and the same number for TCP
  (`NEKO_WEBRTC_TCPMUX`), so a network that blocks UDP still gets a picture.
- Neko is told server1's address, 185.55.243.241 (`PROMO_BROWSER_PUBLIC_IP`,
  set as `NEKO_WEBRTC_NAT1TO1`), because that is where a viewer's computer
  sends its packets.
- Nothing else of a browser is on the server's address.
- The video port only carries the picture. Joining it takes the keys Neko
  hands out over the signed-in websocket.

### The image, built on the server

Tyler, 20 Dec 2026: "Build on server1". Nothing is published to a registry
(`src/server/browser/image.ts`).

- **Content Browser carries `docker/browser/`** and builds the image itself,
  with Docker's own `docker build`. The image is named from its files
  (`content-browser:<12 characters>`), so a deploy that changed any of them
  names an image that is not there yet and builds it, and a deploy that
  changed none builds nothing.
- **It builds when it starts.** A cold build takes about ten minutes. An Open
  pressed meanwhile goes back on the queue untried every 30 seconds, and the
  window says "The server is building the browser after an update". The
  program writes when its build started on its check-in row
  (`promo_browser_program.image_building_since`, `drizzle/0318`), which is how
  the window knows.
- **A failed build is not started again for ten minutes.** Jobs in that time
  fail with the reason ("The browser image could not be built on the server
  (...)"), rather than a build starting every 30 seconds all night. The whole
  build is in Content Browser's log.
- **The nightly clean-up leaves it.** Coolify removes, at midnight UTC, every
  image no container uses, and with no browser open the image would be one.
  So a keeper container, `content-browser-keeper`, runs on the image doing
  nothing (`sleep`, 32MB, no network). When the image changes, the keeper
  moves to the new one, and the old image goes in that night's clean-up.
- **Cookies are safe from the clean-up.** It keeps unused volumes, which is
  what a closed profile's cookie volume is (`delete_unused_volumes` is off on
  server1, checked 20 Dec 2026).

### The limits on server1

The same as on a Mac: 3 browsers open at once (the saved Settings value is
the one used), 2,560MB and one processor each, so at most 7.5GB of server1's
32GB. A fourth Open says the limit message. A browser nobody used for an hour
still closes on its own.
