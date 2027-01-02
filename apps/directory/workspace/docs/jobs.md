# Jobs

A site can list jobs. Visitors read them at `/jobs` and apply on the site.
Listing owners post jobs from the business dashboard, and an admin approves each one.
`jobs-dashboard.md` covers Admin → Jobs. Built 21 Dec 2026, task jobs/01.

Paying for a job, featured jobs, filters on the Jobs page, alerts and saved
jobs are not built yet. They are Release 2 in the same task file.

## Tyler's rules (21 Dec 2026)

- **Kinds of job:** each site keeps "their own list", such as Server or Cook.
- **How people apply:** "Employer picks" the site's form, or a link to the
  employer's own page.
- **How long a job stays up:** "30 days", or until it is filled.
- **How long an application is kept:** "90 days" after the job closes. Then the
  name, email, note and résumé are deleted.
- **An account to apply:** "No account". A name and an email are enough.
- **Emailing somebody marked Not a fit:** "Employer chooses each time".
- **How pay is written:** "Amount or range, plus tips".
- **Approval:** an admin approves every job and every change an owner sends.
- **Who can open an application:** the site's admins, and the owner who posted
  the job. Nobody else.
- **A job that was not approved** stays with the owner as "Not approved", with
  the admin's note, and the owner can fix it and send it again. It is in none of
  the four tabs on Admin → Jobs.

## What a job holds

- **Its place** is one of the site's listings, or a typed employer name and
  street address. A job at a listing always shows the listing's name, address
  and photo as they are today.
- **Everything else:** title, kind, pay, hours, shifts, experience, start date,
  description, how to apply, one question for applicants, and two answers for
  Ontario. The two answers are whether the job is open now and whether AI
  screens the people who apply.
- **The description is plain text.** A blank line starts a new paragraph.
- **A job needs four things to go live:** a title, its pay, an employer's name,
  and the email or link people apply through. The server checks them on every
  publish, send and approval. The description may be empty, but Google then
  shows no job details.
- **Nothing is claimed that nobody said.** "Plus tips" starts unticked, and an
  admin's new draft has no hours, experience or start date until somebody picks
  them.

## Pay

- **Pay reads** "$18 to $22 an hour, plus tips". It is by the hour, the day or
  the year.
- **Pay shown** is a row in the left ⋮ of the Jobs dashboard, on to
  start with. While it is on, nobody can send, publish or approve a job without
  pay, and an open job cannot have its pay taken off.
- **Switching it on** leaves the jobs that are already open alone.
- **A range wider than $50,000 a year** gets a warning and is still allowed.
  Ontario's limit covers employers with 25 or more people, and small ones are
  not covered.

## How a job opens and closes

- **It opens** when an admin publishes or approves it. Its 30 days start at that
  moment.
- **It closes** when the 30 days end, when the owner presses `Mark as filled`,
  or when an admin presses `Close job`. A background step closes jobs whose time
  is up, once a minute. Public pages check the time themselves, so a late
  background step never shows a job that is over.
- **A closed job's page stays up.** It says "This job is closed" and shows up to
  three similar open jobs. It leaves the Jobs page, search, the sitemap, the feed
  and Google's job details straight away.
- **A listing marked permanently closed** closes its jobs. Undoing the mark does
  not open them again.
- **Deleting a listing** deletes its jobs, with everybody who applied. The
  warning counts both first. Merging two listings moves the jobs across.

## Owners, in the business dashboard

- **The card "Jobs at …"** sits under the listing's deals. `Add job` sends a new
  job to the admin. The listing comes from the owner's approved claim, never
  from the form.
- **Changing an open job** sends the change to the admin and leaves the live job
  as it was. One change waits at a time, and a change never adds days.
  Approving it puts the change's details onto the live job and keeps the live
  job's place, including any name an admin typed for it. While a change waits,
  the job has no `Change` button at all; the "Change waiting for approval" badge
  says why.
- **A job that was not approved** has `Fix` in place of `Change`, and its window
  is titled "Fix …". Fixing it sends it to the Waiting tab again.
