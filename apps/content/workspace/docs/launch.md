# Going live

Content's live address is `https://content.barelycompany.com`. Tyler chose it
on 1 Dec 2026, on `barelycompany.com` with Trade, Personal and Video, so no
registrar sitting was needed. It went live the same day.

## Decided

- **Server:** server1.barelycompany.com, 185.55.243.241, a Layer7 server, with
  every other app. It is not Hetzner (Tyler, 2 Dec 2026: "its not hetzner
  btw. our server is onl layer7").
- **Fresh start, with two things copied from this Mac.** Tyler, 1 Dec 2026: "I
  only need the YT channel tracker data and the flow". Live began empty, then
  got from this Mac's database the project Six City, its 20 tracked YouTube
  channels with their 21,402 videos and 39 runs (the sample channel left out,
  live makes its own), and the two flows, Transcript to video and Pomodoro
  study video. The flows' 4 runs stayed behind: they point at this Mac's
  videos. Every copied row belongs to Tyler's live account. Nothing came from
  live Video, which never had Flow.
- **Payments off, Google sign-in off.** `CUSTOM_SHELL_BILLING_ENABLED` and the
  two Google values are not set, as on every app.
- **First admin:** typham2@gmail.com, made by the deploy-app skill's
  `create-admin.mjs`.
- **Background reads off.** `VIRAL_WATCH_ENABLED` is not set, so YT Channel
  Tracker's weekly run, Research's daily checks and the X, Reddit and
  LinkedIn watches do not start by themselves (`watch-switch.ts`). Setting it
  to `1` on the worker turns them on.
- **Video, Promo and Viral** keep running as they are until Tyler switches
  them off.

## Where it runs

- **Coolify:** project "Content" (`3uml852fyo6ci5nipecl5wfd`) on server1.
- **Content Web** (`fctxv6fvx3nk7pbfxrmyhg1p`) answers on
  `https://content.barelycompany.com`, https forced. Build stage `web`.
- **Content Worker** (`izu3vowsrrg1upcpav0onccb`) has no address. Build stage
  `worker`. Content's background loop runs here, the left menu job with it.
- **Content Browser** (`tvewgiqqyfocswghovfwwda5`) runs the profile
  browsers, serves their windows at
  `https://content.barelycompany.com/browser-window/` and builds the browser
  image ([browser/isolated-sessions.md](browser/isolated-sessions.md), "On the
  live server"). It builds from `apps/content/docker/program/Dockerfile`, base
  `/`, port 3000, no build stage, auto-deploy off, and exactly one copy runs.
  It has a directory mount of the server's `/run` at `/host-run`, for
  Docker's socket (isolated-sessions.md says why not the socket file). Made
  on 20 Dec 2026; the deploy skill's `apps.json` has it as `browser`, after
  the worker, so a deploy builds web, worker, then browser.
- **Content DB** (`ggtert73ireccs0ftyc32ooi`), Postgres 18, no public port,
  user and database both `content`. The deploy skill's scripts open a port on
  it for a minute at a time (`live-db.mjs`).
- **Both resources** build `develop` (commit `HEAD`) from the public GitHub
  repo with the root `Dockerfile`, base `/`, port 3000. Auto-deploy is off. The
  build stage was set through the API.
- **The website's build copies the server's fonts and sounds** into
  `.output/server/assets` after `vite build` (`scripts/web-server-assets.mjs`),
  because the website draws thumbnails and carousels with them and the image
  ships `.output` alone. Without it every thumbnail with words failed to
  download on live with "The thumbnail could not be drawn" (log: "The font
  this server renders words with is missing"), from launch until 7 Dec 2026.
  The worker's build does the same for its bundle (`worker-file-urls.mjs`).
- **DNS:** `A content.barelycompany.com` → 185.55.243.241, proxied by
  Cloudflare.

## Email, storage and the human check

- **Email:** `barelycompany.com` is already a Resend sending domain. Content
  has its own sending-only key, "Content", for that domain. The sender is
  `Content <hello@barelycompany.com>`.
- **Storage:** the R2 bucket `content`, Western Europe. Files are served from
  `https://content-media.barelycompany.com`.
- **The storage key** is the account token "Content storage (content bucket
  only)". On 1 Dec 2026 it wrote, read and deleted a file in `content`, and
  `video` and `pomoder` refused it.
- **CORS:** the bucket takes `PUT` from `https://content.barelycompany.com`
  with `content-type`, exposing `ETag`, because videos upload straight from
  the browser (the repo's `docs/shell/big-uploads.md`).
- **Turnstile:** the widget "Content", managed mode, for
  `content.barelycompany.com`.

## Every value

All run time on both resources, except where it says otherwise. The live
copies are in `apps/content/.env.live`, which git ignores.

| Value | Live setting |
| --- | --- |
| `CUSTOM_SHELL_DATABASE_URL` | Content DB's internal address |
| `CUSTOM_SHELL_APP_URL` | `https://content.barelycompany.com` |
| `CUSTOM_SHELL_APP_ORIGINS` | `https://content.barelycompany.com`, website only |
| `CUSTOM_SHELL_API_ENV` | `production` |
| `CUSTOM_SHELL_SECRET_ENCRYPTION_KEY` | Made once on 1 Dec 2026. Never change it: every saved key would become unreadable. |
| `CUSTOM_SHELL_RESEND_API_KEY`, `CUSTOM_SHELL_EMAIL_FROM` | The "Content" sending key, `Content <hello@barelycompany.com>` |
| `CUSTOM_SHELL_TURNSTILE_SITE_KEY`, `CUSTOM_SHELL_TURNSTILE_SECRET_KEY` | The "Content" widget |
| `CUSTOM_SHELL_R2_ACCOUNT_ID`, `_ACCESS_KEY_ID`, `_SECRET_ACCESS_KEY`, `_BUCKET_NAME`, `_PUBLIC_URL` | The `content` bucket and its own key |
| `APP` | `content`, build time, both |
| `WORKER_PACKAGES` | `ffmpeg yt-dlp`, build time, worker only |
| `WEB_PACKAGES` | `ffmpeg`, build time, website only: it draws a thumbnail's frame (saved-frames.md) |
| `PROMO_BROWSER_NETWORK` | `coolify`, website and Content Browser: the browsers run on server1 (browser/isolated-sessions.md) |
| `PROMO_BROWSER_PUBLIC_IP` | `185.55.243.241`, Content Browser only: where a viewer's computer sends the window's picture |
| `PROMO_DOCKER_SOCKET_PATH`, `DOCKER_HOST` | `/host-run/docker.sock` and `unix:///host-run/docker.sock`, Content Browser only: the server's Docker, through the `/run` mount |

Content Browser also gets every runtime value the worker has (the database,
the encryption key, R2 for profile backups, email and the rest), copied from
it, and the AI keys it needs are read from the database like the worker's.

The worker calls `ffmpeg`, `ffprobe` (renders) and `yt-dlp` (YT Channel
Tracker's and Research's keyless reads). The ffmpeg is whatever Alpine ships on
the day the worker is built, so a rebuild can bring a new major version. On
6 Dec 2026 a rebuild brought FFmpeg 9.1, which dropped
`-filter_complex_script`, and every export failed in seconds with "The
export could not be made". The renderer now passes its filter file as
`-/filter_complex`, which works from FFmpeg 7 on. After a worker rebuild,
check its log for "Unrecognized option".

**The worker may use at most 10GB of memory, with no swap.** On 6 Dec 2026
an export of the 31-minute 4K walk filled all 32GB on server1, and every app
there, Trade and Coolify included, stopped answering for two hours until
Tyler pressed Power Reset in Layer7's Manage Service page ("31.04 GB used",
the processor at 12%). The limit is Coolify's `limits_memory` and
`limits_memory_swap`, both `10g`, set through Coolify's API (the coolify-de
tool drops those two fields), and it takes effect on a restart. Over it, the
export alone is stopped and fails, and the rest of the server keeps running.
Check it in the worker with `cat /sys/fs/cgroup/memory.max`: 10737418240.
What used the memory was one 4K decoder per video clip, all open at once;
an export with more than three video clips now makes its picture in parts
([export-in-parts.md](export-in-parts.md)).

The browser program that opens profile browsers, reads Instagram and posts to
the networks is Content Browser on server1, since 20 Dec 2026. On a Mac it is
`npm run social:browser`, against that Mac's own database.

## Deploying

In `apps/content`, type `npm run deploy`. It pushes the branch to `develop`,
builds the website then the worker, checks
`https://content.barelycompany.com/api/health`, then copies the live left menu
down to this Mac. It never writes the live menu or the AI keys, which went in
once at launch. Add `-- --dry-run` to see the plan first.

## Checked before the first deploy

On Tyler's Mac on 1 Dec 2026, both images were built from the root
`Dockerfile` and run against an empty Postgres 18.

- **Website:** applied all 288 database changes, up to
  `0271_content_ig_account_tracker.sql`, answered `{"status":"ok"}` and read
  healthy.
- **Worker:** healthy, no errors in its log, FFmpeg 8.1.3, ffprobe 8.1.3 and
  yt-dlp 2026.11.23.

## Release record

| Date | Commit | Deployments | Notes |
| --- | --- | --- | --- |
| 1 Dec 2026 | `7e6747230` | web `rdbon1hapgcngcvtqpdc9kji` (about 29 min), worker `kdzd48son2yoisxni8vkd4gw` (1,389 s) | First launch. The website's first build ran past the deploy script's 25-minute watch and finished healthy on its own; the worker went next with `--only worker`. `create-admin.mjs` made typham2@gmail.com a verified admin, `copy-ai-keys.mjs` wrote the four AI keys, and the Six City project, 20 channels and 2 flows were copied from this Mac. Once the worker ran, Content's menu job added Projects and Anti Detect to the live menu, and `copy-menu.mjs` copied the live admin menu to this Mac. Then, for Tyler ("need same stylings"), this Mac's look went to live: Settings → Styling (the workspace's `styling`, 41 settings), and on his account the left menu width (144px) and his Projects and Anti Detect pages (the sky cover, page blocks, widgets, which Dashboards rows show). A deploy carries none of these; they are saved in the database. The left menu went the same way ("side bar has to match local"): the launch's `copy-menu.mjs` had written live's default menu over this Mac's, so Tyler's was rebuilt on both, Content with Projects and Anti Detect under it, and Platform with Admin and CRM, Automations and Settings under it, Video's shape, which Content's came from. |
| 6 Dec 2026 | `bbe896196` | web `ztrwxcsgdvyiwcvdum2tdtft`, worker `i2ev1xk5amy9vd6tbp6j5ybe` (536 s) | Exports again. The deploy of `a1fb521a7` (Features/03, 4K export) rebuilt the worker with FFmpeg 9.1, which dropped `-filter_complex_script`, and every export failed in seconds. This one ships the renderer's `-/filter_complex`; the new worker holds it and its log is clean. Every other ffmpeg and ffprobe option Content uses was checked on the worker's 9.1. drizzle/0291 and 0292 were applied by hand before. The left menu was not copied: this Mac runs on the live database. |
| 8 Dec 2026 | `e5da73e7c` | web `3eg0gquvbmcs4eyzz8nrvs61` (973 s), worker `jnzesuijsowpoysjbcen3jw9` (215 s) | The website gets ffmpeg (`WEB_PACKAGES=ffmpeg`, build time, on Content Web), so "Make a thumbnail from this frame" can draw its frame; until then live's log said "ffmpeg is not installed on this server" and the thumbnail had no picture. The website's log said "Database already up to date". Health 200. Not seen: a thumbnail made on live, since the browser check cannot sign in there. |
| 20 Dec 2026 | `4c1fc64c5` | web `q103frfroolrtglz4z34nzba` (about 52 min), worker `osyiyujifnqzhaynzaff0i28` (about 26 min), browser `fd5y3dtdm9zsgygsintkxpdz` (about 21 min) | Content Browser's first deploy: profile browsers run on server1 (browser/isolated-sessions.md). Web and worker both ran past the script's 25-minute watch and finished healthy on their own, so the script was run again with `--only`. drizzle/0318 applied by the website. The browser image took about 15 minutes to build on the first start. Two old jobs had waited on live since 10 and 14 December, an email read and an Open, and both ran. The left menu was already the same. Checked on the live site: the Six city window (see the task Features/12). |

### What the first live check covered, 1 Dec 2026

Playwright, signed in as Tyler, nothing pressed that changes data.

- **As a visitor:** the home page loads in a secure context, and plain
  `http://` redirects to `https://`.
- **Signed in:** the session cookie is Secure and HttpOnly. Projects (Six
  City), YT Channel Tracker (the 20 channels with ratings, earnings and last
  runs, and the live sample), Flow (both flows), Anti Detect and Settings → AI
  (all four keys set) open with no page errors.
- **The left menu:** Content (Projects, with Anti Detect under it) and
  Platform (Admin, with CRM, Automations and Settings under it), the same as
  this Mac. At the first launch the menu and the look go from this Mac to
  live, not the other way: live starts with the shell's defaults.
- **Found, not fixed:**
  - The site's name reads "My project", the shell's default. It is a saved
    setting (Settings → General).
  - At 1440 the Tools block's names break a letter at a time ("YT Ch an ne l"):
    live's left menu is wider than this Mac's, so the left panel is narrower.
- **Not yet tried on live:** an upload, an export, an emailed link, a YT
  Channel Tracker read, and anything through the browser program.
