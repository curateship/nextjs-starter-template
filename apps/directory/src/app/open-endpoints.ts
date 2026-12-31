/**
 * The app's own entries in the guard test's two exception lists.
 *
 * `src/server/guards.test.ts` insists every server function either carries a
 * guard or is written down here with a reason. Its own lists cover the shell's
 * endpoints — but an app adds endpoints of its own, and some of them have to be
 * reachable by somebody who is not signed in: a public page that loads
 * anything at all needs a door the open internet may knock on. That entry
 * cannot go in the shell's lists, because the test is a shell file and an app
 * never edits one.
 *
 * So it goes here. Same rules as the shell's own lists, checked by the same
 * tests: the reason must be a real sentence over thirty characters, an entry
 * whose function no longer exists fails, and an entry whose function has since
 * grown a guard fails too.
 *
 * Keys are `file:functionName`, named the way the walker names them — the path
 * under `src/lib/api` and the constant, like
 * `"directory/listings.ts:readPublicListingFn"`.
 *
 * This file belongs to the app, not the shell. **In custom-shell itself it
 * stays empty forever.** The moment the shell puts an entry here, every app
 * ever copied from it conflicts on this file on every future merge — which is
 * the exact problem the file exists to avoid.
 */

/**
 * Reachable without being signed in, on purpose. The reason says why the thing
 * behind the door is safe for anyone to read.
 */
