# Readers' choice awards

A site runs an award, such as "Best of Toronto 2026". Each award has
questions, such as "Best patio", and each question asks about one category.
Visitors vote for a place in as many questions as they like and prove their
vote with a link sent to their email. When voting closes, the votes are added
up, and each question's winner and two finalists get a badge they keep for
good.

**An award is not a vote.** Tyler, 14 Dec 2026: "vote is a vote and awards is
the prize and total of vote". The admin makes awards; visitors cast votes in
them. The screens say "award" for the thing the admin makes and "vote" only
for what a visitor casts. The address of the admin's row still reads
`section=votes`, and the code still calls the row `votes`.

Built from directory task 50, Part 2.

## Tyler's rules

These are Tyler's answers (13 Dec 2026). They outrank the code.

- **How a vote is proved:** "Email link". A vote counts only once the link
  emailed to the voter is tapped.
- **How often:** "Once per vote". One vote per email in each question, for the
  whole award.
- **Who is on a ballot:** every published listing filed in the question's
  category.
- **Vote counts after closing:** "Order only". The public sees Winner and
  Finalist, never the numbers. The counts show to admins only.
- **Throwaway email services:** "Refuse them", with the same list sign-up
  uses.
- **The newsletter box** sits under the email and starts unticked.
- **For owners, all four:** "Vote for us link and QR poster", "Email when
  voting opens", "Email to winners and finalists", "Winner badge for their
  website".
- **Where admins run it:** Awards in the ⋮ of the Listings dashboard's header, after
  Promotions. Tyler asked for a "Votes row" on 13 Dec 2026; it is named
  Awards since 14 Dec 2026, because it lists awards.

## Choices made while building it

Tyler did not decide these. Each is the plainest reading of the task, and
each can change.

- **Addresses.** The Awards page is `/awards`. An award's page is
  `/awards/<address>`, and it shows the ballot while voting is open and the
  results in the same place once it has closed. There is no separate results
  address.
- **A category inside another.** A question's ballot is the listings filed in
  that category itself, not the ones inside it. This matches the browse
  filter, which also picks one category and not its children.
- **A listing that leaves the ballot.** A listing that is unpublished, closed
  or taken out of the category before voting closes drops off the ballot, and
  its votes do not count. A deleted listing's votes are deleted with it.
- **The year on a badge** is the year voting opened.
- **The address is fixed once voting starts,** because owners' links and
  posters point at it, so there is no old address to forward.
- **Badges show on a listing's own page only,** under its name beside
  Featured. Listing cards in grids do not show them.
- **Ties share a place.** Two places with equal votes take the same place, and
  the next place is skipped: votes of 10, 8, 8 and 5 make one winner, two
  finalists, and no third finalist. A tie at the top makes two winners. A
  place needs at least one vote to win anything.

## The visitor's side

- **The Awards page** (`/awards`) lists every published award: voting now
  first, then coming up, then finished. A card's title is a heading in the
  site's heading font, as on Guides and Festivals. The page follows the page's own on/off
  switch in Settings → Pages, and so does every award's page.
- **Before voting opens,** an award's page shows its questions and when voting
  opens, in the site's time zone.
