# The public forms

These forms take something from a visitor or an owner: Add your listing,
Suggest an event, the claim window ("Is this your business?"), Message the
owner, Report a problem, an owner's event form on My listings, the Apply form
on a job's page, an event's sign-up box, Claim this deal, and the email under
an award's ballot. They behave alike.

- **Send shows it is working.** While a form is sending, its button shows the
  spinning circle and cannot be pressed twice, the same as the deal buttons.
  Until 24 Nov 2026 six of them only greyed out.
- **A box is checked when it is left, and again on Send.** A box with a
  problem is outlined red and says what is wrong under itself, and Send
  stays pressable: pressing it with something missing marks every box and
  says the first problem in the error message, without asking the server.
  The Apply form checks Name, Email and the employer's question as each is
  left; on Send it moves the cursor to the first box with a problem instead of
  showing an error message, since the box already says what is wrong. Since
  25 Dec 2026 Message the owner, Report a problem, the sign-up box, Claim this
  deal and the ballot's email do the same. What the Apply form
  says about a box shows whether or not something was typed there first. Until
  23 Dec 2026 a box typed in and then cleared said nothing on Send.
- **The message under a box never moves the boxes below it.** It is drawn in
  the 16px gap between two boxes (`FieldProblem` in
  `src/components/directory/public/field-problem.tsx`). When it pushed the
  boxes down, a press that began on the next box landed somewhere else.
- **Every capped box says how much is left**, and stops at the same length
  the server allows, so a long paste is cut at the box rather than refused
  after Send. The claim window's caps: email 255, name 200, role 120, phone
  60, link 2000, message 1000. The Apply form's: note 3,000 and the answer to
  the employer's question 1,000. Boxes that may be left empty say
  "(optional)", the Apply form's Note included.
- **A window starts empty each time it opens.** The claim, message, report
  and Suggest an event windows forget what was typed when they are cancelled.
- **Cancel on a page asks first** once something has been typed, on Add your
  listing and on the Suggest an event page: "Leave this form?" with Keep
  editing and Leave. An empty form just leaves. A window asks the same through
  its own "Discard changes" question.
- **No message pops up when a form works**, by the app's rule
  (`no-success-toasts.md`). The form changes instead. After "Send it again"
  on Add your listing, a line under the button reads "Sent again to x@y."
- **The claim window's title is "Claim this business"**, with the listing's
  name in the line under it. A long name in the title ran under the close
  button on a phone, which is why the message and report windows moved theirs
  out too.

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
