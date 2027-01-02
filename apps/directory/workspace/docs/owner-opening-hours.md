# An owner's opening hours

An owner sets their listing's opening hours from the business dashboard. The hours go to
the site's admin first, and they reach the public page when the admin approves
them. Tyler picked "Owners set opening hours" on 23 Dec 2026.

## What the owner sees

- **An Opening hours box on each listing's card**, under Photo and above
  Address. It is the week the listing has now: a tick per open day, and that
  day's Opens and Closes times.
- **A day is off, or has one start and one end.** The box is the same control
  the admin's listing record uses, so the two can never disagree about what a
  day may hold. `record-windows.md` has that rule.
- **A day switched on starts at 9 AM to 5 PM**, the same as the admin's
  record.
- **"Copy Monday to weekdays"** shows under the week once Monday has both its
  times.
- **A listing with no hours says so above the box**: "Your listing has no
  opening hours yet. Add them here, then send the change for approval." The
  line goes once any day has both times. `needs-work.md` covers which gaps an
  owner is told about.

## Sending the hours

- **The card's one button sends them**: "Send these changes for approval".
  There is no button for hours alone.
- **Only what changed is sent.** A week nobody touched is left out, so an
  owner who only fixed the name sends only the name.
- **The week is sent whole.** One changed day still sends all seven, because a
  day left out of a week is a closed day.
- **Nothing pops up when it works.** The card's "A change is waiting to be
  read" badge is the answer.
- **A day with one time rubbed out is refused before it is sent**: "Tuesday
  needs both an opening and a closing time." The server keeps only a complete
  pair, so sending half a day would have asked the admin to close it. The words
  sit under that day, its empty time box is red and takes the cursor, and what
  the owner typed stays. No error message pops up as well.
- **An owner may switch every day off.** A place that opens by appointment has
  no hours to give. The admin sees the request and can turn it down.
- **The boxes show the change that is waiting**, laid over what is on the
  page. An owner who sent hours, reloads the page and then sends a new name
  sends both. Until 25 Dec 2026 the boxes went back to the page's own values
  and the hours were lost. Every field an owner can change behaves that way.
- **Sending with nothing new is refused** in a sentence, and so is putting
  every box back to what the page says: that one points at Withdraw change.
- **Withdraw change** takes the waiting change back, and asks first. It shows
  only while a change waits. If the admin answered it a moment earlier, the
  card says it is not waiting any more and shows the answer.
- **A change that was turned down says so on the card**: "Your last change was
  not made. The admin said: …", with the admin's note. It goes when the owner
  sends another.

## Changes that were never sent

This covers every box on the card, not only the hours.

- **"Not sent yet"** shows beside "Send these changes for approval" as soon as
  a box differs from what the page opened with. Putting it back clears the
  words. A change already waiting for the admin counts as sent.
- **Leaving the page asks "Leave without sending?"** and names each listing
  with changes, with Keep editing and Leave. Closing the browser tab gets the
  browser's own question.
- **The page's own windows don't ask.** Opening Applicants, Enquiries, Viewings
  or Applications stays in the business dashboard, and what was typed is still there after.

`src/components/directory/leave-unsent-question.tsx` asks.

## What the admin sees

- **Admin → Listings → Owner changes** lists the change with "Opening hours"
  among the fields the owner touched.
- **The Opening hours line shows two weeks**: the seven days the listing has
  now, crossed out, then the seven days asked for. Each day reads the way the public
  page prints it, such as "9 AM–5 PM", "Open 24 hours" or "Closed".
- **Approve puts the hours on the listing at once.** The public page's
  Business hours card and the Open now chip read them from there.
- **Turn down leaves the listing's hours as they were.**

## What is cleaned on the way in

The server cleans the week before it stores the request, so what the admin
reads is what would go live.

- A day that is not a weekday is dropped.
- A day with only one time, or a time that is not a real clock time, becomes a
  closed day.
- A second stretch in one day is dropped. A day saved with one before
  25 Sep 2026 shows and sends its first stretch only.
- Open all day and night is `00:00` to `00:00` and is kept.

## Where it is in the code

- `src/components/my-dashboard/owned-listing.tsx`: `OwnedListingCard` holds the
  week, compares it with the listing's own and sends it.
- `src/components/shared/weekday-hours-fields.tsx`: the week of boxes, shared
  with the admin's record and a deal's times.
- `src/server/directory/claims.ts`: `requestOwnerEdit` cleans and stores the
  week, `listingsOwnedBy` hands the owner's form the listing's hours and the
  change that waits, and `withdrawOwnerEdit` takes that change back.
- `src/lib/directory/review-status.ts`: `OWNER_EDITABLE_FIELDS` names the
  fields an owner may change.
- `src/components/directory/edit-request-parts.tsx`: `ChangedValue` draws the
  two weeks.
- `src/lib/directory/needs-work.ts`: `hasNoHours`, the one rule behind the
  admin's amber Hours line and the owner's line.

## Checking it

1. Sign in as the owner of a listing and open
   `http://localhost:3015/my/business/listing`. The local test account owns 43 Down on
   Eat Drink Toronto.
2. Tick Monday in Opening hours and click "Send these changes for approval".
   The "A change is waiting to be read" badge appears and nothing pops up.
3. Open `http://localhost:3015/admin/listings?section=changes`. The change
   shows Monday as Closed in the crossed-out week, and 9 AM–5 PM in the one
   under it.
4. Click Approve, then open
   `http://eat-drink-toronto.localhost:3015/directory/43-down`. Business hours
   shows Monday 9 AM–5 PM.
5. Rub out one of a ticked day's times and click the button. The words under
   that day name it, the cursor is in the empty box, and nothing is sent.
6. Send new hours, reload the page, change the name and send again. The owner
   change in the admin holds both. Click Withdraw change in the business dashboard and
   confirm: the badge goes, and so does the row in the admin.
