# Paste a booking email

"Paste a booking" in "+ Add" drops from the button, and turns a confirmation email into a new
activity
(task part 44). The person pastes the email and presses Read email. AI fills
in the activity, and shows it to be checked and changed. Nothing is saved until Create activity. A
click outside never closes it while it holds anything, and Cancel and Escape ask first.

## What the AI fills in

- **The name, the type, the day, the start time, the nights, the place and
  address, and the cost.** Bookings were removed on 2 Nov 2026, so a
  confirmation number isn't kept.
- **The type is one of the person's own seven starting types**: Flight, Hotel,
  Food, Sight, Transport, Work or Other, whatever they have renamed them to. A
  person who removed the type the AI picked gets no type.
- **The day comes from the email's date and the trip's start date.** A date
  off the trip, or a trip with no dates yet, puts the activity in Ideas with its
  start time, and a line says which date the email gave.
- **Nights are kept for a hotel only.** It asks for Nights only when
  Type is the person's Hotel type or the email gave a number of nights, as an
  activity's own Time box does. Changing Type to Hotel shows it, and while it
  is hidden no nights are saved.
- **A price is copied only in the trip's money.** A $120 price on a trip kept
  in yen isn't copied, because it would add the wrong number to the trip's
  total. A line says what the email's price was.
- **A field the AI gets wrong is left empty** rather than failing the whole
  email. An answer with no name at all, or that isn't the JSON asked for,
  gives "The booking email couldn't be read."
- **Place is the Google search box,** starting with the name the AI read.
  Nothing is looked up until it is typed in. A place picked from the list fills
  Address and saves its position, hours, website and phone too, so the activity
  has a pin on the Map tab. An address changed after that keeps the pin. A name
  typed over a picked one drops the pick, and Address goes back to the email's.
  A place left as the AI read it saves its name and address alone, and so does
  every place with no Google key.
- **A picked place already on the trip** keeps its name and address without the
  pin, and the error says where the first one is, since a trip takes one card
  per Google place. The nights, hours, website and phone still save.
- **A picked place's first Google photo** becomes the activity's picture a moment
  after it opens, as it does for a place picked in the activity's details. A
  photo that won't come leaves the picture empty and says nothing, and a place
  already on the trip isn't asked for one.
- **Day, Start time and Nights** are the boxes New activity has, so a day is found by typing it,
  and Start time has Clear beside it while a time is set.
- **Create activity** makes the activity on its day, then saves the place,
  nights and cost. The new activity opens in the right panel.
- **Back to the email,** at the left of the foot once the email is
  read, returns to the box with the pasted text still in it. Read email then
  reads again and fills the fields again, which is a second AI call. Cancel
  still asks before a read booking is thrown away.

## The AI call

- **It uses the shell's metered AI call** (`runAiCall`), so the person's
  monthly AI allowance is checked first and the cost is written down after.
  The first text provider with a key in Settings → AI does the work.
- **No AI key means no reading.** It says AI isn't set up and to add
  a key in Settings → AI. The AI key only goes on the live site at launch, so
  until then this works locally only.
- **At most 20,000 characters of email go to the AI.** A booking is near the
  top of an email, and the cap keeps the cost down.
- **The answer is checked after the call is written down**, so a muddled
  answer still counts as the call it was.

The code is `src/server/travel/booking-email.ts`, and the AI call it shares
with [Drafting a plan](drafting-a-plan.md) is `src/server/travel/ai.ts`. The form is
`src/components/travel/paste-booking.tsx`.