- **`Withdraw`** takes back whatever still waits for the admin, after asking. A
  new job that waits is deleted, and leaves the admin's Waiting tab and Needs
  you block. On an open job the button says `Withdraw change`: the waiting
  change is deleted and the live job stays exactly as it was. Only the owner
  who sent it can, and once the admin has answered there is nothing left to
  withdraw. This is the same as the owner's `Withdraw` on an event.
- **A refused Send** says why under the box it is about (Title, Pay, or the
  link or email in How people apply) and moves the cursor there. A reason that
  is not about one box, such as the hourly limit, is an error message.
  `Send for approval` appears once the form has loaded, and is greyed only
  while it sends.
- **`Mark as filled`** asks first ("Mark Line cook as filled?", with a `Mark as
  filled` button), then closes the job with no review. A change still waiting
  on that job is dropped.
- **`Post again`** on a closed job sends a new job with the same details. It gets
  its own address, dates and applicants. Only the clicked button spins, and
  every Post again on the card waits until it is done, so one job is never
  sent twice.
- **Every button names its job** to a screen reader ("Mark Line cook as
  filled", "Post Line cook again"), and each Stage menu in the Applicants
  window names its person. The words on screen stay short.
- **The email link in the Applicants window** starts an email with the job and
  the place as its subject, "Line cook at Bar Ama", as the admin's does.
- **An owner sees applicants** only for jobs they posted, and only while their
  claim on the listing is approved. A listing's next owner never sees the last
  owner's jobs or applicants.
- **Twenty jobs and changes an hour** is the most one owner can send.
- **Emails:** every admin hears that something is waiting. The owner hears the
  decision with the admin's note. A failed email never undoes a decision, and
  the admin is told it did not go out.

## Applying

- **The form** asks for a name, an email, a note, the employer's question when
  there is one, and a résumé. A job with a link shows `Apply on their site`
  instead and has no applicants here.
- **The employer** gets an email with the answers, and Reply goes to the
  applicant. The résumé is never attached. The email links to it.
- **The applicant** gets a short email that says it arrived. It never repeats
  what was typed, because anybody can type somebody else's address. The page
  mentions this email only when it went out.
- **Applying twice** with one email looks the same as applying once. Nothing is
  saved or sent the second time.
- **Three limits an hour:** nine applications from one network address, nine from
  one email address, and 60 on one job. The form also has the human check, and a
  hidden box that only a bot fills in.
- **Stages** are New, Contacted, Hired and Not a fit. Applicants never see them.
- **Not a fit** asks "Email them too", unticked. The email is short, always the
  same, and goes to a person once however often it is pressed. Somebody already
  emailed sees no box: the window says "They were emailed on Dec 21, 2026, and
  are not emailed again."
- **When the email fails,** the stage still changes and an amber warning says
  "Marked as Not a fit, but the email could not be sent.", on the dashboard and
  in the business dashboard alike.
- **My applications,** at `/my/applications`, lists the jobs a signed-in member
  applied to and whether each is still open. It never shows a stage. It is
  Applications in the member dashboard (`front-dashboards.md`), shown once the
  site has a job.
  Withdraw asks first, then deletes the application and its résumé.
  With no applications it has a `See open jobs` button, unless the Jobs page
  is switched off.

## Résumés stay private

- **The problem:** the site's storage has a public address, so anybody with a
  file's path could open it.
- **The answer:** the server encrypts each file before storing it, with a random
  key of its own. The bytes in storage are unreadable without the server's
  secret.
- **Reading one** goes through `/api/v1/jobs/resumes/<application>`. It checks
  who is asking, and always answers with a download, never a page.
- **What is accepted:** one PDF or Word file up to 10MB. The server looks at the
  file's first bytes, so a text file renamed to `.pdf` is refused.
- **Nothing scans for viruses.** The employer's email, the owner's window and the
  admin's record all say so. The window and the record say it only when
  somebody attached a file.
- **Deleting:** a database trigger queues the file of every deleted application,
  whether the application, its job, its listing or its site was deleted. The
  background step then deletes it from storage, and tries again each minute if
  storage refuses. Deleting needs only the storage settings, so files still go
  while the secret below is unset.
- **No storage, or no `CUSTOM_SHELL_SECRET_ENCRYPTION_KEY`:** the form leaves the
  résumé box out. Losing that secret makes every stored résumé unreadable.

## Ask about this job

- **What it is:** a line across the foot of the Apply card, with a mail icon,
  drawn as a listing's "Message the owner" is. The question goes to the address
  applications go to, and Reply goes back to the visitor. A job with a link has
  no such address, so its question goes to the account that posted it.
- **It is "Message the owner" for a job,** with the same limits, the same copy
  to the visitor and the same 30 days (`message-the-owner.md`). It does not
  follow that feature's switch, because posting a job already asks people to
  write.

- **A box is checked when it is left, and again on Send,** which moves the
  cursor to the first wrong one (`public-forms.md`).

## Reporting a job

"Report a problem" on a job has its own four reasons: Already filled, Wrong
details, Looks fake, and Something else. Reports land in the Reports row of the
Listings dashboard with the rest (`listing-problem-reports.md`).

## Where jobs appear

- **The Jobs page,** newest first, 24 at a time, with a search that matches
  title, place, address, kind and the listing's categories. After a search the
  count says what was searched: '3 open jobs matching "cook"'. An old link to a
  page past the end says "There are no jobs on this page." with a `Go to the
  first page` button that keeps the search.
- **A job's page:** on a wide screen the Apply card (or Similar jobs, on a
  closed job) stays on screen while the job scrolls, stopping clear of a
  header that stays on screen. On a phone it sits under the job.
