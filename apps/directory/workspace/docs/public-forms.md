# The public forms

These forms take something from a visitor or an owner: Add your listing,
Suggest an event, the claim window ("Is this your business?"), Message the
owner, Report a problem, an owner's event form in the business dashboard, the Apply form
on a job's page, Suggest a person, Send a tip, "Is this you?", Message on a person's page, an
event's sign-up box, Claim this deal, and the email under
an award's ballot. They behave alike.

- **Send shows it is working.** While a form is sending, its button shows the
  spinning circle and cannot be pressed twice, the same as the deal buttons.
  Until 24 Nov 2026 six of them only greyed out.
- **A box is checked when it is left, and again on Send.** A box with a
  problem is outlined red and says what is wrong under itself, and Send
  stays pressable: pressing it with something missing marks every box and
  moves the cursor to the first wrong one, without asking the server. No
  error message pops up as well, since the box already says what is wrong.
  Since 26 Dec 2026 every form here works this way, Add your listing, Suggest
  an event, the claim window and Ask about this job included.
- **Day is a button, not a box you type in.** On Suggest an event the cursor
  lands on it without its calendar opening.
- **The message under a box never moves the boxes below it.** It is drawn in
  the 16px gap between two boxes (`FieldProblem` in
  `src/components/directory/public/field-problem.tsx`). When it pushed the
  boxes down, a press that began on the next box landed somewhere else.
- **That gap holds one line, so keep a reason to about 44 letters.** A longer
  one takes a second line on a phone and covers the next box's name. The last
  box in a small card needs 4px more under it (`pb-1`), or the card's edge
  cuts its reason off.
- **Every capped box says how much is left**, and stops at the same length
  the server allows, so a long paste is cut at the box rather than refused
  after Send. The claim window's caps: email 255, name 200, role 120, phone
  60, link 2000, message 1000. The Apply form's: note 3,000 and the answer to
  the employer's question 1,000. Boxes that may be left empty say
  "(optional)", the Apply form's Note included.
- **A window starts empty each time it opens.** The claim, message, report
  and Suggest an event windows forget what was typed when they are cancelled.
- **Cancel on a page asks first** once something has been typed, on Add your
  listing, Suggest a person, Send a tip and the Suggest an event page: "Leave this form?" with Keep
  editing and Leave. An empty form just leaves. A window asks the same through
  its own "Discard changes" question.
- **No message pops up when a form works**, by the app's rule
  (`no-success-toasts.md`). The form changes instead. After "Send it again"
  on Add your listing, a line under the button reads "Sent again to x@y."
- **The claim window's title is "Claim this business"**, with the listing's
  name in the line under it. A long name in the title ran under the close
  button on a phone, which is why the message and report windows moved theirs
  out too.

## Add your listing's categories

"Where it belongs" lists the site's categories as tick boxes. Each one sits
under its group and a step to the right, in the order the admin's Categories
row has. The group's own name can be ticked too. A site with no groups shows
one plain list.

With more than 12 categories there is a search box over the list, and the list
scrolls in a short box, so Send it in is not under 140 rows.

- **A match keeps its group's name above it**, in grey. "No category matches."
  shows when nothing does.
- **What is ticked stands above the search**, each with a × that takes it off,
  so a search never hides it.
- **Where it lives:** `src/components/directory/public/category-ticks.tsx`.

## A phone offers the visitor's own details

Each box that asks for a visitor's name, email or phone says so with
`autoComplete`, so the phone can fill it in: Add your listing, Suggest an
event, Post a property and the claim window's phone. Business name asks for the
business (`organization`), never the person. An event's name and place ask for
nothing.

## A claim whose email was lost

After Send my request the listing's page says "Check your email for a link".
Two buttons sit under those words until the link is clicked:

- **Send it again** emails a fresh link and says "Sent again to x@y. Earlier
  links no longer work." It also works after the three days a link lasts.
- **Use another email** opens the claim window with what was typed. Sending it
  changes the same request, emails the new address, and works out again
  whether that address is at the listing's own website. A link sent to the
  first address can't confirm a request that shows the second.
- **Only their own, and only while unconfirmed.** Once the link is clicked the
  request is with the admin, and neither button works on it any more. If
  somebody else's claim was approved meanwhile, both say so.
- **Five claim emails an hour** for one account, counted across a first send
  and both buttons.
- **An old link's page** says "That link has run out", names Send it again and
  has a button back to the listing.

The rules are `resendClaim` and `unconfirmedClaimOf` in
`src/server/directory/claims.ts`.

## Real estate's forms

A property's page has three forms of its own: Ask about this property, Book a
viewing and Apply to rent. They draw a box's problem with the same
`FieldProblem`, so the message never moves the boxes below it.

- **A box is checked when it is left, and again on Send.** Send then moves the
  cursor to the first box that is wrong, and shows no error message.
- **Every capped box says how much is left,** Where you have rented before,
  References and Income included.
- **Book a viewing and Apply to rent start empty** each time they open, after
  "Discard changes" too.
- **They share one rule for when a box speaks up,** `useLeftBoxes` in
  `src/lib/hooks/use-left-boxes.ts`.

`real-estate-enquiries.md` covers what each one takes and its limits. Post a
property is a page of its own, covered in `real-estate-posting.md`. Report a
problem on a property is the report window above, with two more reasons
(`real-estate-property-page.md`).

## Checking it

On `http://eat-drink-toronto.localhost:3015/add-listing`, press in Business
name, then in Contact email: "This one is needed." shows and Contact email
does not move. On a listing page, sign in on that address and press "Is this
your business?": the window is titled "Claim this business", and pressing
Send my request with nothing filled marks Business email and Your name.
