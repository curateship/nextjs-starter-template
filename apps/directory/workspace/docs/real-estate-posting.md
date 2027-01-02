# Who posts properties, and what they pay

Three kinds of people can put a property on a site: its admin, an agent who
looks after a listing, and an owner or landlord with no account. An admin reads
every property and every change somebody else sends before it shows. Task
real-estate/01, Parts 10 to 14. `real-estate.md` covers the property itself.

## Tyler's rules (22 Dec 2026)

- **Which listings may add properties:** "Only the Types you tick".
- **How many are free:** "2, as jobs". The count is per listing and can be
  changed in Settings.
- **Somebody with no listing:** "Pays from the first".
- **A waiting property is answered as it was sent.** The admin approves it,
  turns it down or deletes it, and does not edit it.

## The settings

They are in the left ⋮ of the Real estate dashboard, under Properties from
owners. **Who can add** holds the first two, **Property fees** the prices, the
free ones and the currency, and **Payment rate** is a row of its own. Each saves
itself (`dashboard-settings.md`).

- **Who can add:** a tick for each of the site's listing Types.
  None ticked means only the admin adds properties.
- **Free properties for each listing:** 2 to start with, from 0 to 100.
- **Price, for sale** and **Price, for rent:** what one more property costs.
  Empty means that kind cannot be bought. The least is $0.50, which is the
  least Stripe takes.
- **Currency:** three letters, CAD to start with. Both prices are charged in
  it.
- **Stripe keys decide whether a price works.** The keys are saved in Settings
  → Payments. With no keys, a listing stops at its free properties and the
  public form is off.
- **An answer that can't be saved turns its box red,** with the reason under
  it, until it is put right. Nothing is saved for that box until then.
- **If they can't be read,** the ⋮ says so with Try again.
- **Payment rate:** the yearly rate a property
  for sale starts its monthly payment estimate from. Empty means no page shows
  an estimate (`real-estate-property-page.md`).
- **Copying a site** copies these answers, with the copy's own Types ticked.

## An agent's properties

- **Where:** the business dashboard shows a card "Properties at <listing>" under the
  listing's jobs. A listing gets the card when its Type is ticked, or when it
  already has properties.
- **Add property** opens a window with the property's own boxes and a card
  "Who is advertising it". "Where it is" has the street address, the unit, a
  Neighbourhood box and the tick "Hide the exact address"
  (`real-estate-finding.md`). The Post a property form has the same two.
- **What Ontario asks of an agent's ad:** the brokerage's registered name, the
  agent's title, and the tick "The owner agreed in writing to this ad." The
  window refuses to send without all three. The titles are Salesperson, Sales
  representative, Real estate agent, Broker and Broker of record.
- **The brokerage and the title show on the property's page,** under the
  listing's name.
- **Pictures** come from the agent's own uploads. A picture from another
  account is refused.
- **A building** has an Add units button in a rental's window. The agent sends
  the whole list of units, and the building's rent is its cheapest free unit's.
- **The price is said above Send for approval,** before anything is sent:
  "This is your third property. It costs $40 for 90 days, paid after we
  approve it."
- **What counts toward the free ones:** the listing's properties that are
  active, waiting, or approved and waiting for payment. Ended and refused ones
  do not count, and neither do the admin's own.
- **A refused send goes to the first box that is wrong,** in the order the
  window shows them, with the reason under each wrong box. A box with a limit
  says how much is left.
- **Rental answers survive a wrong pick.** Clicking For sale hides the lease,
  the pets, the furniture, the day it is free from and what the rent includes.
  Clicking For rent again brings them back as they were, on Post a property
  too. A sale never sends them, and a wrong one that is hidden never stops it.
  The admin's own property record saves itself, so there they are cleared.
- **20 sends an hour** is the most one account can make.

## What an agent can do with each property

- **Waiting for approval:** Withdraw, which asks first. The property is
  deleted and leaves the admin's Waiting tab. The pictures stay in the
  agent's own uploads. Its days start at the approval.
- **Not approved:** Fix opens it to put right and send again. The admin's note
  shows on the row.
- **Approved, waiting for payment:** Pay $40 goes to Stripe's own page.
- **Active:** Change, Mark as sold or Mark as rented, and Take it down. Also
  "Open houses and viewing times", which the agent sets with no review.
- **Active, and the site sells featured properties:** "Feature this
  property" opens the plans with their prices. It reads "Featured now" while
  a spot runs (`real-estate-featured.md`). Somebody who posted through the
  form has no such button.
- **Active or ended:** how many views its page has had, and buttons for its
  enquiries, viewings and rental applications (`real-estate-enquiries.md`).
- **A change to an active property waits beside it.** The property on the site
  stays as it is until the change is approved. One change waits at a time, a
  change adds no days, and a change costs nothing.
- **While a change waits** the row has Withdraw change in place of Change.
  Withdrawing drops the change, and the property on the site stays as it is.
- **Withdrawing and approving at the same moment:** one of them wins. A
  property the admin has just answered is not deleted, and the agent is told
  it is no longer waiting.
