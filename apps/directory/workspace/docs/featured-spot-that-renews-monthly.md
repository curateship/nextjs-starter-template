# A featured spot that renews every month

A featured plan can charge every month until the owner cancels, instead of
once. A restaurant that wants to stay featured all year pays once at checkout
and the spot keeps going, with no reminder and no second purchase. Every
plan made before this stays one-off, and one-off plans work exactly as before.

## Tyler's rules

- **A declined card keeps the spot for 3 days.** Tyler, 4 Dec 2026, picking
  the suggested 3 days. If the card still hasn't paid by then, the spot ends,
  the plan is cancelled in Stripe so no later retry charges them, and the
  owner gets one email.
- **The owner cancels on My listings**, with a Cancel renewal button on the
  listing's card. Not on Stripe's own page. Tyler, 4 Dec 2026.
- **Stripe tells Directory through the shell's webhook**, by a hook the shell
  now offers every app (`billing.onStripeEvent`). Tyler, 4 Dec 2026, picking
  the shell hook over a second webhook or polling.

## What an admin sets

**Charges** (Once or Every month) is in New plan, under For, and in a
listing plan's ⋮ on the Featured plans row afterwards. Every month hides the
Days box, because each month lasts as long as Stripe's month does, and New
plan's price box reads "Price a month". The price column then reads "$49 a month", and the
plan's line under its name says "Every month".

Switching a plan only changes what the next buyer gets. A sale already started
keeps what the plan was when the owner pressed it, and a running monthly spot
keeps the price it was bought at.

An event plan never renews. Its spot ends when the event ends.

A monthly plan can sell one category's spots like any other. The spot holds
its place in the category for as long as it keeps renewing.

## What the owner sees

- **In the Feature window**, the plan reads "Every month, cancel any time"
  under its name, and "$49 a month" on the right.
- **Checkout** is Stripe's subscription checkout. The listing is featured the
  moment it is paid.
- **On the listing's card**, under the Feature button: "Renews every month.
  Next payment Jan 4, 2027." with a Cancel renewal button.
- **Cancel renewal** asks first. A paid month runs to its end ("Featured
  until Jan 4, 2027. It won't renew.") and is never charged again. If the
  card has just been declined there is no paid time left, so the spot ends
  at once and the unpaid bill is voided rather than tried again.
- **While a new month waits to be paid**, in the hour before Stripe charges
  or while a declined card is retried, the card reads "This month's payment
  hasn't come through yet. Featured until Jan 7, 2027 while Stripe collects
  it."
- **No "your spot ends soon" reminder.** Only one-off spots get it. The
  "Featured spot ending" automation skips a monthly spot too, unless the owner
  has cancelled it, because then it really is ending.

## What the admin sees on Placements

A renewing spot's date chip reads "Renews Jan 4, 2027" and is never tinted
amber as ending soon. Its record adds **Renews** (Every month, Cancelled, or
Stopped) and **Paid through**, and **Paid** adds up every month collected.

Revoking a monthly spot also stops its charge. So does marking its listing
permanently closed. Deleting a listing stops the charge before the delete, and
refuses to delete if Stripe can't be reached.

## How a month moves forward

Stripe is always asked afresh, and its answer is what counts. The webhook, the
background check and the Cancel button all go through one function,
`syncFeaturedSubscription`, so an event that arrives late, twice or out of
order lands on the same answer.

- **The spot's end is always the paid month's end plus 3 days** while it
  renews. That covers the hour between Stripe starting a new month and taking
  the money, and the retries of a declined card. When the new month is paid,
  both dates move a month forward.
- **A cancelled spot ends at the paid month's end**, with no grace.
- **The background check** runs on the shell's 15-second loop. It reads only
  spots whose paid month has run out and spots revoked while still renewing,
  each at most every 10 minutes. It is what ends a spot when the 3 days run
  out, and it catches anything a missed webhook would have said.
- **A Stripe subscription with no spot behind it is stopped.** That happens
  when the listing or the buyer's account was deleted. The one exception is
  the few seconds between payment and the spot being written: a subscription
  whose checkout is still open is left alone.
- **A paid checkout that can't become a spot** (the listing was unpublished
  while the owner paid) has its subscription stopped, so it never charges a
  second month. The first payment stays for the admin to refund, the same as
  a one-off checkout in that case.

