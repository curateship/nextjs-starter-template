# Swiping and scoring

How the score learns from the member, what it costs, when swiping runs, and what it is getting him. Tyler's decisions of 18 Oct 2026 are at the top of `../../tasks/features/02-swiping-and-scoring.md`, of 24 Dec 2026 at the top of `../../tasks/features/10-thirty-four-new-features.md`, and of 25 Dec 2026 at the top of `../../tasks/features/14-seven-date-and-swiping-features.md`. They outrank this file and the code.

Two of his older rules changed on 24 Dec 2026, and he picked each change knowing it. "One window, every day" became two windows ("Same two every day"). "It never resumes a stop screen" gained one exception, out of likes.

## Learning from the member's swipes

- **An overruled card** is one the member liked when the rule would pass it, or passed when it would like it. The like line its app has now decides, so moving the line changes which cards count. Swipes on every app count, because the taste is one person's.
- **Wrong call**, in the lead's ⋮, marks a card the AI liked or passed as the wrong way round. It counts as an overruled card from then on, the opposite of what the AI did. The swipe on the app stays as it was. **Right after all** takes the mark back. It is only there where the AI's score decided the card, so never on one a rule passed or the member swiped, and on a card the AI swiped as it was swiped before (below).
- **The AI sees the last 10** each time it scores a card, as their short read, their score and "the member liked it" or "passed it". No photos, to keep the cost down, about a cent a card more (`overruledCards` in `src/server/dating/ai.ts`).
- **Left out**: cards the AI swiped that nobody marked, cards it would not read, cards a rule passed, cards swiped as they were before, and samples.
- **The AI card of the dashboard's phone panel says** "Learning from 7 of your swipes".

## Two looks at a card

- **Sonnet 5.5 scores every card first.** Opus 5.5 scores it again only when Sonnet's score is within 10 of the like line, 60 to 80 with the line at 70. Opus's answer then counts, and Sonnet's is dropped.
- **Both calls go through the meter** and count toward the cap. The cap is checked again before the second look; a cap reached in between leaves the card to be read later, rather than deciding it on Sonnet's score.
- **Which model's score counts** is kept on the card (`ai_model`). A card Opus looked at says "checked twice" beside its score. Cards read before 20 Oct 2026 were all Opus alone and say nothing.

## People I know

- **In the Dating settings, one a line**: a name and an age, such as "Sarah, 31".
- **A card with that name and age is passed** without an AI call, with the read "Someone on your People I know list." and the flag "On your People I know list". The name matches whatever its capitals or accents, so "Zoë" is "zoe".
- **A stranger with the same name and age is passed too.** Photos and faces are not compared.

## Outside your ages

A card whose age is under the youngest or over the oldest is passed without an AI call, with the read "Outside your age range." Until 24 Dec 2026 the age was only a red flag, so such a card was scored and could be liked.

- **A card that shows no age** still goes to the AI.
- **Cards read before 24 Dec 2026** keep their score and stay as they were.
- **A match's card is read whatever its age**, because there is nothing left to pass and the chat needs the read.

## Somebody you already swiped here

The same person coming round again on the same app is swiped the way they were the last time, with no AI call (Tyler, 25 Dec 2026: "Always" for a pass, "Like them again" for a like with no match). The newest swipe decides, whoever made it.

- **Passed** is passed again. The card says "You passed them here on December 3. Passed again."
- **Liked, with no match,** is liked again with the score they had, whatever the like line is now. "You liked them here on December 3. Liked again." It counts toward Likes a day, is never the day's Super Like, and on Facebook Dating carries no comment, since that is a paid call.
- **Matched before** is yours to decide, as for somebody met on another app: the loop waits, and Needs says "Your call".
- **The same person** is the same name, age and first photo, or the same name, a first photo that looks the same, and an age that is equal or one more. Somebody who came back with other photos is a new card. The look of a photo stays on the card when its photos are deleted after 30 days, so "Always" goes on working.
- **The free rules run first**: People I know, your ages, mutual friends, passed on another app. A like never gets past them. A pass only such a rule made is not yours, so once it passes them no more they are read as new. Widening your ages works.
- **Wrong call** on such a card ends the repeating: the AI reads them as new the next time. When the AI made the first swipe, that first card is marked too, and is the only one the AI learns from. **Right after all** takes both back. **Have the AI read the card again** reads this one now.
- **A repeat is left out** of What's working, Why cards get passed, Second Look and what the AI learns from.

