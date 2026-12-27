# Security

The account, role, and billing behaviour summarised here is documented in full
in `saas-foundation.md`.

## Accounts and sessions

- **An account belongs to the site it was made on** (Tyler, 13 Dec 2026,
  directory task 50: "Members only"). A member who signs up on one site has
  an account on that site and no other, and the same address can sign up on a
  second site as a separate account with its own password, plan and
  membership. Admins are the exception: an admin's account has no site, runs
  every site, and is found on all of them.
  - `users.site_id` holds the site, null for an admin. An address is unique on
    each site and once among admins (two partial unique indexes,
    `ux_users_site_email` and `ux_users_email_without_site`).
  - **Every way in looks on the visited site only:** signing up, the password
    form, a sign-in link, a password reset, Google and a passkey. Each finds
    the address's account on the site the request is on, or an admin's
    (`findUserByEmail` and `accountOnSite` in `src/server/auth/security.ts`).
    So one site's password never signs in on another, and a reset asked for on
    one site never touches another site's account. A link or passkey from one
    site used on another's address is refused as unknown. A set-password link
    (the one an admin's or an app's invite sends) opened on another site's
    address still sets the password, but signs the account in only on its own
    site (`accountSignsInOn`).
  - **The visited site** is the site whose address the request came in on
    (`visitorAccountSiteId` in `src/server/workspaces/for-request.ts`). The
    deployment's own address, and an address that is no site's, stand for
    the oldest site, as the public pages already do, so a member of another
    site cannot sign in there, and an admin can.
  - **A deployment serving one site** (no `CUSTOM_SHELL_WORKSPACE_BASE_DOMAIN`)
    puts every member on its oldest site, because every address is that site
    there. An admin working in a second site record still adds, demotes and
    lists members on the oldest (`memberSiteFor`); a member placed anywhere
    else could never sign in.
  - **Google** always returns people to the deployment's own address, so a
    Google sign-in is the oldest site's on a multisite app. A Google account
    may link to one account on each site. Started on a site's own address,
    the trip cannot finish: its cookie stays on that address and Google
    returns to the other, so the sign-in page reports a failed Google sign-in.
    That was so before accounts had a site.
  - **An admin can be found on every site, so an admin's address must be free
    everywhere**, and when an admin and a member share an address on a site,
    the admin's account is the one found. Making a member an admin clears
    their site, and is refused while another site has an account with the
    same address. An admin moved to any other role joins the site the admin
    making the change has open.
  - **An account an admin adds** on the People page, or an app's own invite
    makes through `inviteAccount`, belongs to the site the admin or inviter
    has open, and to the oldest site when they have none open. The site is a
    required argument of both, so no caller can leave it out.
  - **A paid plan belongs to the account** and so to its site: Stripe is told
    the account's id, never matched by email.
  - **Whose people a site has:** the People list shows the open site's members
    and the admins, and an account audience holds the site's own members
    (`src/server/people/workspace-users.ts`). An account with no site counts
    on the site it has open, or the oldest one, as every account did before.
    A member's sign-up, confirmation and plan events start the flows of the
    member's own site (`src/server/automations/member-events.ts`).
  - **Accounts that existed before** were each given the site they did the
    most on, read from every table that holds both a person and a site, and
    the oldest site when they did nothing there or as much on two (Tyler:
    "Most used site"; migration `0124_custom_shell_accounts_per_site.sql`).
    That happens only on a deployment serving several sites; on one serving
    one site every member went to the oldest. The migration runner tells
    migrations which it is (`custom_shell.multisite`, set in
    `scripts/migrations.mjs` from the same setting the server reads).
  - **Members were signed out once** on a deployment serving several sites,
    when the migration ran, because a session from before could be on another
    site's address. Admins stayed signed in, and so did everyone on a
    deployment serving one site.
  - **A one-site app behaves as before:** every member is on its one site, and
    every request is on that site.
  - Sessions need no site check of their own: the session cookie is set for
    the exact address that signed in and is never sent to another site's
    address, and members' sessions from before accounts had a site were
    ended wherever there is more than one site.
- Passwords are hashed with argon2id. Only the hash is ever stored.
- A session is a random token in an httpOnly cookie; only its SHA-256 hash is
  stored. `Secure` is set over HTTPS and left off in plain-http development so
  the embedded preview can sign in.
- One person per page load. When the signed-in pages find somebody else signed in
  than the last person this tab drew them for, they load the whole site again, to
  the page that person was going to. Nothing the last person left in the tab, such
  as a remembered left page or words whose save failed, is shown to the next one
  or saved into their account. Coming back from a public page always asks who is
  signed in before anything is drawn. A tab left open while somebody else signs in
  on another tab finds out the next time it checks, which it does at most once a
  minute as pages are opened. Until then it still shows the last person's pages,
  and what is typed there is sent as the person signed in now. The same person
  signing back in after their session ran out keeps everything. The rule is
  `src/lib/nav/tab-person.ts`, asked by `src/routes/_authenticated.tsx`, so
  anything new kept in a tab's memory needs no care of its own.
- Sign-in refuses accounts that are unverified, suspended, or marked for
  deletion. Suspending someone deletes their sessions, and a suspended account
  is treated as signed out even on a session that has not expired.
- Deleting an account marks it instead of removing it, deletes its sessions, and
  starts a 30-day restore window. Nothing signs in to a marked account through
  any route — the password form, a sign-in link, and Google all refuse it — and
  a change-email link stops working too.