## Why the shell had to change

The shell's Stripe webhook writes every subscription it hears about over the
member's own plan, and matches a subscription to a person by a `userId` key in
its notes. A featured subscription would have replaced the owner's
membership. Two things stop that:

- **The shell asks the app first.** `billing.onStripeEvent` sees every signed
  event before the shell does, and Directory answers yes for anything about a
  monthly featured spot. The shell then leaves it alone. One-off featured
  payments are answered no, so they go through the shell as they always did.
  `docs/shell/shell-and-apps.md` describes the hook.
- **The subscription's notes never carry `userId`.** They carry
  `buyerUserId`, so even an event that reached the shell could not be matched
  to the owner.

## What Stripe has to send

The shell's own billing needs the webhook endpoint in Stripe to send
`checkout.session.completed`, `customer.subscription.*` and `invoice.created`.
Check it also sends `invoice.paid` and `invoice.payment_failed`, so a paid
month and a declined card reach Directory straight away. Without them the background check
still catches both, but only once the paid month has run out.

## Where it lives

- `drizzle/0167_cms_featured_monthly.sql`: the plan's `renews_monthly`, the
  checkout's copy of it, and the spot's subscription, `paid_through`,
  `renewal` and `renewal_checked_at`.
- `src/lib/directory/featured-renewal.ts`: the rules, as one pure function.
- `src/server/directory/featured-renewals.ts`: the Stripe sync, the background
  check, the owner's cancel, the stop before a delete, and the webhook answer.
- `src/server/directory/featured-subscriptions.ts`: the Stripe calls.
- `src/server/directory/featured.ts`: the subscription checkout and the first
  month.
- `src/app/server-options.ts`: the webhook hook and the background worker.
- `src/components/directory/my-listings.tsx`: the owner's renewal line and
  Cancel renewal.
- `src/components/directory/listings-dashboard/sections/plans-section.tsx` and
  `placements-section.tsx`: the admin's Charges setting and the Renews dates.

## How to check it

Stripe has to be able to reach the local site for any of this. Run
`stripe listen --forward-to http://localhost:3015/api/webhooks/stripe` in a
terminal and paste the `whsec_…` it prints into the site's Stripe settings
(test mode) as the webhook secret.

1. Open http://localhost:3015/admin/listings?section=plans and press New
   plan. Set Charges to Every month: the Days box goes. Create it, and the
   price column reads "$49 a month". Put it on sale. (The "Local check, 30
   days" plan already there was made by an old local check with an id that
   isn't real, so it can't be saved at all: use a new plan.)
2. As the listing's owner, open http://localhost:3015/my-listings and press
   Feature this listing. The plan reads "Every month, cancel any time". Pay
   with Stripe's test card 4242 4242 4242 4242. Back on My listings the card
   reads "Renews every month" with Cancel renewal.
3. Start a new month now:
   `stripe subscriptions update sub_… --billing-cycle-anchor=now --proration-behavior=none`.
   On http://localhost:3015/admin/listings?section=placements the spot's Paid
   through moves on to a month from today and Paid doubles.
4. Press Cancel renewal and confirm. The card reads "It won't renew", and
   Stripe shows the subscription cancelling at the period end.
5. Repeat steps 1 and 2 at 390px wide. The renewal line and the button wrap
   and nothing is cut off.

**A declined card and the end of the 3 days can't be shown live.** The 3
days run on the site's own clock from the end of the paid month, and Stripe
can't move a real subscription's month into the past. A Stripe test clock
doesn't help: it moves Stripe's clock, not the site's, and a customer that
Checkout creates can't be put on one. Those paths are proven by
`src/server/directory/featured-renewals.test.ts`, which plays Stripe's side:
a declined month keeps the spot on day 2, ends it after day 3 with the charge
stopped, the bill voided and one email sent, and a second "deleted" event
sends nothing more.