The look for an earlier card is `src/server/tinder/swiped-before.ts`, asked each time a card is saved. The columns are in `drizzle/0174_date_offers_and_repeats.sql`, and the tests in `src/server/dating/swiped-before.test.ts`.

## Super Likes

- **A card scoring 95 or more gets a Super Like** instead of a Like, at most one a day on the phone's clock. It is stored as the swipe "super" and counts as a like everywhere else.
- **One try a day.** When Tinder says the free Super Likes are gone and offers to sell more, the walk shuts the offer through "No thanks" or back, likes the card instead, and records a like. That try still counts as the day's, so the offer is met once a day at most. Nothing on the offer is ever pressed but a way out.

## The swiping schedule

One or two windows for each app, the same every day, set under its Rules in the Dating settings as "Swipe every day from" and "Until", then "And from" and "Until", on the phone's own clock. Empty means no schedule. The two may not share an hour, and neither may share one with the other app's on the same phone.

- **Inside a window the schedule starts the loop once**, 0 to 20 minutes in, at another minute each day and for each window, when the phone is here, paired, in control, not stopped on one of the app's screens, the cap has room and Looking for is filled in. The Swiping card says "Swiping starts at 7:13 PM" before it, and "started by the schedule" after.
- **It never resumes a stop screen.** A ban and the rest still need Resume. Out of likes is the one exception, below.
- **An hour's swipes running out** ends the loop as before, and the schedule starts it again once the limit allows, inside the window. A phone that went away gets it started again once it is back. Neither waits the 20 minutes again.
- **Anything else that ends it holds until the next window**: Stop clicked inside the window, a failed walk, Tinder having nobody new, the daily limit, the cap.
- **At a window's end** the schedule stops any loop that started inside it, by the schedule or by hand, saying "Schedule: swiping ends at 10:00 PM on the phone's clock." A loop started by hand outside the windows is left alone.
- The state is on the app's row, `date_accounts`: who started the loop, the window the schedule last started or Stop held, and when a limit allows it again (`scheduleStep` in `src/server/dating/worker.ts`).

## Breaks

Every hour of swiping has two breaks of 2 to 5 minutes, at another minute each hour (Tyler, 25 Dec 2026: "2 to 5 min, twice an hour"). The first begins between minute 5 and 25 and the second between 35 and 55, so they never touch. The Swiping card says "On a break until 8:12 PM."

- **No new card is taken.** The card in hand is swiped first, and chats are still read and answered.
- **Always on, with no setting**, and so is the late start. With both, a window of one hour keeps at least 30 minutes of swiping.
- **Start swiping, clicked by hand,** begins at once with no late start, and skips a break that had already begun. Later breaks apply to it.
- **The minutes are worked out**, not rolled, from the app, the day and the hour on the phone's own clock, so every pass names the same ones (`src/server/dating/swipe-times.ts`, tests in `swiping-times.test.ts`).

Swiping also holds while your number of leads wait on you, **Pause swiping at** (`../tinder/stop-screens-and-limits.md`).

## Out of likes ends by itself

When the app says how long until likes are back, Date looks at it again by itself a minute after that, the way Resume does.

- **The Swiping card and the red line** say when: "Date looks at Tinder again by itself at 9:40 PM. Resume looks now."
- **Still out of likes** stops it again with the new wait.
- **With Looking for empty** nothing starts again until it is filled in, the same rule as Start swiping.
- **Swiping that ran when the likes ran out starts again.** Swiping the member started comes back at once. Swiping the schedule started comes back by the schedule's own rules, so only inside a window.
- **Stop calls it off.** The button stays **Stop swiping** while swiping is due to come back. A pause, unpairing the phone and switching Date off on it count as Stop.
- **The member's own Resume starts no swiping**, as before.
- **A wait the app does not name**, and every other stop screen, waits for Resume.

## Likes a day

