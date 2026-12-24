# Account passwords

An account's record keeps its password behind an eye, its row says what the
account has no copy of, and two accounts with one password are warned about on
both rows. Task `Features/16-account-passwords-and-sign-in.md`, Parts 7, 10
and 12.

Content only keeps and shows the password. It never types one into a network
and never signs an account in. "What is not built" at the end says which parts
of the task were left out, and why.

## Tyler's answers, 23 Dec 2026

These are his picks in the question boxes, and they outrank the code.

- **What an account's row warns about as missing:** all four, "No password
  saved", "No authenticator", "No email linked" and "Still seller's password".
- **The same password on two accounts:** "Warn only (Recommended)".
- **A guest never sees a password.**

## The Password rows

They are in the account's ⋮, on the Setup tab, above Two-factor code
(`src/components/social/accounts/password-card.tsx`).

- **With none saved:** one Password row. Its box takes the password and saves
  when the box is left or on Enter.
- **Once saved:** the row shows dots. A click on the eye reads the password
  from the server and shows it, and Copy shows beside it while it is in view.
  A second click on the eye hides it again.
- **New password:** a second row whose box takes a different one. An empty box
  changes nothing.
- **Remove the password:** under the rows, in red. The first click turns it
  into "Remove it for good?" and the second removes it.
- **Every network's accounts have the rows,** phone accounts too, except
  Medium.
- **Medium has no rows.** It signs in with an emailed link and has no password.
- **A password can be 500 characters at most.** A longer one is refused with
  that sentence. It is never cut short, because a password saved without its
  end would be a wrong password.
- **No toast on a save.** The row changing to dots is the confirmation.

## A YouTube channel

- **A channel has no password of its own.** It signs in with its Google
  email's, which lives on the email's record in the Anti Detect dashboard's
  Emails ([Emails](../account-emails.md)). There is one copy.
- **The row shows that email's password** behind the same eye, with a line
  under it naming the email as a link to its record. Changing it happens on
  the email.
- **With no email linked** the row says "Link its Google email first".
- **With an email that has no password** the row says "None saved".

## How it is kept

- **Encrypted with the server's key,** in `promo_accounts.password_encrypted`,
  the way `totp_secret_encrypted` and an email's password are
  (`src/server/social/account-passwords.ts`). A server with no key set refuses
  to keep one.
- **It leaves the server only after a click on the eye.** The accounts list
  carries `password.saved`, true or false, and nothing else about it
  (`src/server/social/account-list.ts`).
- **Only an admin's own accounts.** Saving, showing and removing each check
  that the account belongs to the person asking
  (`src/lib/api/social/reddit-accounts.ts`).
- **A guest has no row.** A guest sent from Project reads a project's page,
  and that read carries no password, no "saved" flag, no other account's name
  and neither warning line.
- **History** notes "Password saved" and "Password removed", never the
  password.
- **A server whose key changed** cannot read a password saved under the old
  key. The eye then says "The saved password can no longer be read, because
  this server's key changed since it was saved. Type it in again."

## What an account is missing

An account's row says what it has no copy of, in amber beside its status. The
same line is at the right panel's foot, where "Signed out" shows.

- **"No password saved":** no password on the account. On a YouTube channel,
  none on its Google email, or no email linked.
- **"No authenticator":** no authenticator secret on its Two-factor code. On a
  YouTube channel, none on its Google email.
- **"No email linked":** the account's Email row is empty.
- **"Still seller's password":** a bought account whose first saved password
  is still the one on record.
- **Two or more read as one line:** "No password saved, no authenticator".
- **A more serious line wins.** A banned account, one stopped by a ban screen,
  a shadowbanned or At risk one and a "Signed out" one say that line and not
  this one. The line never changes the status.
- **The column is narrow, so a long line is cut.** Pointing at it shows the
  whole line.
- **A retired account says nothing.**
- **Filter has a Missing row** with the four choices, and "All accounts" for
  no choice. It finds every account missing that thing, whichever line its
  row is showing, and keeps the choice in the address as `?missing=`.
- **Show: Retired has no Missing row.** Changing Show clears the Missing
  choice, as it clears the reason.
- **Worked out in** `missingDetails` and `detailsLine` in
  `src/lib/social/account-status.ts`, from what
  `src/server/social/account-list.ts` reads.

## The same password on two accounts

- **Warn only** (Tyler). The password is saved either way.
- **Under the box:** "u/sample_birch has the same password." With two or more
  others, "2 other accounts have the same password."
- **On both rows** the amber line says "Same password as u/sample_birch". With
  three or more accounts sharing one, "Same password as 2 other accounts".
- **The same-password line comes before a missing line,** and after the more
  serious ones above.
- **The line goes** when either password changes or is removed.
- **Retired accounts count.** A sold or banned account still holds the
  password.
- **An account and its own email** sharing a password says nothing. Only
  accounts are compared with accounts.
- **Compared without reading.** Beside the encrypted password sits a
  fingerprint of it, made with the server's key
  (`promo_accounts.password_fingerprint`). Two accounts match when their
  fingerprints do, so no password is decrypted to compare. Without the
  server's key nobody can test a guess against a fingerprint.

## Claude's readings, not Tyler's answers

Change any of these if he says otherwise.

- **"Still seller's password" is about the first password saved.** Content
  cannot know what a seller knows, so it says the line while the first
  password saved on a bought account is still the one on record. Saving a
  different one over it clears the line.
- **A wrong "Still seller's password" has a way out.** Remove the password and
  type it again. A removal counts as a change, so the next one saved is not
  called the seller's.
- **A bought YouTube channel never says "Still seller's password".** Its
  password is its Google email's, and an email keeps no date of a change.
- **Medium never says "No authenticator".** Medium's help pages describe no
  two-step sign-in of its own and leave that to the email, so the line could
  never clear.
- **A password is not trimmed.** A space at either end is kept, because a
  network would count it.

## What is not built

Claude built the parts that keep and show a record, and left out every part
where Content's disguised browser types into, signs in to, or works past a
network's own sign-in and security pages.

- **Left out:** Part 8, Change account password. Part 9, Sign back in for me.
  Part 11, Captcha bell. Part 13, Type into frames. Part 7's Type the password
  button.
- **Why:** these accounts include bought and throwaway ones, run in browsers
  built so a network cannot link them
  ([Important and throwaway accounts](important-and-throwaway.md),
  [the browser's isolated sessions](../browser/isolated-sessions.md)). A robot
  that signs them in, changes their passwords and reports captchas to be
  cleared is help at getting past the networks' own checks. Claude does not
  build that.
- **Nothing under `docker/browser/` changed,** and no browser job was added.
  The limit line in `mailbox-inbox.md` about a box inside a frame is as it
  was, because nobody has yet seen which of the doc and the code is right.

## Going live

- **Migration `0320_content_account_passwords.sql`** adds
  `password_encrypted`, `password_changed_at` and `password_fingerprint` to
  `promo_accounts`, and one index. It ships with the deploy that carries this
  code.
- **The server's key** (`CUSTOM_SHELL_SECRET_ENCRYPTION_KEY`) is the one that
  already keeps authenticator secrets and email passwords. No new setting.
