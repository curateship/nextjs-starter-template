# Saves, featured spots and invitations

## Completed behavior

- Visitors can save listings into named collections and manage them from the
  Saved Listings page. Each saved place there is a link to its page on its
  own site, with its photo, so a list can be used and not only read. The
  address is the site's real one (`siteUrl` on each list), so on this Mac a
  saved Eat Drink Toronto listing opens on eatdrinktoronto.com, the same as
  the list's "View profile". A listing unpublished or deleted since it was
  saved drops out of the list. Each site's name is an h2 under the page's
  own heading.
- An empty Saved page, and a business dashboard with no listing, have a Browse
  the directory button. It shows only where the address belongs to a site whose
  Directory page is not off. The business dashboard names the button to look for there:
  "Is this your business?"
- A list also holds saved properties, and the Saved Listings page shows them
  under its listings with a Real estate alerts card.
  `real-estate-saves-and-alerts.md` covers those. The admin's Saved lists
  row counts both in its Saved column.
- A list holds saved people too, under its listings. Somebody taken off the lists
  stays in it, greyed, with the reason (`people-pages.md`).
- City tracker places come last in a list, with today's status. One that is
  unpublished drops out and comes back when it is published again. Saving one
  sends no emails.
- Approved listing owners can buy a featured placement through Stripe. The
  same plans and checkout also sell spots on an owner's own events and deals,
  on a property an agent posted, and on somebody's own page; `events.md` under "Featured events",
  `promotions.md` under "Featured deals" `real-estate-featured.md` and `people-claims.md`
  cover those. Every one of them is paid into the site's own Stripe
  keys. A plan can also charge every month
  until the owner cancels; `featured-spot-that-renews-monthly.md` covers
  those, which never get the "ends soon" reminder.
- Featured listings receive a badge and sort ahead of ordinary listings until
  the paid period expires.
- Admins can manage featured plans, placements, saves, and claim outreach for
  the currently selected site.
- An invitation respects permanent email opt-outs, which People's invitations share,
  and will not send the same
  listing invitation to the same address twice. There are two invitations, to
  claim the listing and to post properties, and each is counted on its own.
- Send invitation asks first, naming the listing and the address it goes to.
  A send of more than 50 says how far it has got in the same question. A row's
  right-click menu has Send invitation and Invite to post properties too, each
  only when that listing can still get one, behind the same question.
- **A new list in the Save menu needs a name.** With none, "Give it a name."
  shows under the box, the cursor goes there and the menu stays open. Rename
  on Saved listings says the same in its window.
- **Copy link on a public list** reads "Copied" for two seconds.
- **The admin's Saved lists asks before taking a place out.** The list is
  somebody else's and only they can put the place back, so the × names the
  place, the list and whose it is first. A visitor's own Saved listings page
  stays one click.
- Navigation uses in-app routing, so moving between pages does not reload the
  whole document.

## A featured plan's boxes

- **Each box says what it takes** when it is wrong, under itself, with the
  cursor in the first wrong one:
  - Price: above 0, up to 1,000,000, with at most two decimals.
  - Currency: three letters, such as CAD.
  - Days: a whole number from 1 to 3650.
  - Priority: a whole number from -10,000 to 10,000. Its tooltip says "The
    higher number shows first."
  - Spots: a whole number from 1 to 100.
- **A plan somebody has bought, or started to, can't be deleted.** Delete is
  left off, and a line says to take it off sale instead. A checkout that
  was started and never finished counts, because the server refuses that too.
- **Delete names the plan** in its question.

## Finishing after signing in

Save, on a listing, a property, a person or a City tracker place, and Follow for deals need an account.
Somebody signed out is sent to sign in, and what they clicked is finished when
they land back: the Save menu opens by itself for the same place, and Follow is
on.

- **It is remembered in their own browser tab, never in the address.** A link
  is shared, and a shared link must not make somebody else follow or save.
- **It is used once**, on the page and for the thing it was clicked on, and
  forgotten after 30 minutes. A reload does nothing more. Only the button they
  can see opens its menu. Somebody already following stays following.