- **Its own switch:** Admin → Pages → System pages turns the Jobs page off, or keeps it for
  members. Each job's page, search, the sitemap, the feed and the apply form
  follow it. The page is on to start with, like Deals and Events. No menu links
  to it until an admin adds one.
- **Site search and the search box's suggestions:** open jobs only. The box
  offers up to three, under events.
- **The sitemap:** numbered files at `/job-sitemaps/0`, open jobs only.
- **The feed:** by the day a job opened.
- **Google's job details:** only on an open job with a description, at a place
  whose country is known. The country comes from the written address first, then
  from Google's address lookup. Pay goes along for Canada and the United States
  only, and never includes tips.
- **Old addresses forward,** as every other record's do. The address `pay` is
  kept free for Release 2's pay page.

## Rules from outside

- **Google,** https://developers.google.com/search/docs/appearance/structured-data/job-posting,
  read 21 Dec 2026: job details belong only on a page about one job. A closed job
  must lose them, or Google may penalise the site.
- **Ontario,** for employers with 25 or more people since 1 Jan 2026: an ad must
  show pay, say whether the job is open now, say whether AI screens applicants,
  and not ask for Canadian experience.
- **Still owed before jobs go live:** Ontario also has rules for the site that
  carries job ads, including keeping a written policy on fake job ads for three
  years. Nobody has read them in full. Tyler reads
  https://www.ontario.ca/document/your-guide-employment-standards-act-0/requirements-related-publicly-advertised-job
  and the site gets its policy.

## Where it lives

- **Tables:** `jobs`, `job_kinds`, `job_applications`, `job_files_to_delete` and
  `directory_job_pages`, from `drizzle/0175_cms_jobs.sql`. Live gets them at the
  next deploy.
- **An owner's change** is a row in `jobs` whose `changes_job_id` names the live
  job. Every read about jobs, and not about what waits, leaves those rows out.
- **Server code:** `src/server/jobs/`. `jobs.ts` holds the admin's side,
  `owner-jobs.ts` the owner's, `applications.ts` applying, `resumes.ts` the
  encryption, `public.ts` the pages, and `upkeep.ts` the background step.
- **Doors:** `src/lib/api/jobs/`. The five a visitor can use with no account are
  listed with reasons in `src/app/open-endpoints.ts`.
- **Copying a site** copies its kinds and its job fields. It copies no jobs.
