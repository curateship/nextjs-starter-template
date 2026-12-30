# City tracker

A site can keep track of its city: what is opening soon, what is open, what is
under construction and what has closed. One record is called a place. It can be
a restaurant, a condo, a park or a train station, linked to one of the site's
listings or to none. `city-tracker-dashboard.md` covers Admin, and
`city-tracker-pages.md` what visitors see.

## Tyler's rules

- **What it is for** (Tyler, 30 Dec 2026): "Add a new content type called "City
  tracker" this content type list whats being open, whats closed and whats under
  construction."
- **Four statuses.** Opening soon is the fourth, his pick.
- **Something that never opened** is Closed, marked Cancelled.
- **A place stays on the lists for 12 months** after it opened or closed. Its own
  page stays up for good, and search still finds it.
- **A tip counts only once the link in its email is clicked.**
- **Ideas he passed on:** emails to people who saved a place, dates on the extra
  photos, naming on a closed listing's page what is coming next, and automatic
  imports. The menu and the pages must not promise any of them.

## Dates

- **A date is a day, a month, a season or a year.** It is kept as the first day
  it covers and how exact it is, so "Spring 2027" is April 1, 2027 and "season".
- **Seasons are the four quarters:** winter is January to March, and fall is
  October to December, so no season runs over New Year.
- **Sorting, and whether a date has passed, use the last day it covers.** "Spring
  2027" has passed on July 1, 2027.
- **Every day is the site's own,** never the reader's and never Greenwich's.
- **Opening soon and Under construction** may have no date: "No date yet".
- **Open** may read "Not known". Such a place writes nothing on its timeline, is
  in no number and no month, and is on no list. Search finds it.
- **Closed** always has a date. A day still to come is refused for Open and
  Closed.

## Stages

Only a place under construction has one: Planned, Approved, Building or
Finishing. Its card names the stage, so a planned building never says "Under
construction". Every "being built" number counts Building and Finishing only.

## The timeline

- **Each change of status, stage or expected opening is a step** with its own
  date. The month, year and neighbourhood pages and every number are read from
  the steps, so an old month never changes when a place moves on.
- **A change put back, or changed again, within 24 hours** replaces its own step.
  Taking a place through four statuses in one sitting therefore leaves one step.
- **"Add a step"** types in what happened before the site knew the place.
- **A place added while it is already being built** counts as "started building"
  on the day it was added, until that step's date is changed.
- **Pushed back:** when a published place's expected date moves later, its page
  says "Was June 2026, now March 2027". Only a date that starts after the old one
  ended counts, so "May 2027" to "Spring 2027" doesn't. A change on a draft never
  counts.
- **One file writes them:** `src/server/city-tracker/steps.ts`. Nothing else may
  change a place's status, stage or dates.

## Closing soon

An open place can have a last day. It sits under Closing and closed, still
counts as open until that day is over, and closes by itself the day after with
one step. A background job writes it (`cityTrackerTick`), and every page works
it out for itself too, so a late job shows nothing wrong. Its listing stays
published, and Needs you says the two disagree.

## What it is joined to

- **A listing has one place at most.** Merging two listings moves the place to
  the kept one. When both had one, the other place stays up with no listing.
- **Deleting a listing, a kind or a category** never deletes a place. The delete
  question says how many it touches.
- **What was here before** is one other place, one listing or a typed name. Two
  places can't each be before the other.
- **Copying a site** brings the kinds, the own fields and the settings, never the
  places.
- **An own field's "For"** says which kinds it is asked for. Changing a place's
  kind hides the old answers and keeps them.

## Two warnings

- **Saying a business has closed can hurt it** when it is wrong. Every way in is
  an admin's own save, or a tip an admin accepted.
- **A photo credit is not permission.** Pictures of unfinished buildings usually
  belong to the builder or a newspaper.

## Where the code is

`src/server/city-tracker/`, `src/lib/city-tracker/`,
`src/lib/api/city-tracker/`, `src/components/city-tracker/`, and the tables in
`drizzle/0189_cms_city_tracker.sql`.