- **The clicked button spins,** on its own row only. A screen reader hears
  each button with its property's name, "Fix Garden suite on Shaw".
- **Ended:** Post again sends a copy for approval. The ended one stays as it
  is. One that is shown as sold or rented on the site also has **Stop showing
  it as sold** or **Stop showing it as rented**.
- **A Type that is unticked later** keeps its listings' properties until they
  end. The card says the site no longer takes new ones.

## Post a property, for an owner or a landlord

- **Where:** `/post-a-property`, reached from the "Post a property" button on
  the Real estate page. It needs no account.
- **When it is on:** the page's own switch and the Real estate page's are both
  on, a price is set for at least one kind, and Stripe keys are saved.
  Otherwise the page does not exist and the button is not shown.
- **What it asks:** the property's boxes, up to 10 photos, the poster's name
  and email, and the tick "I own this property, or I am its landlord."
- **It is not for agents.** The page says an agent claims their listing and
  posts from the business dashboard, so an agent's ad always carries what Ontario asks.
- **Photos** are JPG, PNG or WebP, up to 5 MB each. The first is the main
  photo. The server checks each file really is a picture.
- **Some pictures can't be used:** the good ones picked with them are kept, up
  to the room there is. The message names each one left out and why.
- **A refused send goes to the first box that is wrong,** as the agent's window
  does. A box with a limit says how much is left.
- **Cancel asks "Leave this form?"** once something was typed or a photo
  picked, with Leave and Keep editing. An untouched form leaves at once.
- **The price is said above Send property:** "For sale: $40 for 90 days, paid
  after we approve it."
- **Enquiries go to the poster's email.** Visitors never see the address.
- **Spam:** a hidden box that only a bot fills, and the human check when the
  site has one. The same property sent twice within a day is taken once.
- **Three limits, each over an hour:** five sends from one visitor, five to
  one email address, and thirty for the whole site. The email one is there
  because every send emails that address a link, so the form must not be a
  way to fill a stranger's inbox. The site one stops a burst of mail going
  out under the site's own sender.

## Confirming the email

- **Sending the form reaches nobody yet.** The poster gets an email with a
  link, and the page says "Check your email".
- **If that email cannot be sent,** the form says so and the property is not
  kept, photos included. The poster sends the form again.
- **The link works once, for 3 days.** Clicking it puts the property under
  Waiting and emails the site's admins. The page that opens has "Open my
  property", which goes to the private page below.
- **"Send it again"** is on the "Check your email" card. It makes a new link
  and emails it, and the card says "Sent again to" the address. The old link
  stops working once the new email has gone. If that email fails, the old link
  still works.
- **Send it again works three times an hour** for one email address. Its
  answer is the same whether or not a property waits for that address, so it
  never tells a stranger who posted.
- **Until then the property is in no list,** not even a tab of the admin's
  dashboard.
- **A property nobody confirms is deleted** with its photos, 4 days after its
  link runs out.

## The private link

Somebody with no account looks after their property from one private page,
`/real-estate/manage`, whose link is in each email about the property.

- **What the page shows:** where the property stands and what happens next.
- **What it can do:** Withdraw while the property waits for the admin, Pay
  when it is approved, Mark as sold or Mark as rented and Take it down when it
  is active, Send it again when it went unpaid, and Stop showing it as sold or
  rented once it is shown that way.
- **Withdraw asks first,** then deletes the property with its photos. The page
  then says it is withdrawn, and the link opens nothing after that.
- **It cannot edit the property.** A poster who needs a change takes the
  property down and sends it again, or asks the admin.
- **The link is the key.** Anybody holding it can do the same, and the page
  says so. Search engines are told not to list it.
- **A new link ends the old ones.** The admin's ⋮ on a property from the form
  has "Email a new private link", for a poster who lost theirs or shared it.
- **How it is made:** the link is signed with a value kept on the property, so
  the link itself is stored nowhere. It works only on the property's own site.

## Approving, and paying

- **The admin sees who sent it.** A waiting property and a waiting change have
  a "Posted by" line with the sender's name and an email link. The ⋮ says it
  too, with how it came in.
- **The same address twice:** a waiting property says so when another one on
  the site has the same address and unit, active or waiting. The note warns
  and stops nothing.
- **Approving a free property** puts it up, and its days start.
- **Approving one its poster pays for** fixes the price and makes it "Waiting
  for payment". It stays under the Waiting tab, and the poster is emailed a
  Pay button.
- **The price is the one in Settings at the approval.** Changing the price
  afterwards moves nobody's bill.
- **Paying puts it up at once,** for 90 or 30 days from the payment.
- **A payment counts once.** Stripe tells the site, and the poster's return
  from Stripe tells it too. Whichever arrives first puts the property up, and
  the other changes nothing and sends no second email.
- **Unpaid for 14 days:** the property comes off the Waiting tab, nothing is
  charged, and the poster is emailed. They can send it again, and it is read
  again.
