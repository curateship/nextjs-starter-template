# People

A site can list people the way it lists events and jobs: a dentist, a chef, a
restaurant owner, or anyone else worth a page. A person can be linked to the
listings where they work, or to none at all. Task people/01, built 29 Dec 2026
from its mock (https://claude.ai/artifact/MQ9HspY76mwRGKyKvcm9P3).

- `people-dashboard.md`: Admin → People.
- `people-pages.md`: what visitors see, and every other page people show on.
- `people-claims.md`: people looking after their own page, suggestions,
  invitations, messages, featured spots and the badge.

"People" in the CRM means contacts, and `src/server/people/` holds the shell's
accounts. Neither has anything to do with this.

## Rules Tyler set

All on 29 Dec 2026, in his words.

- **What it is:** "New content type called "People" this will be a listing of
  people in the directory that optionally can be linked to listings like
  dentist, resto owners etc..."
- **Roles:** "Several, first one is main".
- **Asking the person first:** "No, you publish". An admin publishes without the
  person saying yes.
- **Somebody asks to come down:** "Stays up until you decide".
- **Contact details visitors see:** "Phone yes, email no".
- **Card style:** "One per role".
- **Faces on listing cards:** "Directory and category pages". Nowhere else.
- **The box on a listing's page** is called "People".
- **The Spotlight:** "You, or it changes weekly".
- **Somebody suggests themselves and is approved:** "The page is theirs".
- **Why somebody leaves the lists:** Retired, Moved away, Passed away, or No
  reason given.

Ideas he saw and passed on are listed in the task file under "Not in this
task". None of them is suggested again.

## What a person holds

- **Names:** first, last, what comes before ("Dr.") and after ("DDS"). Either of
  the first two may be empty. Search and sorting never use the before and after,
  or every dentist would sort under D.
- **Other names:** up to 10 nicknames, maiden names or spellings. Every search
  reads them. Each shows on the page only when "Show on their page" is ticked.
- **Roles:** up to 5, dragged into order. The first is the main one, and cards
  show it.
- **Places:** up to 10, dragged into order. Each is one of the site's listings,
  or a typed name and address for a place that isn't listed. A listing can be on
  one person only once.
- **Areas they serve:** up to 30 of the site's neighbourhoods, for somebody who
  goes to the customer. A site with no neighbourhood category has no such box.
- **The rest:** one line, a write-up, a photo with its focus dot, up to 12 more
  photos, phone, website, up to 10 social links, one main button (Book, Call or
  Website), and the site's own fields.
- **A private email,** used only to invite them. No visitor ever sees it.

## A field for one role

The Custom fields row has a "For" on each field: every role, or the ones ticked.
"Takes new patients" is for Dentist only.

- **Losing a role hides its answers and keeps them.** Putting the role back
  brings them back. A hidden answer never reaches a visitor, a filter, a card or
  the person who looks after the page.
- **"Show on the card"** puts one short answer on that role's cards: yes or no, a
  choice, a number or one line of text. One field per role, and "every role"
  counts as all of them. Ticking a second one asks to replace the first. A yes
  or no field shows its name when the answer is yes, and nothing when it is no.

## Publishing

- **It needs a name and one role.** A photo is not needed, because initials on
  the main role's colour stand in for one.
- **A draft reaches no visitor** by any road: page, search, suggestions, feed,
  sitemap, map, home page or share picture.
- **Somebody who asked to come down** can be published again, after a question
  that names the date they came down.
- **A deleted role** leaves its people up. Whoever has no role left joins Needs
  work, and shows on the People page under "More people".

## Off the lists

"Take off the lists" works as closing a listing does (`closed-listings.md`). The
page and the sitemap keep the person. Every list, search, map, home page row,
face and People box leaves them out.

| Reason | What the page says |
| --- | --- |
| Retired | "Retired" under the name |
| Moved away | "No longer in the area" |
| Passed away | "In memory of" above the name |
| No reason given | "No longer listed" |

- **Hidden for all four:** the phone, the message form, the main button and Save
  to phone contacts. Nothing typed is lost, so "Put back on the lists" brings
  them back.
- **A paid featured spot ends with no refund,** and the window says so first.
  Going back on the lists doesn't bring it back.
- **Somebody who passed away** can't be claimed, invited or featured. A claim
  that exists already stays, so the family can still send a change.

## What takes people along, and what doesn't

- **Deleting a listing** keeps its people and takes the place off them. The
  question counts them: "10 people who work there stay on the site without this
  place."
- **Merging two listings** moves the people to the one that stays, each once
  (`duplicate-listings.md`).
- **Deleting a neighbourhood** counts the people who serve it.
- **Copying a site** brings the roles, the people fields and the People settings.
  It never brings a person.

## Where it lives

- `drizzle/0187_cms_people.sql` and `0188_cms_people_around_the_site.sql`. Both
  are owed on live until the next deploy runs them.
- `src/server/directory-people/`: `people.ts` reads and saves a person,
  `access.ts` decides who may see people at all, `schema.ts` holds the tables.
- `src/lib/directory-people/`: the limits and the rules a browser needs too.
- `src/lib/api/directory-people/`: the doors.
- `src/components/directory-people/`: the screens.
- On live the list starts empty. The 30 people on Tyler's Mac are invented.
