# The City tracker dashboard

Admin → City tracker, at `/admin/city-tracker`, is laid out as the People
dashboard is (`people-dashboard.md`). `city-tracker.md` holds the rules.

- **Getting to it:** no menu links to it until an admin adds
  `/admin/city-tracker` in Settings, the same as every other dashboard.
- **The rows:** Overview, Places and Custom fields. **Kinds** opens from the ⋮ in
  the left page's header. A kind has a name for one, a name for many, an icon, a
  colour, an address part, an introduction and a card style.

## The tabs

- **Published, Needs you, Tips and Draft,** always these four.
- **Needs you, in this order,** with whoever waited longest first inside each and
  an amber dot after three days:
  1. Reports that say "It hasn't closed".
  2. Places past their date, "Was due November 2026". The footer has "It's open"
     and "Move the date".
  3. Places that disagree with their listing: closed here and published there, or
     the other way round. The footer puts either one right.
  4. Confirmed tips.
- **The Overview** counts what waits, what is published and this week's views,
  then lists Opening in the next 30 days, Most viewed and Needs work.
  The views are of places' own pages, so Busiest neighbourhoods is not in them.

## The list

- **Columns:** name with the photo, status with its date, kind, neighbourhood,
  views and changed. A heading sorts, and the server sorts the whole list.
  Columns drop out as the panel narrows, neighbourhood and changed first, so a
  name is not cut. The neighbourhood then stands under the name.
- **Filter:** status, stage, kind, neighbourhood, Needs work, and the days Views
  are counted over.
- **Select:** Set a kind, Set a neighbourhood, Publish, Unpublish and Delete. A
  status is changed one place at a time, because each change needs its date.
- **Needs work:** no photo, no write-up, no neighbourhood, or no news link. A
  place with a listing doesn't need a news link. Published places only, and it
  never stops a save.

## New place

A dropdown with a name, an address, a status and its date, or a listing to start
from. Only a name is needed. It makes a draft and opens it on the right. Open
starts at "Not known", because most places added open have been for years.

## The place on the right

- **Fields are lines,** and it saves itself 700ms after the last change. The line
  under the header says "Saved", or what stops the save.
- **The status opens a small window,** because each change asks for its date.
- **"You may have this place already"** shows in amber for the same street
  address with a close name, or the same website. It only warns. The address is
  compared as it is typed, so "Queen Street East" and "Queen St E" are two
  addresses.
- **Before this** suggests what the site has at the same street address. Nothing
  is linked until somebody clicks it.
- **"Make a listing"** shows on an open place with no listing. It looks for a
  listing like it first, and offers "Link this one". A new one is a draft.
- **The page icon** opens a draft as visitors would see it, at
  `/place-preview/<id>`, for admins only.
- **The news links** are cleaned so only a web address is saved. Nothing checks
  whether one still works.

## Tips

`/send-a-tip` takes them (`city-tracker-pages.md`).

- **A tip with no date never makes one up for an opening.** "Opened" gives the
  place "Not known" and no opened step. "Closed" starts at today, because a
  closed place always has a date.
- **An unconfirmed tip is invisible in Admin.** The link in its email works for
  three days. Four days after it runs out, the tip is deleted with its photo.
- **Three answers:** Make a draft, Add to this place, or Reject with a note.
  "Add to this place" shows the old status over the new one first. The tip's link
  joins the place's news links.
- **The photo** stays private until "Use this photo". A photo that isn't used is
  deleted.
- **The sender is emailed** whether it was used. Their address shows only here.

## Closing a listing

- **"Close this listing?"** has a box, "Add it to City tracker", ticked to start
  with, and a date. It makes a published place, or a draft when the listing has
  no address. A listing with a place already reads "Mark it closed on City
  tracker".
- **"Close the listing"** in the Reports row does the same from
  a "Closed for good" report, and marks every such report on that listing fixed.
- **It is one save.** If any part fails, nothing changes.
- **The box is left out** on a site with no places whose City tracker page is
  off.

## Settings

Settings → Directory → City tracker holds the card style for mixed lists, the
city's name for the year page, and an introduction for each status page. The
newsletter box's switch moved to Settings → Newsletters on 30 Dec 2026. Each answer saves by itself, so changing one never touches another
that is still being typed.