**Likes a day**, under Limits in each app's Rules, starts empty, which is no limit (Tyler, 24 Dec 2026: "No limit until I set one"). At the number, the AI's swiping ends for the day: "40 likes today, the most you set. Allowed again at 12:00 AM." The schedule may start it again after midnight, inside a window.

Every like and Super Like on that app since midnight counts, the member's own too. It only ends the AI's swiping, so the member's own Like on a card still goes through. It is looked at before the next card is read, so no AI call goes to a card that could not be liked today.

## Tinder's own filters

- **Furthest away**, 25 km to start with, sits beside the ages in the Dating settings. The phone copies it and the age range into Tinder's own settings, so Tinder stops showing cards Date would pass anyway.
- **It runs** once for every phone, again whenever the distance or an age changes, and on Resume, as soon as the phone is free and outside quiet hours. A walk that fails is not tried again by itself: change a setting or press Resume.
- **The walk drags each slider and reads it back** until it says what Date asked for, aiming again by how far each move missed. Tinder counting in miles gets miles (25 km is 16 miles). A value past the end of Tinder's slider is set to its end.
- **The Swiping card shows what Tinder was set to**, and when, or why it failed.
- **Not checked on a real phone yet.** The settings screen's labels and the slider ends are guesses (`walks.md`).

## Forgetting passed photos

- **30 days after a pass, the card's photos are deleted** from R2 and its photo list emptied, once a day. The name, age, score and read stay, and the card says "Photos deleted after 30 days."
- **Kept**: passes the member made against the AI, every like, samples, and any photo another card, a match or the member's own profile still uses.
- A photo R2 will not delete stays on its card and is tried again the next day.

## What's working

- **What's working, a widget on the dashboard's Overview**: every liked card the AI scored, in bands of 10 points, with how many became a match, how many of those sent a message, and how many dates went well. For example, "80 to 89: 9 of 40 likes matched, 5 replied, 1 date went well".
- **A band with fewer than 20 likes** says "not enough yet". It needs a few weeks before the numbers mean anything.
- **A match is tied to its card** when the like came back "It's a Match!", or later by name on the chat list, to the newest like of that name not already tied to a match.

- **A like line worth raising.** When the band the like line sits in matched far less than the one above it, a line says so: "70 to 79: 1 match from 40 likes. Raise the like line to 80?" **Change like line** opens the left ⋮ at that app's Rules, and nothing changes by itself. Far less means the band above matched at least twice as often, and 5 more out of 100. A band under 20 likes is never used, and each app is looked at alone, because the line is one app's Rule.

## Where chats end, why cards get passed, best hours

Three widgets of 24 Dec 2026. They are not on the layout by themselves (Tyler: "I place them"): each is offered in the ⋮'s Widgets tab and in an empty spot. The counting is `src/server/dating/insights.ts`, the words are `src/lib/dating/insights.ts`, and samples are left out.

- **Where chats end** counts each ended chat once, by what ended it: the first message, the follow-up, a date suggestion or another message with no answer, they unmatched, you unmatched, they said no, or no spark after the date. A chat has ended when either side unmatched, the AI read a no, there was no spark, or the member's own message has had no answer for 30 days. One moved to text went well, so it is not here. Under 20 ended chats it says "not enough yet".
- **Under it, date suggestions** by how many messages each side had sent, in steps of 1 to 3, 4 to 5, 6 to 7 and 8 or more: "At 4 to 5 messages each: 3 of 8 said yes."
- **Why cards get passed** counts this month's passes, each under one reason: passed by you, People I know, outside your ages, passed on another app, mutual friends, a dealbreaker, or a low score. A dealbreaker the AI worded two ways counts once, under the line the member typed.
- **Best hours to swipe** shows matches per 100 likes for each hour of the day a like was given, from every like so far, each app on its own phone's clock. An hour under 20 likes says "not enough yet". **Change hours** opens the left ⋮ at Rules.

## What a match costs

- **Overview's AI spend widget shows this month's AI spend per match and per date**, such as "$4.20 for 3 matches, $1.40 a match". A month with none says "no matches yet" instead of dividing by zero.
- **This month** is the meter's own, from the 1st in UTC. Matches count by when they matched, dates by when they said yes. Samples are left out.
- **The dollars are estimates** until a real AI call goes through (`spend.md`).