export const appOpenEndpoints: Record<string, string> = {
  "newsletters/boxes.ts:boxesFn":
    "A sign-up box is drawn for everybody who opens a public page, signed in or not. It takes nothing from the browser and answers for the visited site only: the site's name, and for each box that is switched on its heading, its line and the human check's public key, which the box needs in the browser anyway. A box that is switched off is left out, and a site that can't send email answers with none.",
  "shell.ts:loadAppFrontPageRowsFn":
    "A site's front page is the most public thing this app has, and the rows the app adds to it have to be readable by somebody with no account. It takes nothing from the browser at all: there is no input to send, the site is the one whose address was visited, and every row reader scopes its queries to that site and returns published records only. Each reader also asks the page's own on/off and members-only switch first, through eventsAccessFor, dealsAccessFor and postsAccessFor, so a row for a page a site keeps for members returns nothing to a signed-out reader.",
  "directory/public.ts:readDirectoryBrowseFn":
    "The directory a site publishes is a public page, so its list of published listings has to be readable by somebody with no account.",
  "directory/public.ts:readDirectoryMapFn":
    "The map is the same public browse list drawn as pins, so it answers with published listings on the visited site only, and only when that site has switched its map on. A pin also carries the headline of the listing's deal on now, and the map can be narrowed to those listings, both of which ask the Deals page's own on/off and members-only switch first through dealsAccessFor, so a site that keeps its deals for members tells a signed-out reader nothing about them.",
  "directory/public.ts:readDirectoryListingFn":
    "A listing's own page is public. It answers with published listings on the visited site only, so a draft is missing rather than merely hidden.",
  "directory/public.ts:readDirectoryCategoryFn":
    "A category page is public, and it reads the same published listings the browse page does, scoped to the site whose address was typed.",
  "directory/public.ts:readDirectoryFrontPageFn":
    "A site's optional listings home page is public, and it returns published cards only for the site whose address the visitor typed. A row drawn as a map also carries that site's browser map key, which is a value its own admin chose to publish and is only sent when a map row exists.",
  "directory/public.ts:readDirectorySuggestionsFn":
    "The search box on the public directory offers a few matches as a visitor types, so it has to answer without an account. It reads published listings and non-empty categories on the visited site only, returns names and addresses that are already on the public pages, and is rate limited per address.",
  "directory/public.ts:readRecentlyViewedFn":
    "The Recently viewed row on the public directory asks for fresh cards for up to eight listing ids the visitor's own browser remembers. It answers with published listings on the visited site only, in the shape the browse page already shows, and nothing at all while the directory is switched off or kept for members and the reader is signed out.",
  "directory/saves.ts:readSavedHereFn":
    "The bookmarks on a public page ask this once the page has drawn, to show which listings and properties a signed-in visitor has saved, so it cannot refuse somebody who is not signed in. It takes at most fifty ids, changes nothing, and answers with the ones in the caller's own lists on the visited site. Somebody with no account gets nothing at all, without the database being read.",
  "directory/old-addresses.ts:findCurrentAddressFn":
    "An address a listing, event, post, deal or job used to have has to keep working for anyone holding the old link, signed in or not. It answers for the visited site only, follows the kind's own page switch (nothing while the page is off, or kept for members and the reader is signed out), and returns an address only when a record with a public page sits there now.",
  "directory/public.ts:geocodeDirectoryPlaceFn":
    "A visitor may type a town when browser location is unavailable; this lookup is rate limited, cached, and returns no private site data.",
  "posts/public.ts:readPostsFn":
    "The Posts page is a public page, so its list of published posts has to be readable without an account. It answers for the visited site only, and returns nothing while the site has the Posts page switched off or kept for members and the reader is signed out.",
  "posts/public.ts:readPostFn":
    "A post's own page is public. It answers with a published post on the visited site only, so a draft is missing rather than hidden, and it follows the Posts page's on/off switch before reading anything.",
  "posts/public.ts:readKindPageFn":
    "A kind of post has a page of its own, such as News, that anyone can open. It answers with published posts on the visited site only, nothing while the kind has none, and it follows the Posts page's on/off switch before reading anything.",
  "posts/public.ts:readSeriesPageFn":
    "A series of posts has a public page. It answers with the published parts on the visited site only, nothing while there are none, and it follows the Posts page's on/off switch before reading anything.",
  "newsletter/sign-ups.ts:signUpFn":
    "Anybody may ask for a site's newsletter, so there is no account to check. It insists the request came from the site's own pages, runs the human check, is limited per site and per address, gives the same answer for every address, and puts nobody on the list: only the link in the message it sends does that.",
  "events/public.ts:readEventsPageFn":
    "The Events page is a public page, so its list and month of published events have to be readable without an account. It answers for the visited site only, and returns nothing while the site has the Events page switched off or kept for members and the reader is signed out.",
  "events/public.ts:readEventFn":
    "An event's own page is public. It answers with a published event on the visited site only, so a draft is missing rather than hidden, and it follows the Events page's on/off switch before reading anything.",
  "events/public-festivals.ts:readFestivalsFn":
    "The Festivals page is a public page, so its list of published festivals has to be readable without an account. It answers for the visited site only, counts and dates a festival from the events a visitor could find anyway, and returns nothing while the Festivals page or the Events page is switched off, or kept for members and the reader is signed out.",
  "events/public-festivals.ts:readFestivalFn":
    "A festival's own page is public. It answers with a published festival on the visited site only, so a draft is missing rather than hidden, and leaves out its draft and private events altogether. It follows the Festivals page's switch and the Events page's before reading anything, and the listings beside the schedule are the published cards the browse page already shows, sent only while the Directory page is open to the reader.",
  "promotions/public.ts:readDealsPageFn":
    "The Deals page is a public page, so its list of published deals has to be readable without an account. It answers for the visited site only, leaves out drafts and deals at draft listings, and returns nothing while the site has the Deals page switched off or kept for members and the reader is signed out.",
  "promotions/public.ts:readDealFn":
    "A deal's own page is public. It answers with a published deal at a published listing on the visited site only, so a draft is missing rather than hidden, follows the Deals page's on/off switch before reading anything, and never carries the deal's code, which only Show code hands over.",
  "promotions/public.ts:countDealViewFn":
    "Counts one view of a deal's page, which is opened by visitors with no account. It answers nothing, checks the request came from this app's own pages and that the Deals page is open to them, finds the deal the same way its page does, and counts the way the traffic beacon does: never a bot, a prefetch or an admin, at most 240 counts in ten minutes from one person, and once per person per deal per day.",
  "promotions/public.ts:showDealCodeFn":
    "Show code is the deal page's button, tapped by visitors with no account. It checks the request came from this app's own pages and that the Deals page is open to them, hands over the code only for a published deal at a published listing on the visited site that has not ended and does not give each visitor their own code, and counts the tap once per person per deal per day the way the traffic beacon counts. A members-only deal's code goes only to a paying member of the visited site, asked after the cache on every tap.",
  "promotions/public.ts:readPricingMemberDealsFn":
    "The Pricing page is public, and this is its list of members-only deals under the plans. It takes nothing from the browser, answers for the visited site only with published deals at published listings that are running now, follows the Deals page's on/off and members-only switch first, answers nothing while the site sells no paid plan, and never carries a code: the cards only name the deals.",
  "directory/public-profile.ts:readPublicSavedProfileFn":
    "A person can share the saved lists they explicitly made public, and this returns only those lists and published listings on the visited site.",
  "directory/awards.ts:readAwardsFn":
    "The Awards page is a public page, so its list of published awards has to be readable without an account. It answers for the visited site only, returns nothing while the Awards page is switched off or kept for members and the reader is signed out, and carries no vote counts.",
  "directory/awards.ts:readAwardFn":
    "An award's own page is public. It answers with a published award on the visited site only, follows the Awards page's on/off switch, and never carries a count or an order while voting is open; once it has closed it shows the winners and finalists without their numbers.",
  "directory/awards.ts:searchBallotFn":
    "An award page's ballot lists the places in one question, and its search box finds them as a visitor types, so it answers without an account. It reads published listings on the visited site only, A to Z, 24 at a time for the search or the Show more button, only while voting is open, says nothing about anybody's votes, and is rate limited per internet address.",
  "directory/awards.ts:castBallotFn":
    "Anybody may vote, which is the feature. It checks the request came from this app's own pages and that the Awards page is open to them, checks every pick against its question's ballot on the server, refuses throwaway email services, takes eight ballots an hour from one internet address per site, and counts nothing until the link emailed to the voter is tapped.",
  "directory/submissions.ts:readSubmissionFormFn":
    "The add-your-listing form is for people with no account, so the site's name and its list of categories have to be readable without one.",
  "directory/submissions.ts:submitListingFn":
    "Anybody may suggest a listing, which is the whole feature — it still checks the request came from this app's own pages, is rate limited per site and per address, and produces nothing an admin sees until the address is confirmed by email.",
  "directory/submissions.ts:resendSubmissionEmailFn":
    "Somebody whose confirmation link expired has no account to sign in to, so asking for a fresh one cannot require one — it is rate limited and answers the same way whether or not a submission is waiting.",
  "events/submissions.ts:readEventSubmissionFormFn":
    "The Suggest an event page is for people with no account, so the site's name, its today and whether photos are taken have to be readable without one. It answers nothing while the page or the Events page is switched off.",
  "events/submissions.ts:submitEventFn":
    "Anybody may suggest an event, which is the whole feature. It still checks the request came from this app's own pages and that the page is switched on, runs the same required-field check as the form, takes five an hour from one address per site, and writes a row only an admin can read.",
  "events/reports.ts:reportEventProblemFn":
    "Anybody may say an event is wrong, which is the whole feature: the visitor who turned up to find nothing happening has no account. It still checks the request came from this app's own pages and that the Events page is open to them, shares the listing reports' limits per page, per address and per site, writes a row no visitor can ever read back, and changes nothing on the event it is about.",
  "events/sign-ups.ts:signUpFn":
    "Anybody may sign up for a free event with a name and an email, or join its waiting list once it is full, which is the whole feature: the visitor has no account. It still checks the request came from this app's own pages and that the Events page is open to them, takes eight sign-ups an hour from one address per site, and only ever answers with words and the answerer's own place in the queue, never with who else is on the list.",
  "promotions/reports.ts:reportDealProblemFn":
    "Anybody may say a deal is wrong, which is the whole feature: the visitor told at the counter that the deal ended last week has no account. It still checks the request came from this app's own pages and that the Deals page is open to them, shares the listing and event reports' limits per page, per address and per site, writes a row no visitor can ever read back, and changes nothing on the deal it is about.",
  "promotions/claims.ts:claimFn":
    "Anybody may claim a deal with a name and an email, which is the whole feature: the visitor has no account. It still checks the request came from this app's own pages and that the Deals page is open to them, takes eight claims an hour from one address per site, counts places under a row lock, and never shows a code for an email that has already claimed, so typing someone else's email gets nobody their code. A members-only deal takes claims only from a paying member of the visited site, asked on every claim.",
  "promotions/claims.ts:claimPassFn":
    "The page a customer shows at the counter is found by their code alone, and the person holding that code has no account, so the door cannot ask for one. It reads the visited site only, follows the Deals page's on/off and members-only switch, answers with a published deal at a published listing, and returns the claimer's name and code but never their email. A code is eight characters out of 850 billion, and a wrong one costs one of thirty tries an hour from that address while a real one clears the count, so the code cannot be found by guessing. Marking it used is a different door that does require an account.",
  "jobs/public.ts:readJobsPageFn":
    "The Jobs page is a public page, so its list of open jobs has to be readable without an account. It answers for the visited site only, returns only jobs that are open and whose time has not passed, leaves out the address applications are emailed to, and returns nothing while the site has the Jobs page switched off or kept for members and the reader is signed out.",
  "jobs/public.ts:readJobFn":
    "One job's own page is what the Jobs page and Google link to. It answers with an open or closed job on the visited site only, never a draft, one waiting for an answer or an owner's change, follows the Jobs page's on/off and members-only switch, and says whether applications go to a form without ever saying to which address.",
  "jobs/public.ts:applyFn":
    "Anybody may apply for a job with a name and an email, which is the whole feature: the applicant has no account. It still checks the request came from this app's own pages and that the Jobs page is open to them, runs the human check when the site has its keys, throws away whatever fills the hidden box, limits applications per address, per email and per job, checks a résumé's size and first bytes before keeping it locked, and answers the same whether or not that email has applied before.",
  "jobs/public.ts:askFn":
    "The \"Ask about this job\" form is for visitors, who have no account. It checks the request came from this app's own pages, runs the human check when the site has its keys, follows the Jobs page's on/off and members-only switch, shares the limits of \"Message the owner\" per address, per email and per job, and only sends for an open job. It answers \"sent\" and nothing else, so the employer's address never reaches the visitor.",
  "real-estate/public.ts:readRealEstatePageFn":
    "The Real estate page is a public page, so its list of properties has to be readable without an account. It answers for the visited site only, returns only properties that are active and whose days have not ended, leaves out the address enquiries are emailed to and who posted each one, and returns nothing while the site has the Real estate page switched off or kept for members and the reader is signed out. Whatever filters the address holds are read again on the server by the route's own rule, so no typed value reaches a query unread. A property whose poster hid its exact address is sent with the street's name and no number, and with the saved spot near it in place of its real map point, in the cards, the search and the map alike.",
  "real-estate/public.ts:readSoldFn":
    "The Recently sold page is a public page. It answers for the visited site only, with properties that were marked sold or rented in the last 12 months and whose poster ticked \"Show it as Sold on the site\", sends each one's photo, title, neighbourhood and day and never a price, and returns nothing while the Real estate page is switched off or kept for members and the reader is signed out.",
  "real-estate/public.ts:readPricesFn":
    "The Typical prices page is a public page. It takes no input and answers for the visited site only, with one middle asking price per neighbourhood and kind and how many properties it came from. A line that would stand on fewer than 5 properties is left out, so no single property's price can be read from it, and it returns nothing while the Real estate page is switched off or kept for members and the reader is signed out.",
  "real-estate/public.ts:readRealEstateFn":
    "One property's own page is what the Real estate page and Google link to. It answers with an active or ended property on the visited site only, never a draft, one waiting for an answer or a poster's change, follows the Real estate page's on/off and members-only switch, strips the photos, floor plans, video, units and street number on the server once a property is no longer available, and never sends the address enquiries go to.",
  "real-estate/public.ts:readKeepLinkFn":
    "The reminder email's Keep it up link is opened by whoever holds the email, and an email scanner opens it too, so the door cannot ask for an account and must change nothing. It reads the visited site only and answers with the property's title and two dates only when the link carries the signature made from that property and its current end date, which nobody can make without the server's signing key. Any other link gets the same \"already used\" answer, so it says nothing about which properties exist.",
  "real-estate/public.ts:keepUpFn":
    "Keeping a property up is done from an email by somebody who may not be signed in, which is why the reminder exists. It checks the request came from this app's own pages, works on the visited site only, and adds the property's days only when the link carries the signature made from that property and the end date it had when the email went. The end date is part of the write, so a second click, or an old email, adds nothing. A property that sold, was rented or was taken down stays down. For a property its poster pays for it adds nothing itself: it answers with Stripe's payment page, and the days are added only once Stripe says that payment went through.",
  "real-estate/posting.ts:readFormFn":
    "The Post a property page is a public form, so what it needs to draw itself has to be readable without an account. It answers for the visited site only, with the site's kinds, its neighbourhoods' names, its own property fields, what posting costs and whether photos can be sent, and with nothing while the form's page or the Real estate page is switched off, or while the site has no price it can charge.",
  "real-estate/posting.ts:postFn":
    "Anybody may post a property with a name and an email, which is the whole feature: an owner or a landlord has no account. It checks the request came from this app's own pages and that both the form's page and the Real estate page are open to them, runs the human check when the site has its keys, throws away whatever fills the hidden box, limits properties an hour three ways (per visitor, per email address the link is sent to, and for the whole site), checks each photo's size and first bytes before keeping it, and refuses while the site has no price it can charge. Nothing reaches the admin or the site until the sender opens the link emailed to their address, and a property whose link could not be emailed is not kept.",
  "real-estate/posting.ts:resendConfirmFn":
    "Somebody who just posted a property and never got the confirming email has no account, so asking for it again cannot need one. It checks the request came from this app's own pages and that the form is on for the visited site, counts three an hour for each email address before anything is looked up, and sends only to the address the property was posted with. It answers the same way whether or not a property was waiting, so it never says who has posted.",
  "real-estate/posting.ts:readManagedFn":
    "A poster with no account looks after their property through a private link, so the page behind it cannot ask for one. It reads the visited site only, and answers only when the link carries the signature made from that property and a secret value kept on it, which nobody can make without the server's signing key. An admin replacing the link changes that value, so every older link stops working. It answers with the property's title, price, status and a line about where it stands, never the admin's notes on other properties or anything about who else posted. Reading it changes nothing.",
  "real-estate/posting.ts:manageFn":
    "The private page's buttons are pressed by somebody with no account. It checks the request came from this app's own pages, works on the visited site only, and acts only when the link carries the signature for that property. It can end the property, stop showing a sold or rented one as sold, start the payment that was approved for it, delete it while it still waits for the admin, or send it to the admin again after it went unpaid. It cannot change a word of the property or put one up.",
  "real-estate/posting.ts:paidFn":
    "Stripe sends a poster back to this page after paying, and they may have no account. It takes only a checkout id in Stripe's own shape, counts how often one visitor asks in an hour, asks Stripe about it with the site's own keys, and acts only when Stripe says it is paid, it was made by this app for a property on the visited site, and the amount matches the price that was approved. The write asks for a property still waiting for its payment, so opening the page twice, or Stripe's own message arriving too, puts it up once.",
  "real-estate/reports.ts:reportRealEstateProblemFn":
    "Anybody may say a property is already sold, wrong, fake or worded unfairly, which is the whole feature: the person who found it has no account. It still checks the request came from this app's own pages and that the Real estate page is open to this visitor, takes only a property that is up on the visited site, and is rate limited per page, per address and per site.",
  "real-estate/public.ts:readRecentFn":
    "The Recently viewed row on the Real estate page is for visitors, who have no account. It takes up to eight ids the browser kept and answers with the public cards of the ones that are up on the visited site, in that order, and nothing while the Real estate page is closed to this visitor.",
  "real-estate/public.ts:readComparedFn":
    "The Compare page is for visitors, who have no account. It takes up to four ids the browser kept and answers with what each property's own public page already shows, for the visited site only: no price once a property has ended, and nothing while the Real estate page is closed to this visitor.",
  "real-estate/visitor-forms.ts:sendEnquiryFn":
    "The \"Ask about this property\" form is for visitors, who have no account. It checks the request came from this app's own pages, runs the human check when the site has its keys, follows the Real estate page's on/off and members-only switch, counts nine an hour per visitor and per email and twenty an hour per property before the property is looked up, takes an enquiry only for a property that is up on the visited site, and never sends the visitor's own words back to the address they typed.",
  "real-estate/visitor-forms.ts:bookViewingFn":
    "A visitor books a viewing time with a name and an email, and has no account. It checks the request came from this app's own pages, runs the human check when the site has its keys, follows the Real estate page's switch, counts nine an hour per visitor and per email, and takes a place only at a time that has not started, on a property that is up on the visited site, with a lock so the last place goes to one person.",
  "real-estate/visitor-forms.ts:readViewingCancelFn":
    "The link in a booking's email is opened by whoever holds the email, and an email scanner opens it too, so the door cannot ask for an account and must change nothing. It reads the visited site only and answers with the property's title and the booked time only when the link carries the signature made from that booking's id; anything else gets the same answer as a booking that does not exist.",
  "real-estate/visitor-forms.ts:cancelViewingFn":
    "Cancelling a viewing is done from an email by somebody with no account. It checks the request came from this app's own pages, works on the visited site only, and deletes one booking only when the link carries the signature for that booking and its time has not started.",
  "real-estate/visitor-forms.ts:applyToRentFn":
    "Anybody may apply to rent with a name and an email, which is the whole feature: the applicant has no account. It checks the request came from this app's own pages and that the Real estate page is open to them, runs the human check when the site has its keys, takes an application only for a rental that is up on the visited site and has applications switched on, counts nine an hour per visitor and per email and sixty an hour per rental, takes at most three files of 10MB that their own first bytes show to be a PDF or a picture, and locks each file before it is stored so only the guarded route can open it.",
  "real-estate/saves.ts:readAlertsHereFn":
    "The public Real estate page asks this on every visit, to light its \"Email me new ones\" button for somebody signed in, so it cannot refuse somebody who is not. It takes no input, changes nothing, and answers with the caller's own alerts on the visited site and whether their saved-property emails are on. Somebody with no account gets nothing at all.",
  "jobs/reports.ts:reportJobProblemFn":
    "Anybody may say a job is wrong or looks fake, which is the whole feature: the person who found it has no account. It still checks the request came from this app's own pages and that the Jobs page is open to them, shares the other reports' limits per page, per address and per site, writes a row no visitor can ever read back, and changes nothing on the job it is about.",
  "directory-people/public.ts:readPeoplePageFn":
    "The People page and each role's page are public pages, so their lists have to be readable without an account. It answers for the visited site only, with published people and never a draft or somebody taken off the lists, names no listing while the Directory page is closed to this visitor, never sends anybody's private email, and returns nothing while the site has the People page switched off or kept for members and the reader is signed out. Whatever filters the address holds are read again on the server by the route's own rule, so no typed value reaches a query unread.",
  "directory-people/public.ts:readPersonFn":
    "One person's own page is what the People page and search engines link to. It answers with a published person, or one taken off the lists, on the visited site only, never a draft. For somebody off the lists the server leaves out the phone, the main button and the hours of their places. The private email is never sent, and the page follows the People page's on/off and members-only switch.",
  "directory-people/public.ts:readRecentPeopleFn":
    "The Recently viewed row on the People page is for visitors, who have no account. It takes up to eight ids the browser kept and answers with the public cards of the ones that are published on the visited site, and nothing while the People page is closed to this visitor.",
  "directory-people/suggestions.ts:readFormFn":
    "Suggest a person is a public form, so what it needs to draw itself has to be readable without an account. It answers for the visited site only, with the names of its roles, whether photos can be sent and whether its listings are open to this visitor, and with nothing while the People page, the form's own page or its switch in Settings is off.",
  "directory-people/suggestions.ts:suggestFn":
    "Anybody may suggest a person, or send in their own details, which is the whole feature: they have no account. It checks the request came from this app's own pages and that the form is open to them, throws away whatever fills the hidden box, runs the human check when the site has its keys, checks a photo's size and first bytes before keeping it, and limits suggestions an hour three ways: per visitor, per email address the link is sent to, and for the whole site. Nothing reaches an admin until the sender opens the link emailed to their address, and nothing reaches the site until an admin says yes.",
  "directory-people/suggestions.ts:resendFn":
    "Somebody who just sent in a person and never got the confirming email has no account, so asking for it again cannot need one. It checks the request came from this app's own pages and that the form is open, counts three an hour for each email address before anything is looked up, sends only to the address the form was sent with, and answers the same way whether or not one was waiting.",
  "directory-people/messages.ts:messagePersonFn":
    "The message form on somebody's own page is for visitors, who have no account. It checks the request came from this app's own pages, runs the human check when the site has its keys, follows the People page's on/off and members-only switch, is limited per address, per email and per person, and only sends when the site has messages switched on, the person is published here, their claim is approved and they have not turned messages off. It answers \"sent\" and nothing else, so the person's address never reaches the visitor.",
  "directory-people/reports.ts:reportPersonProblemFn":
    "Anybody may say a person's page is wrong, or that it is about them and should come down, which is the whole feature: the person it is about has no account. It checks the request came from this app's own pages and that the People page is open to them, shares the other reports' limits per page, per address and per site, writes a row no visitor can ever read back, and changes nothing on the page it is about.",
  "city-tracker/public.ts:readTrackerPageFn":
    "The City tracker page and each status's and kind's page are public pages, so their lists have to be readable without an account. It answers for the visited site only, with published places and never a draft or a tip, and returns nothing while the site has the City tracker page switched off or kept for members and the reader is signed out. Whatever filters the address holds are read again on the server by the route's own rule, so no typed value reaches a query unread.",
  "city-tracker/public.ts:readPlaceFn":
    "One place's own page is what City tracker and search engines link to. It answers with a published place on the visited site only, never a draft, names no listing or person while the Directory or the People page is closed to this visitor, and follows the City tracker page's on/off and members-only switch.",
  "city-tracker/public.ts:readRecentPlacesFn":
    "The Recently viewed row on City tracker is for visitors, who have no account. It takes up to eight ids the browser kept and answers with the public cards of the ones that are published on the visited site, and nothing while the City tracker page is closed to this visitor.",
  "city-tracker/public.ts:readMonthFn":
    "A month's page is a public page. It takes a month and answers with the published places that opened, closed or started building in it on the visited site, and with nothing while the City tracker page is closed to this visitor.",
  "city-tracker/public.ts:readYearFn":
    "A year's page is a public page. It takes a year and answers with the published places of the visited site that have something in it, and with nothing while the City tracker page is closed to this visitor.",
  "city-tracker/public.ts:readNeighbourhoodsFn":
    "The busiest neighbourhoods are a public page. It takes no input, counts published places on the visited site only, and answers with nothing while the City tracker page is closed to this visitor.",
  "city-tracker/tips.ts:readFormFn":
    "Send a tip is a public form, so what it needs to draw itself has to be readable without an account. It answers for the visited site only, with its name, its own day and whether photos can be sent, and with nothing while the City tracker page or the form's own page is off.",
  "city-tracker/tips.ts:sendFn":
    "Anybody may send a tip, which is the whole feature: they have no account. It checks the request came from this app's own pages and that the form is open to them, throws away whatever fills the hidden box, runs the human check when the site has its keys, checks a photo's size and first bytes before keeping it, and limits tips an hour three ways: per visitor, per email address the link is sent to, and for the whole site. Nothing reaches an admin until the sender opens the link emailed to their address, and nothing reaches the site until an admin says yes.",
  "city-tracker/tips.ts:resendFn":
    "Somebody who just sent a tip and never got the confirming email has no account, so asking for it again cannot need one. It checks the request came from this app's own pages and that the form is open, counts three an hour for each email address before anything is looked up, sends only to the address the form was sent with, and answers the same way whether or not one was waiting.",
  "city-tracker/reports.ts:reportTrackerPlaceProblemFn":
    "Anybody may say a place's page is wrong or that it hasn't closed, which is the whole feature: the person who found it has no account. It checks the request came from this app's own pages and that the City tracker page is open to them, shares the other reports' limits per page, per address and per site, writes a row no visitor can ever read back, and changes nothing on the page it is about.",
  "directory/owner-messages.ts:messageOwnerFn":
    "The \"Message the owner\" form on a listing's page is for visitors, who have no account. It checks the request came from this app's own pages, runs the human check when the site has its keys, follows the directory's on/off and members-only switch, is limited per address, per email and per listing, and only sends when the site has the form switched on and the listing is published here with an approved owner. It answers \"sent\" and nothing else, so the owner's address never reaches the visitor.",
  "directory/reports.ts:reportListingProblemFn":
    "Anybody may say a listing is wrong, which is the whole feature — the visitor who found the shop shut has no account. It still checks the request came from this app's own pages, is rate limited per listing, per address and per site, writes a row no visitor can ever read back, and changes nothing on the listing it is about.",
}

/**
 * The handler does no checking because the thing it calls does it instead. The
 * reason names that function, so the claim can be checked.
 */
export const appGuardedDeeper: Record<string, string> = {}