- Bringing it back is a second, deliberate act. The sign-in page offers "Restore
  my account" after refusing, and that button sends the same password again with
  a flag; nothing else sets it, so a routine sign-in can never undo a deletion by
  accident. An account an admin deleted is refused even then, because a member
  must not be able to reverse a moderation decision — `users.deleted_by` is what
  tells the two apart.
- Once the window passes the row is really deleted and everything hanging off it
  goes with it. There is no background job, so the purge runs on registration
  and on sign-in; an admin can also delete a marked account a second time to
  remove it immediately.
- An account an admin adds normally has no password, and the emailed link both
  sets one and proves the address. An admin who types a password in the Add
  account modal replaces that link: the password is hashed the same way, it is
  refused if it appears in a known breach, and the address is marked verified at
  once, because sign-in refuses an unverified account and no link is sent that
  could prove it. Handing the password to the person is then the admin's job.
- Verification, password-reset, sign-in and email-change links are single-use,
  expiring tokens; only their hash is stored. Completing a reset signs out every
  session.
- A sign-in link lasts 15 minutes, the shortest of the three, because it hands
  over the account outright. Opening one proves the address works, so it also
  verifies an account that had never confirmed its email. Suspended accounts are
  sent no link and are refused if they present one issued earlier.
- A link is spent by the request that signs the browser in, not by opening its
  address, so a mail scanner following the link cannot burn it.
- Changing a password keeps the current session and drops all the others.
- Changing the email address asks for the current password whenever the account
  has one, because a stolen session would otherwise be enough to take an account
  over: move the address, then ask that address for a password reset. The link
  goes to the new address and lasts 24 hours; nothing about the account changes
  until it is opened, and uniqueness is checked again at that moment. An admin
  looking at the app as a member cannot change either account's address — they
  have to leave that view first.

## Signing in with Google

- The button only appears when both Google keys are set, so nothing is offered
  that this server cannot finish.
- The trip out to Google carries a random `state` and a PKCE secret, both kept
  in a ten-minute httpOnly cookie. The callback refuses anything whose `state`
  does not match that cookie, and the cookie is cleared as it is read, so one
  trip can complete at most one sign-in.
- The code is traded for tokens by this server over HTTPS, authenticated with
  the client secret. The id token is read without a signature check because it
  never touched the browser; its audience is checked all the same.
- An address Google has not confirmed is refused. Everything else rests on the
  address being proven.
- A Google account that has been here before is found by Google's permanent id
  for it, not the email, so changing the address there does not create a second
  account. Otherwise the confirmed address decides: it joins the account that
  already holds it, or a new one is created. Both look on the visited site
  only, as every way in does (see "An account belongs to the site it was made
  on" above), so one Google account may be linked to one account on each site.
- Suspended accounts are refused exactly as the password form refuses them, and
  the callback is rate limited per IP like the other sign-in paths.
- An account created this way has no password at all — the column is null, not a
  hash nobody knows. It can set one from Account → Security, where the signed-in
  session is the proof of identity, and deleting it asks for the account's own
  email address instead of a password.

## Abuse limits

Sign-in, registration, password reset, sign-in links, and verification resends
are limited per IP in the `rate_limits` table, so limits survive a restart.
Password reset, sign-in links, and verification resend always report success, so
none of them can be used to discover which email addresses have accounts.
Asking for an email change is limited per account rather than per IP — what that
endpoint could be abused for is mailing strangers, and the account is who would
be doing it — while confirming one is limited per IP like the other link
landings.

## Authorization

- Every server function starts with `requireUser()` or `requireAdmin()`.
- `/admin/*` is gated once by its layout route, and every admin server function
  checks again on its own. Neither relies on the other.
- Members never see admin navigation: entries can be marked admin-only, and any
  link to an `/admin` page is filtered out for members regardless of what is
  stored in their workspace settings.
- Admin actions cannot remove the last admin, and are recorded in
  `admin_audit_logs`.

## Requests

- Every mutation calls `requireAppOrigin()`, which checks the browser Origin
  header against the configured origins.
- The Stripe webhook is the one exception: Stripe is a server and sends no
  Origin, so the request is authenticated by verifying the signature over the
  raw body. Events are recorded by id, so a replay changes nothing.

## Payments

- Prices come from the plan row and the Stripe price id on it. The browser only
  sends a plan slug and a billing period, never an amount or a price id.
- Card details are never handled by this app: payment happens on Stripe Checkout
  and card changes happen in the Stripe billing portal.
- Stripe secret and webhook keys are server-only environment variables.

## Media

Uploads are type and size checked, SVG is sanitized before it is served, and
private files are streamed only to their owner.

- **The first bytes must match the type claimed.** `validateMediaContent` in
  `src/server/media/library.ts` refuses a file whose opening bytes are not the
  format its type says, with "File content does not match the selected media
  type."
- **Sound is checked too, since 30 Oct 2026.** Before then the check knew
  pictures and video but no sound format, so every sound upload was refused.
  Each sound type is now matched by its own mark: an ID3 tag or a frame sync
  for MP3, RIFF and WAVE for WAV, OggS for Ogg, the Matroska mark for WebM,
  `ftyp` for MP4 and M4A, and a frame sync for bare AAC. `audio/x-m4a`, what
  macOS and Chrome call an .m4a file, joined the allowed types at the same
  time. The tests are in `src/server/custom-shell.test.ts`, under "validates
  media types, sizes, filenames, and alt text".
