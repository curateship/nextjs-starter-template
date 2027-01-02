import type { AppServerOptions } from "@/server/app-options"
import {
  directorySitemapChunkFiles,
  directorySitemapEntries,
} from "@/server/directory/sitemap"
import { directorySearchResults } from "@/server/directory/public"
import {
  readCategoriesRow,
  readDealsRow,
  readEventsRow,
  readFestivalsRow,
  readPropertiesRow,
  readListingsRow,
  readPostsRow,
} from "@/server/directory/front-page-row-readers"
import { runFeaturedRenewalReminders } from "@/server/directory/featured"
import {
  handleFeaturedStripeEvent,
  runFeaturedRenewalChecks,
} from "@/server/directory/featured-renewals"
import { spotWaitTick } from "@/server/directory/featured-waits"
import { ownerMessageTextSweep } from "@/server/directory/owner-messages"
import { followMailTick } from "@/server/promotions/follow-mail"
import { memberDealMailTick } from "@/server/promotions/member-deal-mail"
import { awardsTick } from "@/server/directory/award-mail"
import { copyDirectoryWorkspace } from "@/server/directory/workspace-copy"
import { executeDraftEventsStep } from "@/server/events/ai-drafts"
import { eventSearchResults, eventSitemapFiles } from "@/server/events/public"
import { festivalSearchResults, festivalSitemapEntries } from "@/server/events/public-festivals"
import { runRepeatTopUps } from "@/server/events/repeats"
import { runEventNoticePass } from "@/server/events/schedule"
import { runWaitingListPass } from "@/server/events/waiting-list"
import { jobSearchResults, jobSitemapFiles } from "@/server/jobs/public"
import {
  realEstateNeighbourhoodSitemapEntries,
  realEstateSearchResults,
  realEstateSitemapFiles,
} from "@/server/real-estate/public-lists"
import { readPeopleRow, readRolesRow, readSpotlightRow } from "@/server/directory-people/home-rows"
import { peopleRoleSitemapEntries, peopleSearchResults, peopleSitemapFiles } from "@/server/directory-people/public-lists"
import { jobsTick } from "@/server/jobs/upkeep"
import { handleRealEstateStripeEvent } from "@/server/real-estate/decisions"
import { realEstateMailTick } from "@/server/real-estate/alert-mail"
import { readTrackerKindsRow, readTrackerNumbersRow, readTrackerRow } from "@/server/city-tracker/home-rows"
import { trackerPageSitemapEntries, trackerSearchResults, trackerSitemapFiles } from "@/server/city-tracker/public-lists"
import { cityTrackerTick } from "@/server/city-tracker/tips"
import { peopleTick } from "@/server/directory-people/suggestions"
import { realEstateTick } from "@/server/real-estate/upkeep"
import { postSearchResults, postSitemapFiles } from "@/server/posts/public"
import { postListSitemapEntries } from "@/server/posts/public-lists"
import { WRITE_NEWSLETTER_KIND } from "@/lib/newsletters/write-newsletter-step"
import { readNewsletterRow } from "@/server/newsletters/boxes"
import { NEWSLETTER_EMAIL_BLOCKS } from "@/server/newsletters/email-blocks"
import { startStoppedDraftJobs } from "@/server/newsletters/jobs"
import { executeWriteNewsletterStep } from "@/server/newsletters/write-newsletter-step"
import { DRAFT_EVENTS_KIND } from "@/lib/events/draft-events-step"
import {
  DIRECTORY_EMAIL_KIND,
  DIRECTORY_TRIGGER_KINDS,
} from "@/lib/directory/automation-nodes"
import {
  directoryTriggerExecutor,
  executeDirectoryEmailStep,
  featuredEndingTick,
} from "@/server/directory/automation-events"

/**
 * What this app changes about the shell, on the server side.
 *
 * The companion to `options.ts`. That file is seen by the browser, so it holds
 * the drawing and the wording; this one never is, so it holds the work — the
 * parts that reach the database or call something outside.
 *
 * Open `src/server/app-options.ts` for the full list of what can go in here and
 * what each one does. Anything not offered there is a compile error, on
 * purpose: the shell always knows every way an app can deviate from it.
 *
 * New server functions still go in `src/lib/api/`, never here: the guard test
 * only walks that folder, so an endpoint declared here would be an unguarded
 * door nobody is told about.
 */
