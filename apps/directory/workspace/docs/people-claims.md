# People looking after their own page

Somebody can ask for the page about them, change what it says, get messages, buy
a featured spot and put a badge on their own website. Visitors can suggest a
person, and an admin can invite one. An admin says yes to every claim, change
and suggestion.

## "Is this you?"

- **It is on every page nobody looks after,** while Claims is on in
  Listings' left ⋮. Somebody who passed away has none. Somebody retired or
  moved away does.
- **It needs an account and a proven email.** The site sends a link to the
  address they type. That address is shown to the admin and never on the page.
- **One approved claim to a page.** An approved claim can't be taken back by an
  admin, the same as a listing's.
- **5 claim emails an hour for one account.**

## "This is me", for a listing's owner

An owner with an approved claim on a listing gets "This is me" on the people who
work there, in the business dashboard and on the person's page.

- **No second email.** The listing's claim proved them already. It still waits for
  an admin, and it says which listing proved it.
- **Once they have asked for a page or hold one on that site,** it offers nobody
  else there.
- **The site never does this by itself,** because that would tell visitors who
  owns a listing.

## Changing the page

The business dashboard has a "Your page" card.

- **They can change everything but** their roles, the address, Featured, and
  whether the page is up. Other names, places, areas and the site's own fields
  are included.
- **Every change waits for an admin,** who sees the old answer crossed out over
  the new one. Sending again replaces the one that waits, and carries what was in
  it. They can withdraw it.
- **A place they add must be a published listing** of that site, or a typed name
  and address.
- **What they are never shown stays:** a place on a draft listing, and answers to
  fields of a role they don't hold.
- **A listing deleted while the change waits** is dropped from it, and the rest
  goes through.
- **20 changes an hour for one account.**
- **They see their own views,** as an owner does.

## Suggest a person

`/add-person`. It needs the Suggest a person page on in Settings → Public pages,
and Suggestions on in People's left ⋮.

- **A visitor's suggestion becomes a draft** for the admin to finish. The sender
  hears it was accepted.
- **"This is me" at the top** opens the boxes for a photo and a phone number.
  Approving one publishes the page, and the page is theirs (Tyler, 29 Dec 2026).
  It is handed over when an account with that same confirmed address opens My
  listings.
- **Nothing reaches the admin until the email is confirmed.** One never confirmed
  is deleted 4 days after its link runs out, its photo too.
- **Limits:** 5 an hour for one visitor, 3 for one email address, 30 for the
  whole site, and 3 more links an hour.
- **A photo is checked by its contents,** and a rejected suggestion's photo is
  deleted.

## Invitations

People, ⋮ after the tabs, Invitations.

- **Who is listed:** published, unclaimed people with a private email.
- **An admin sends each one,** by a click or with Select, after a question that
  names who gets it.
- **The email has two links:** look after the page, or ask for it to come down.
- **The same address is never invited twice for one page.** An invitation whose
  email failed can be tried again.
- **Whoever opts out is never written to again,** here or in Invitations. The two
  share one list.
- **It waits** until the People page is open to everyone and claims are on,
  because the links would open nothing.

## Messages

- **Off until an admin turns it on,** as Messages in People's left ⋮. It shows
  only on a page somebody looks after.
- **The person can turn it off** in the business dashboard. It counts at once.
- **The limits, the human check and the 30 days** are Message the owner's
  (`message-the-owner.md`).

## Featured people

- **An admin's switch is free** and has no end date.
- **A plan for People** is made with the site's other featured plans, with a price
  and days. Only somebody who looks after their page can buy one, in the business dashboard.
  The money goes to the site's own Stripe account.
- **Featured people lead** the People page, its groups and the role pages, with a
  "Featured" tag. The home page rows keep the order picked there.
- **A paid spot ends with no refund** when they leave the lists or an admin ends
  it.
- **The list** is in the ⋮ after the tabs.

## The badge

- **Off until an admin turns it on,** as Badges in People's left ⋮.
- **Somebody copies it from the business dashboard,** light or dark. It shows the photo, or
  initials on the main role's colour, the name and the site's name, and links to
  the page (`embeddable-listing-badge.md`).
- **Off the lists or unpublished,** it answers not found.

## Where it lives

- `src/server/directory-people/`: `claims.ts`, `person-edits.ts`, `own-pages.ts`,
  `suggestions.ts`, `invitations.ts`, `messages.ts`, `featured-people.ts`.
- `src/components/directory-people/own-person-page.tsx`: "Your page".
- `src/lib/directory-people/person-owner.ts`: the list of what they may change.
- Public doors and why each is open: `src/app/open-endpoints.ts`.