- **While voting is open,** the page reads, top to bottom (laid out on
  14 Dec 2026 after Tyler's "the Ui/ux for the voting page makes no sense"):
  - **What to do,** under the title: the award's intro, or, when it has none,
    "Pick your favourite place in each category you know, then confirm with
    your email. The winners show here when voting closes."
  - **From an owner's link,** a line above the ballot: "43 Down asked for your
    vote in Best soup. It's already picked below, and you can change it."
  - **One card per question,** listing the places on its ballot A to Z, each
    with its photo, its whole name and its neighbourhood (its street address on a
    site without neighbourhoods). The first six show with the page; **Show
    more (79 left)** brings 24 more at a time. A ballot longer than six has a
    search box that narrows the list as the visitor types. Tapping a place
    picks it with a tick, and the list stays open (Tyler, 14 Dec 2026:
    "selecting a venue should not make evrything else disapear"). Tapping
    another place moves the pick. **Unselect** in the card's header, or
    tapping the picked place again, takes the pick off (Tyler: "theres no
    ability to unselect"). The pick always shows first in its card, even when
    a search leaves it out or it is further down the alphabet than the list
    has reached.
  - **"Confirm with your email",** the last card. It says in plain words how
    the vote is proved ("We email you a link, and your votes count once you
    tap it. One vote per email in each category."), then the email box, the
    newsletter box and the button, which counts the picks: "Send my vote",
    "Send my 2 votes". A wrong email says so under its box, and the cursor
    goes there.
  - **After sending,** the card says to check their email, with two ways out
    of a lost or mistyped one. **Send it again** emails a second link for the
    same picks. Either link works, and only one of them counts. **Use another
    email** brings the ballot back with every pick kept. Both count towards
    the eight ballots an hour below.

  Picking in every question is optional. No count or order shows anywhere
  while voting is open, to the public or to admins: the A to Z list is the
  alphabet, never the votes.
- **The email** has one link, "Count my vote". Tapping it counts every pick
  on that ballot. If the email has already voted in one of the questions, the
  first vote there stands and the page says so. A pick whose place has since
  left the ballot does not count, and the page says that too. A link tapped
  after voting closed counts nothing.
- **The link lasts three days and counts once.** Tapping it again says "That
  is already counted", with a button back to the award, or to the results once
  voting has closed. A link older than three days has a "Vote again in
  <award>" button. Links used before 25 Dec 2026 say "We do not recognise that
  link" on a second tap, because their record was emptied on the first. The
  link from Add your listing works the same way (`verify-link.ts`).
- **Once voting has closed,** the page shows each question's winner and
  finalists as listing cards, in order, without numbers.
- **The newsletter box.** A voter who ticks it is added to the site's
  contacts, with the source "Readers' choice awards", only once their link is
  tapped. A voter who leaves it unticked is never added.

## What stops stuffing

An email link stops casual repeat votes. It does not stop somebody with many
email addresses. On top of it:

- Throwaway email services are refused, with the same check sign-up uses.
- One internet address may send eight ballots an hour on each site.
- A hidden box that only a bot fills in. A ballot with it filled is thrown
  away, and the bot is told it worked.
- Every pick is checked on the server against its question's ballot, so a
  listing outside the category, a draft, or another site's listing is refused
  even when the form is skipped.
- The search box and Show more together are limited to sixty asks a minute
  from one address.

## The admin's side: the Awards row

Admin → Listings → Awards lists the site's awards: where each stands (Draft,
Coming up, Voting now, Closed), how many questions it has and when voting
opens. **New award** makes a draft that opens a week from today at 9am and
closes four weeks later at 5pm, site time.

The open award on the right saves by itself:

- **The award:** its title, its address part and its intro.
- **Voting days:** when it opens and closes, in the site's time zone. A close
  that comes before the opening is marked under Closes, "Voting has to close
  after it opens.", and the footer says the same. Nothing on the award saves
  until it is put right, so voting still ends when it did.
- **Questions:** each a title and a category, with how many places are on its
  ballot now. A title shows how many letters are left. Publishing needs a
  category on every question, because the page
  leaves out a question without one and voting then fixes it that way. The
  message names the questions, and each one missing a category is marked "Pick
  a category". On a published award, a question without a category says it is
  left off the page. An award taken down after voting started can be published
  again with one such question in it, since its category can't be picked any
  more.
- **Results,** once voting has closed: how many people voted, and each
  question's places with their vote counts.

Once voting has started, the address, the opening time and which category each
question asks about are fixed, and questions can no longer be added or taken
away. They can still be renamed, and the closing time can still move until the
results are in. "Started" means the award is published and its opening time
has passed, or somebody has already sent a ballot.

**Ending the vote asks first.** While voting is open, two things stop it, and
each opens a question naming the award:

- **A closing day or time that has already gone** ends voting now: the winners
  are picked, their owners are emailed, and the closing time is fixed. A past
  time is not saved before the answer, and Cancel puts back the one that was
  there. The question waits until the time box is left, because typing 10:30
  over 20:00 passes through 01:00. The server refuses a past closing time that
  was not confirmed, so an old tab can't end the vote either. Moving the
  closing later asks nothing.
- **Unpublish,** in the footer or as Draft in the ⋮, takes the award's page
  down, and vote links nobody has opened yet stop working. Votes already
  counted stay.

Before voting opens and after it closes, Unpublish works on one click.

Duplicate copies an award's intro and questions into a new draft, for next
year's. Delete removes the award with every vote cast in it and the badges it
gave.

## The owner's side

- **While voting is open,** My listings shows each award the listing is on the
  ballot for, with its "Vote for us" link and a **Print the poster** button.
  Both open the award's page with the owner's place already picked in every question
  it is on the ballot for. The poster is a plain page with "Vote for <place>",
  the questions, a black-on-white QR code of the link and when voting closes,
  so printing it prints nothing else. While the Awards page is switched off,
  neither shows. The line on My listings, the poster and the email all name
  the site's time zone after the closing time, "5:00 PM Eastern Time", as the
  award's own page does. Copy link reads "Copied" for two seconds.
- **When voting opens,** every approved owner with a listing on a ballot gets
  one email naming each of their listings, with each one's own link.
- **When voting closes,** each winner's and finalist's owner gets one email
  with the result.
- **The website badge** gains an Award choice once the listing has won a
  badge, which adds "Winner, Best patio 2026" under the name. It shows only
  where the site has listing badges switched on (`embeddable-listing-badge.md`).

## When things happen

A background job looks once a minute. For each published award it:

1. sends the opening email once voting has opened;
2. counts the results once voting has closed, writing the winners and
   finalists once;
3. sends the results email.

Each step stamps the award before it acts, so two servers never send an email
twice. A failed email is not tried again. Nothing is sent while the Awards
page is switched off, and the emails wait until it is switched back on. An
award's page or the admin opening a closed award also counts its results, so
nobody waits for the job to see them.

## Where it lives

- `src/lib/directory/awards.ts`: the rules both sides share: stages, ranking,
  badge words, addresses.
- `src/server/directory/awards.ts`: the ballot, the votes, the results and
  the badges.
- `src/server/directory/award-mail.ts`: the owner emails and the job.
- `src/server/directory/award-poster.ts`: the printable poster.
- `src/lib/api/directory/awards.ts`: the admin's and the public's doors. The
  public ones are listed in `src/app/open-endpoints.ts`.
- `src/routes/awards.tsx`, `src/routes/awards_.$slug.tsx`,
  `src/routes/awards_.$slug.poster.ts`: the pages.
- `src/components/directory/public/award-ballot.tsx`: the ballot, its
  question cards and the email card.
- `src/components/directory/listings-dashboard/sections/votes-section.tsx`:
  the Awards row.
- `drizzle/0169_cms_readers_choice_vote.sql`: the five tables.
- `src/server/directory/awards.test.ts`: the rules above, on two sites.