export const appServerOptions: AppServerOptions = {
  billing: {
    // A member pays and comes back to the front dashboard, never to the admin
    // frame. Profile confirms the payment itself, from Stripe's session id.
    returnPaths: {
      checkoutSuccess: "/my/profile?account=billing",
      portalReturn: "/my/profile?account=billing",
    },
    // Monthly featured spots are Directory's own subscriptions, never a
    // member's plan, so the shell leaves their Stripe events to Directory.
    // A payment to post a property, or to keep one up, is Directory's too.
    onStripeEvent: async (event) => (await handleRealEstateStripeEvent(event)) || handleFeaturedStripeEvent(event),
  },
  pages: {
    /** The front dashboards, which have no row in Admin → Pages (Tyler, 2 Jan 2027: "Yes, reserve it"). */
    reservedPaths: ["/my"],
    /**
     * What fills each of this app's own front page rows, keyed by the same
     * names `options.ts` registers. Answering null leaves the row off the page,
     * which is how an empty category, nothing coming up, no deals on, no posts
     * yet, and a visitor who may not see the page behind the row are all said.
     */
    frontPageRowReaders: {
      listings: ({ settings, workspaceId }) =>
        readListingsRow(workspaceId, settings),
      categories: ({ settings, workspaceId }) =>
        readCategoriesRow(workspaceId, settings),
      events: ({ settings, workspaceId }) =>
        readEventsRow(workspaceId, settings),
      deals: ({ settings, workspaceId }) => readDealsRow(workspaceId, settings),
      posts: ({ settings, workspaceId }) => readPostsRow(workspaceId, settings),
      properties: ({ settings, workspaceId }) =>
        readPropertiesRow(workspaceId, settings),
      festivals: ({ settings, workspaceId }) =>
        readFestivalsRow(workspaceId, settings),
      people: ({ settings, workspaceId }) => readPeopleRow(workspaceId, settings),
      spotlight: ({ settings, workspaceId }) =>
        readSpotlightRow(workspaceId, settings),
      roles: ({ workspaceId }) => readRolesRow(workspaceId),
      tracker: ({ settings, workspaceId }) => readTrackerRow(workspaceId, settings),
      "tracker-kinds": ({ workspaceId }) => readTrackerKindsRow(workspaceId),
      "tracker-numbers": ({ workspaceId }) => readTrackerNumbersRow(workspaceId),
      newsletter: ({ workspaceId }) => readNewsletterRow(workspaceId),
    },
  },
  automations: {
    executors: {
      [DRAFT_EVENTS_KIND]: executeDraftEventsStep,
      [DIRECTORY_EMAIL_KIND]: executeDirectoryEmailStep,
      [WRITE_NEWSLETTER_KIND]: executeWriteNewsletterStep,
      ...Object.fromEntries(
        DIRECTORY_TRIGGER_KINDS.map((kind) => [kind, directoryTriggerExecutor])
      ),
    },
    // A test writes a real draft, marked as a test. A draft goes to nobody.
    testRunKinds: [WRITE_NEWSLETTER_KIND],
  },
  email: {
    // What draws each block is `email.blockKinds` in `options.ts`.
    blocks: NEWSLETTER_EMAIL_BLOCKS,
  },
  workspaces: {
    copyChoices: [
      { key: "listings", label: "Copy listings" },
      { key: "newsletters", label: "Copy newsletter templates and AI settings" },
    ],
    onCopy: copyDirectoryWorkspace,
  },
  sitemap: {
    // Category pages, festivals, series and kinds of post, neighbourhoods with
    // a property, roles with enough people, and City tracker's own lists, of
    // which no site has thousands. Listings, events, posts, open jobs, active
    // properties, people and places are in the numbered files below.
    extraEntries: async (workspaceId) =>
      (
        await Promise.all([
          directorySitemapEntries(workspaceId),
          festivalSitemapEntries(workspaceId),
          postListSitemapEntries(workspaceId),
          realEstateNeighbourhoodSitemapEntries(workspaceId),
          peopleRoleSitemapEntries(workspaceId),
          trackerPageSitemapEntries(workspaceId),
        ])
      ).flat(),
    chunkFiles: async (workspaceId) =>
      (
        await Promise.all([
          directorySitemapChunkFiles(workspaceId),
          eventSitemapFiles(workspaceId),
          postSitemapFiles(workspaceId),
          jobSitemapFiles(workspaceId),
          realEstateSitemapFiles(workspaceId),
          peopleSitemapFiles(workspaceId),
          trackerSitemapFiles(workspaceId),
        ])
      ).flat(),
  },
  search: {
    sources: [
      directorySearchResults,
      postSearchResults,
      eventSearchResults,
      festivalSearchResults,
      jobSearchResults,
      realEstateSearchResults,
      peopleSearchResults,
      trackerSearchResults,
    ],
  },
  background: {
    workers: [
      {
        name: "directory featured renewal reminders",
        tick: runFeaturedRenewalReminders,
      },
      {
        // Each monthly spot whose paid month has run out, until it is paid
        // or its three days of grace are over, and every revoked one still
        // charging. Usually nothing to read.
        name: "directory featured monthly renewals",
        tick: () => runFeaturedRenewalChecks(),
      },
      {
        name: "repeating events top-up",
        tick: runRepeatTopUps,
      },
      {
        // Every pass, not throttled: it is two small indexed reads when
        // nobody is waiting anywhere, and a seat freed by an admin should
        // reach the next person in seconds rather than minutes.
        name: "event waiting list",
        tick: runWaitingListPass,
      },
      {
        // Every pass, like the waiting list: one indexed look when no event
        // has changed, and a storm cancelling a concert should reach the 200
        // people going within a minute or two (task events/27).
        name: "event cancelled or postponed emails",
        tick: async () => {
          await runEventNoticePass()
        },
      },
      {
        // At most once a minute: closes jobs whose 30 days have ended, deletes
        // applications 90 days after that, and their files from storage (task
        // jobs/01). Public pages check the closing time themselves.
        name: "jobs closing and clean-up",
        tick: jobsTick,
      },
      {
        // At most once a minute: ends properties whose days have run out, 90
        // for a sale and 30 for a rental, and emails a poster seven days
        // before that with a way to keep theirs up (task real-estate/01,
        // Parts 6 and 7). Public pages check the end time themselves. It also
        // deletes enquiries and viewing bookings 90 days after their property
        // ends, and rental applications 30 days after (Part 38).
        name: "properties ending and their reminders",
        tick: realEstateTick,
      },
      {
        // At most once an hour: deletes a suggested person whose sender never
        // confirmed their email, with the photo they sent (task people/01,
        // Part 52).
        name: "unconfirmed suggested people clean-up",
        tick: peopleTick,
      },
      {
        // At most every quarter of an hour: closes City tracker places whose
        // announced last day has gone by, and deletes tips nobody confirmed
        // (task city-tracker/01, Parts 12 and 20). Public pages work the
        // closing out themselves.
        name: "City tracker closings and unconfirmed tips clean-up",
        tick: cityTrackerTick,
      },
      {
        // At most one pass every ten minutes: the one real estate email a day
        // to somebody with an alert or a saved property (task real-estate/01,
        // Parts 40 and 41). It waits for an hour of quiet anyway.
        name: "real estate emails for alerts and saved properties",
        tick: realEstateMailTick,
      },
      {
        // Asks at most once a minute: an email waits for an hour of quiet
        // anyway, so a minute late is nothing.
        name: "deal emails to listing followers",
        tick: followMailTick,
      },
      {
        // At most once a minute, the same as followers': one small read of
        // the unmailed members-only deals, through their own index.
        name: "members-only deal emails to paying members",
        tick: memberDealMailTick,
      },
      {
        // At most once a minute: the readers' choice vote's opening and
        // results emails, and its counts when voting closes. One small read
        // when no published vote is owed an email.
        name: "readers' choice vote emails",
        tick: awardsTick,
      },
      {
        // Every pass, one indexed read: newsletters whose server stopped while
        // it was writing them. It starts them and never waits for the AI.
        name: "newsletter drafts a stopped server left",
        tick: async () => {
          await startStoppedDraftJobs()
        },
      },
      {
        // One look every ten minutes across every server, and none at all
        // while no live flow starts from a featured spot ending.
        name: "featured spot ending automations",
        tick: featuredEndingTick,
      },
      {
        // At most every five minutes: emails owners waiting for a sold out
        // featured spot once it is free (task directory/52, Part 39). One
        // small read when nobody waits.
        name: "featured spot waiting list",
        tick: spotWaitTick,
      },
      {
        // At most once an hour: a message's words are emptied 30 days after
        // it was sent, and an hour late is nothing.
        name: "owner message text after 30 days",
        tick: ownerMessageTextSweep,
      },
    ],
  },
}