- **A payment that arrives late still counts.** If the Stripe page was open
  when the 14 days ran out and the poster pays on it, the property goes up.
- **Before a property is sent again, its old Stripe page is closed,** so it
  cannot be paid for twice.
- **The page after paying,** `/real-estate/paid`, says the property is up. If
  Stripe has not confirmed yet it says so and has Check again.

## Keeping a paid property up

- **Keep it up costs the price again** for a property its poster paid for. The
  page names the price, on the button too: "Keep it up for $15".
- **The days are added when the payment arrives,** once, however many times
  Stripe says so.
- **A free property is kept up free,** as before.

## The emails

Each goes to the agent's account address or the form poster's own.

- **Confirm your email:** the form's link.
- **Approved, not approved, and the same two for a change:** a refusal carries
  the admin's note.
- **Approved and waiting for payment:** the price and the Pay button.
- **It is on the site,** after a payment.
- **It was not paid for,** after the 14 days.
- **Your new private link.**
- **The reminder a week before the end.**
- **When an email cannot be sent,** the admin's dashboard says so in amber
  after an answer, because the answer itself was saved. The admin can then
  tell the poster.

## Inviting agents

Admin → Listings → Invitations can send a second invitation, to post properties.

- **Who can get it:** a listing with an email address whose Type is ticked.
- **What it says:** that the listing's owner can post properties on the site,
  and how many are free.
- **It is kept apart from the invitation to claim.** A listing can get each
  once, and the right panel and the send history say which one went.
- **The same opt-out covers both.**

## Edge cases

- **Two sites:** a claim, a Type, a price and a private link all work on their
  own site only.
- **A listing that is closed** cannot send a property. One that is still a
  draft can: the agent has a claim on it, and an admin reads the property
  before it goes up. The property's page does not link to a draft listing.
- **The Real estate page switched off:** nothing can be sent, and the card
  says why.
- **A property deleted while its Stripe page is open:** the Stripe page is
  closed first, so nobody pays for a property that is gone. The same happens
  when its listing is deleted or closed for good.
- **A Keep it up payment page left open** is closed the same way when its
  property is deleted, marked sold or rented, or taken down, so nobody pays
  to keep up a property that has ended.
- **A property paid for in the same moment it is deleted** is kept and goes
  up. The admin's delete says one was not deleted.

## Where it lives

- `drizzle/0177_cms_real_estate_posting.sql`: the new columns and the two
  settings tables.
- `src/server/real-estate/settings.ts`: the settings, and which listings may
  post.
- `src/server/real-estate/owner-real-estate.ts`: an agent's sends and changes.
- `src/server/real-estate/submissions.ts`: the form, the confirm link and the
  private link.
- `src/server/real-estate/posting-fee.ts`: what the next property costs, and
  the payment.
- `src/server/real-estate/decisions.ts`: the approval with its emails, what
  Stripe's message does, and the admin's delete.
- `src/server/real-estate/posting-site.ts`: whether a site takes properties
  through the form. It is a server file on purpose. A helper exported from a
  file in `src/lib/api` is sent to the browser with everything it imports, and
  the browser cannot run database code.
- `src/lib/api/real-estate/owner.ts`, `posting.ts` and `settings.ts`: the
  doors. The form's doors are in `src/app/open-endpoints.ts` with a reason
  each.
- `src/routes/post-a-property.tsx`, `real-estate_.manage.tsx` and
  `real-estate_.paid.tsx`: the three pages.
- `src/lib/real-estate/poster-problems.ts`: what is wrong with an agent's
  window or the public form, in the order the boxes are drawn.
- `src/lib/real-estate/picked-files.ts`: which picked files are kept and which
  are named as left out. Apply to rent uses it too.
- **Tests:** `owner-real-estate.test.ts`, `submissions.test.ts` and
  `posting-fee.test.ts` in `src/server/real-estate/`, `poster-problems.test.ts`
  beside its file, `verify-link.test.ts` in `src/server/directory/`,
  `real-estate-settings-card.test.tsx` and `posters-own-pages.test.tsx` (My
  listings and the private page) in `src/components/real-estate/`, and
  `visitor-forms.test.tsx` in its `public/`.

## Trying it

The local site Eat Drink Toronto has samples. The listing 43 Down has the Type
"Real estate agent", which is ticked, and the local test account looks after
it. The local database has no Stripe keys, so a Pay button answers "This site
can't take a payment right now" and the public form is off until keys are
saved in Settings → Payments.

1. Open http://localhost:3015/admin/real-estate?setting=who-can-add
2. Open http://localhost:3015/my/business/properties and find "Properties at 43 Down".
   Five properties show the five states.
3. Open http://localhost:3015/admin/real-estate?tab=waiting. Garden suite on
   Shaw warns about the same address. Two storey in Roncesvalles is approved
   and waiting for payment.
4. Open http://eat-drink-toronto.localhost:3015/real-estate/three-bedroom-on-palmerston
   for the brokerage under the listing's name.
5. With sandbox keys saved, open
   http://eat-drink-toronto.localhost:3015/post-a-property.