- **Signing in from an emailed link** opens another tab, which knows nothing of
  it, so nothing is saved or followed there. They click again.
- **Where it lives:** `src/lib/directory/after-sign-in.ts`, used by
  `save-dropdown.tsx` and `follow-button.tsx`.

## Featured status in the business dashboard

The business dashboard loads each owner's featured status with the card data. The existing
placement button says "Featured now" immediately for an active placement and
"Feature this listing" otherwise. Opening the popover is still how owners see
purchase options.

**With nothing to buy there is no button.** "Feature this listing", "deal",
"event" and "property" each show only while the site sells a plan that record
can take. A plan for one category counts only for a listing filed under it, and
one for a neighbourhood only for a property in it, which is the window's own
rule. A plan whose spots are all taken still counts, because the window says
when one frees up. "Featured now" always shows, with the way to cancel a spot
that renews. `featuredOnSaleFor` in `src/server/directory/featured.ts` reads it
once for the whole page.

The loader includes the active placement's end date. A placement counts only
within its start and end dates, with active status and an approved claim that
matches its buyer and listing. The lookup stays within the listing's site.
Expired, future and revoked placements do not count. Multiple qualifying
placements use the latest end date without duplicating the card.

When the popover finishes loading, the button and popover both use the returned
status. A failed load keeps the known card status and offers Try again. New
route data resets the popover when the loader's featured status changes.

To check the owner card:

1. Sign in as an owner with one currently featured published listing and one
   without a placement. Open Promote in the business dashboard for each and check both button labels before
   opening either popover.
2. Open each popover. Its message should agree with its button. Close and reopen
   the popover, then reload the page and check the labels again.
3. Repeat at 390px in dark theme. Check that the controls fit and keyboard focus
   reaches the placement button. Escape should close the popover.
4. Check future, expired and revoked placements. None should say "Featured now".
5. Block the purchase-state request in browser developer tools. The button should
   retain its known status while the popover offers Try again. Unblock the
   request and retry.

Database regression tests compare the owner loader with the purchase-state
query. Component tests cover immediate labels, refreshed status in both
directions, and load failure with retry.

## Featured checkout deletion safety

- An unresolved Stripe checkout protects its listing from deletion. So does
  one on a deal at the listing, because deleting the listing deletes its
  deals.
- An expired checkout releases the listing so deletion can continue.
- A paid checkout becomes a featured placement before deletion can continue.
- If payment completes while deletion is being attempted, deletion pauses so
  the admin can review the updated no-refund warning.
- The delete dialog explains when a featured checkout is still unresolved and
  warns when an active paid placement would end without a refund. Both counts
  include the listing's deals.
- The database also prevents deletion if a checkout begins after the initial
  safety check.

## Test road map

1. Open a published listing as its approved owner and start a Featured
   checkout.
2. In Admin → Listings, try to delete that listing. The dialog should mention
   the unresolved checkout, and deletion should be refused while it remains
   open.
3. Expire the Stripe test session and try again. The expired checkout should be
   cleared and the listing should be deletable.
4. Repeat with a checkout marked paid. The placement should activate first,
   and deletion should pause until the dialog is reopened with the active
   placement and no-refund warning.
5. Save and unsave a listing from the directory card, listing page, and Saved
   Listings page. Counts and collection membership should update correctly.
6. Send an outreach invitation, then try sending it again to the same address
   for the same listing. The second send should be refused.
7. Open the unsubscribe link, then try outreach from any site to that address.
   No further message should be sent.
8. Click between sidebar pages. The address and content should update without a
   full-page flash or document reload.

## Automated verification

- All 91 directory tests pass.
- Type checking passes.
- Database migrations apply successfully.
- Lint completes without errors; existing repository warnings remain.
- The production build succeeds.

## Local browser note

The signed-in page rendered in Playwright without console or request errors,
but the already-running development server did not attach browser click
behavior during the final check. Restart the local CMS development process
before following the manual test road map.

The formatter is also currently blocked because its configuration points to a
missing `src/index.css` file.
