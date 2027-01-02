import type Stripe from "stripe"

import { appServerOptions } from "@/app/server-options"
import type { AppEmailBlockContent } from "@/lib/broadcasts/blocks"
import type { AppEmailBlockContext } from "@/lib/broadcasts/render"
import type { AppFrontPageRowData } from "@/lib/pages/front-page"
import type { SiteSearchResult } from "@/lib/pages/site-search"
import type { SavedViewValues } from "@/lib/saved-views"
import type { AutomationExecutor } from "@/server/automations/executors"
import type { CustomShellDb } from "@/server/db"

/** The database, or a transaction on it, as the saved-view hooks are handed it. */
type SavedViewsDb =
  | CustomShellDb
  | Parameters<Parameters<CustomShellDb["transaction"]>[0]>[0]

/**
 * The same idea as `src/lib/app-options.ts`, for the answers that can only run
 * on the server.
 *
 * Most of what an app changes about the shell is drawing and wording, and that
 * belongs in the other file, which the browser is allowed to see. Some of it
 * is work — reaching the database, sending something, calling somebody's API —
 * and that must never cross into the browser bundle. So it gets its own pair of
 * files on this side of the line, read only by `src/lib/api/*`,
 * `src/routes/api/**` and `src/server/*`.
 *
 * Everything the other file says still holds: the shell owns the list, the app
 * writes its answers in `src/app/server-options.ts`, neither side is ever in
 * the other's file, and anything not offered here is a compile error rather
 * than a quiet fork.
 */
export type AppServerOptions = {
  billing?: BillingServerOptions
  media?: MediaServerOptions
  pages?: PagesServerOptions
  automations?: AutomationServerOptions
  email?: EmailServerOptions
  background?: BackgroundServerOptions
  security?: SecurityServerOptions
  auth?: AuthServerOptions
  sitemap?: SitemapServerOptions
  search?: SearchServerOptions
  workspaces?: WorkspaceServerOptions
  savedViews?: SavedViewsServerOptions
}

/**
 * One kind of dashboard that keeps saved views, such as Project's `project`
 * or Video's `viral-project`. The screen key is `<kind>:<record id>`, and the
 * shell hands each hook the record id from it.
 */
export type SavedViewScreen = {
  /**
   * Whether this person may keep views on this record. Throws, with the
   * sentence to show, to refuse. Runs on every save and edit.
   */
  authorize: (input: {
    userId: string
    recordId: string
    database: SavedViewsDb
  }) => Promise<void>
  /**
   * The filters this screen keeps out of the ones sent: checked, trimmed, and
   * only the ones that are set. An empty result is refused for it.
   */
  keep: (input: { recordId: string; filters: SavedViewValues }) => SavedViewValues
  /**
   * The names the kept filters point at now ("Leo", "AI tools"), saved with
   * the view so it can later say which of them has gone.
   */
  namesOf?: (input: {
    userId: string
    recordId: string
    filters: SavedViewValues
    database: SavedViewsDb
  }) => Promise<Record<string, string>>
}

type SavedViewsServerOptions = {
  /**
   * The dashboards whose saved views this app answers for, by kind. A screen
   * key whose kind is not here is refused, so a view can never be saved on a
   * record nobody checked.
   */
  screens?: Record<string, SavedViewScreen>
}

/** Where Stripe sends people back to, as paths on this app. */
export type BillingReturnPaths = {
  /**
   * After a paid checkout. The shell adds `session_id={CHECKOUT_SESSION_ID}`
   * to it, so the page there can confirm the purchase with
   * `confirmCheckoutSession` instead of waiting for the webhook.
   */
  checkoutSuccess: string
  /** After backing out of Stripe's checkout page. */
  checkoutCancel: string
  /** After the Stripe billing portal's "return" link. */
  portalReturn: string
}

type BillingServerOptions = {
  /**
   * The three places Stripe hands people back to.
   *
   * The shell's own are its success page, its `/pricing` page and the account
   * dialog's Billing tab. An app with its own plans screen names that instead,
   * so nobody paying for the product lands on a page the product never links
   * to. Paths only, on this app: the public address in front of them is
   * `CUSTOM_SHELL_APP_URL`, never something the browser sent.
   */
  returnPaths?: Partial<BillingReturnPaths>
  /**
   * Reads a Stripe webhook event about something the app sells itself, such
   * as Directory's monthly featured spot, before the shell sees it.
   *
   * Answer true when the event is the app's own. The shell then leaves it
   * alone, so an app's subscription is never written over the member's own
   * plan, and a failed charge for it never starts the shell's "payment
   * failed" flows. Answer false for everything else, and the shell handles
   * the event exactly as it would with no app.
   *
   * The signature is already checked. A throw answers Stripe with a 500, so
   * Stripe sends the event again later: the answer must be safe to run twice.
   */
  onStripeEvent?: (event: Stripe.Event) => Promise<boolean>
}

export type WorkspaceCopyChoice = {
  key: string
  label: string
}

export type WorkspaceCopyInput = {
  sourceWorkspaceId: string
  newWorkspaceId: string
  choices: readonly string[]
  /** The transaction creating the new workspace. Throwing rolls it all back. */
  database: CustomShellDb
}

type WorkspaceServerOptions = {
  /** Optional app-owned content choices shown only when copying a workspace. */
  copyChoices?: readonly WorkspaceCopyChoice[]
  /** Copies app-owned rows inside the shell's workspace-copy transaction. */
  onCopy?: (input: WorkspaceCopyInput) => Promise<void>
}

export type SiteSearchSource = (
  workspaceId: string,
  query: string,
  limit: number
) => Promise<readonly SiteSearchResult[]>

type SearchServerOptions = {
  /**
   * Public content this app adds to a site's search results.
   *
   * The shell searches its admin-written pages. An app whose public content
   * lives in its own tables adds one or more reads here. The workspace id
   * comes from the request's Host header, never from the browser, and every
   * source must return only public rows belonging to that workspace.
   */
  sources?: readonly SiteSearchSource[]
}

export type SitemapEntry = {
  path: string
  updatedAt?: Date
}

/** One numbered sitemap file an app serves, as the index lists it. */
export type SitemapChunkFile = {
  /** Where the file lives on this site, e.g. `/directory-sitemaps/0`. */
  path: string
  /** The most recent change among the addresses inside it, when known. */
  updatedAt?: Date
}

/** One front page row of an app's own kind, as its reader is handed it. */
export type AppFrontPageRowRequest = {
  /** The row's stable id, which is also the key its answer comes back under. */
  id: string
  heading: string
  intro: string
  /** The fields the app's own editor saved on this row. */
  settings: Record<string, unknown>
  /** The site whose address was visited, resolved from the Host header. */
  workspaceId: string
}

/**
 * What an app fills one of its own front page rows with, or `null` to leave the
 * row off the page entirely — a row of records with no records in it is a
 * heading over an empty space.
 */
export type AppFrontPageRowReader = (
  request: AppFrontPageRowRequest
) => Promise<AppFrontPageRowData | null>

type PagesServerOptions = {
  /**
   * What fills each kind of front page row this app added, by the same key the
   * kind carries in `src/app/options.ts`.
   *
   * A row of an app's own records is a database read, so it cannot happen in
   * the browser half of the options. The workspace id comes from the request's
   * Host header, never from the browser, and the settings come from the saved
   * row rather than from anything a visitor sent — a reader must still treat
   * them as untrusted, because they are stored values an admin typed.
   *
   * Answering `null` drops the row from the page. That is how "nothing is
   * coming up" and "this visitor may not see the Events page" are said.
   *
   * An app kind with no reader here draws with no data, which is right for a
   * row that only holds words.
   */
  frontPageRowReaders?: Record<string, AppFrontPageRowReader>
  /**
   * Addresses this app keeps for screens that are not in Admin → Pages, such
   * as `/my`. No page can be written at one or anywhere under it. Without this
   * such a page saves and the screen shows instead of it.
   */
  reservedPaths?: readonly `/${string}`[]
}

type SitemapServerOptions = {
  /**
   * Public addresses this app adds to a site's sitemap.
   *
   * The shell contributes its declared and admin-written pages. An app whose
   * public content lives in its own tables contributes those rows here. The
   * workspace id comes from the request's Host header, never from the browser,
   * and the app must return only public rows belonging to that workspace.
   */
  extraEntries?: (workspaceId: string) => Promise<readonly SitemapEntry[]>
  /**
   * The numbered files this app's bulk public addresses come in.
   *
   * One sitemap file may hold 50,000 addresses or 50MB, whichever comes first.
   * A directory of a few hundred listings never gets near that and should say
   * nothing here; a directory of tens of thousands sails past it, and nobody is
   * told — the extra listings simply stop being indexed.
   *
   * So an app with that much content serves its own numbered files and names
   * them here. `/sitemap.xml` then becomes a sitemap index pointing at each of
   * them, plus `/sitemap.xml?part=pages` for everything else the site has. An
   * app that answers with an empty list gets the single flat file it always
   * got, which is what an app that never sets this gets too.
   *
   * Work this out from a count, not by reading the rows: the index is asked for
   * this on every visit and must never load a site's whole content to answer.
   * The workspace id comes from the request's Host header, never from the
   * browser, and each file must hold only that site's addresses.
   */
  chunkFiles?: (workspaceId: string) => Promise<readonly SitemapChunkFile[]>
}

type SecurityServerOptions = {
  /**
   * Extra addresses this app answers form posts from.
   *
   * Every write checks that the browser sending it was on a page of this app,
   * and the list of what counts is `CUSTOM_SHELL_APP_ORIGINS` — one flat set of
   * exact addresses, decided before the app starts. That is right for an app
   * with one address and impossible for an app whose addresses live in a table:
   * one deployment answering on many domains cannot name them in an
   * environment variable that a deploy would have to change.
   *
   * So the check asks here when its own list misses. Answer `true` only for an
   * address this app really does serve — saying yes to a stranger's domain
   * hands them the right to make writes from their own pages using a signed-in
   * visitor's session, which is the whole attack the check exists to stop.
   *
   * **This has to be synchronous.** The check that calls it is not awaited
   * anywhere, so a promise would be truthy on arrival and every origin would
   * pass. Look the answer up in memory — a cache the app fills when it saves,
   * never a database read from here.
   */
  isTrustedOrigin?: (origin: string) => boolean
}

/** Somebody made an account, or somebody signed in. */
export type AppAuthEvent = {
  kind: "register" | "signin"
  userId: string
}

type AuthServerOptions = {
  /**
   * Called when an account is made and every time one is signed in to.
   *
   * The shell owns signing in and is not open to being changed; this is the
   * app being *told*, after the fact, so it can do its own work — greet
   * somebody, give them starter content, record which of the app's own areas
   * they arrived through. The request is still in hand, so anything about it
   * that matters has to be read now.
   *
   * Both moments fire, because they are genuinely different and neither
   * implies the other: making an account starts no session (a verification
   * email has to be answered first), and most sign-ins are by people whose
   * account was made long ago.
   *
   * It runs on **every** sign-in, so make it safe to run again — the second
   * time and the hundredth should change nothing the first did not.
   *
   * A failure is logged and swallowed, never passed on. By the time this runs
   * the account exists or the session does, and neither can be taken back: a
   * throw here would show an error to somebody whose sign-in actually worked,
   * or fail a registration that already made the account and cannot be retried.
   * The shell holds the same line for its own security emails — see
   * `src/server/auth/security-alerts.ts`.
   */
  onAuthEvent?: (event: AppAuthEvent) => Promise<void>
}

/**
 * A background job the app rides on the shell's fifteen-second loop.
 *
 * `tick` is called on every pass and must claim its own work — two overlapping
 * passes have to be harmless, exactly as they are for the shell's own jobs. A
 * thrown tick is logged under `name` and never stops the loop or the other
 * workers.
 */
export type AppBackgroundWorker = {
  name: string
  tick: () => Promise<void>
}

type BackgroundServerOptions = {
  /**
   * The app's own background workers, run by the shell's one ticker.
   *
   * The shell has no boot hook — its loop starts on the first request and
   * fires every fifteen seconds — so an app that needs ongoing background
   * work (building previews, watching a feed) lists it here instead of
   * starting timers of its own. One loop means one place to look when
   * something ticks.
   */
  workers?: readonly AppBackgroundWorker[]
}

/** One kind of stored file the app keeps beside the library's own. */
export type AppStorageUse = { label: string; bytes: number }

type MediaServerOptions = {
  /**
   * Storage the app keeps for the library's files beside the files
   * themselves, such as Video's smooth copies, so the Media library's total
   * and its monthly cost count it too. `ownerId` is one person's files, or
   * null for everybody's. Unset means the library's files are all there is.
   */
  storageUsed?: (ownerId: string | null) => Promise<readonly AppStorageUse[]>
}

type AutomationServerOptions = {
  /**
   * What this app's own automation steps actually do, keyed by the same `kind`
   * the descriptor in `src/app/options.ts` uses.
   *
   * The two halves are deliberately apart. The descriptor draws the step and
   * says what a valid setting looks like, and the canvas needs that in the
   * browser; the executor reaches the database and must not go there.
   *
   * A `kind` the shell already runs is refused out loud. An app adds steps of
   * its own; it never quietly changes what one of the shell's does.
   */
  executors?: Record<string, AutomationExecutor>
  /**
   * Which of those steps a test run really runs. The rest are skipped, because
   * a test must not change anything outside itself. List a step only when what
   * it does in a test is what the admin testing it wants to see, and have it
   * read `testRun` to mark what it makes.
   */
  testRunKinds?: readonly string[]
}

/** The server's half of one kind of email block an app added. */
export type AppEmailBlockServer = {
  /**
   * Checks and cleans a block's content on its way into the database, as Rich
   * text is cleaned by the shell. Everything in it came from a browser. A
   * throw refuses the save.
   */
  clean: (content: AppEmailBlockContent) => AppEmailBlockContent
  /**
   * The block as email HTML: tables with inline styles, the one layout mail
   * apps agree on, with every word escaped. "" leaves the block out.
   *
   * Runs in the middle of a send, on content an older version may have saved,
   * so it must answer "" for content it can't read and never throw. The tokens
   * (`{{firstName}}`, `{{unsubscribe_url}}`) are filled in afterwards.
   */
  html: (content: AppEmailBlockContent, context: AppEmailBlockContext) => string
}

type EmailServerOptions = {
  /**
   * What each of the app's email blocks saves and looks like in an inbox, by
   * the same `key` the kind carries in `src/app/options.ts`.
   */
  blocks?: Record<string, AppEmailBlockServer>
}

/*
 * Readers, under the same two rules as the ones in `src/lib/app-options.ts`,
 * and for the same reason: an app's answers import app code, which imports
 * shell code, which can import this file.
 *
 *   1. Every reader is a `function`, never a `const`.
 *   2. Shell code calls them inside a request or a handler, never at the top
 *      level of a module.
 *
 * A default is written once, here, and call sites read through the reader
 * rather than reaching into `appServerOptions` with their own `??`.
 */

/**
 * What this app's own automation steps do, or nothing.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
/**
 * The app's reader for one of its front page row kinds, or null when it has
 * none. Asked per row while a front page is being answered.
 */
export function appFrontPageRowReader(
  appKind: string,
  options: AppServerOptions = appServerOptions
): AppFrontPageRowReader | null {
  return options.pages?.frontPageRowReaders?.[appKind] ?? null
}

/** The addresses the app keeps from pages an admin writes. */
export function appReservedPaths(
  options: AppServerOptions = appServerOptions
): readonly string[] {
  return options.pages?.reservedPaths ?? []
}

export function appAutomationExecutors(
  options: AppServerOptions = appServerOptions
): Record<string, AutomationExecutor> {
  return options.automations?.executors ?? {}
}

/** Whether the app lets a test run really run this step of its own. */
export function appStepRunsInTest(
  kind: string,
  options: AppServerOptions = appServerOptions
): boolean {
  const { executors, testRunKinds } = options.automations ?? {}
  return Boolean(
    testRunKinds?.includes(kind) && executors && Object.hasOwn(executors, kind)
  )
}

/**
 * The server's half of one of the app's email blocks, or null when the app has
 * no such kind (any more).
 */
export function appEmailBlock(
  appKind: string,
  options: AppServerOptions = appServerOptions
): AppEmailBlockServer | null {
  const blocks = options.email?.blocks
  return blocks && Object.hasOwn(blocks, appKind) ? blocks[appKind] : null
}

/**
 * The app's own background workers, or none.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export function appBackgroundWorkers(
  options: AppServerOptions = appServerOptions
): readonly AppBackgroundWorker[] {
  return options.background?.workers ?? []
}

/**
 * Where Stripe sends people back to, with the shell's own pages for anything
 * the app did not name.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export function appBillingReturnPaths(
  options: AppServerOptions = appServerOptions
): BillingReturnPaths {
  return {
    checkoutSuccess: "/account/billing/success",
    checkoutCancel: "/pricing",
    portalReturn: "/?account=billing",
    ...options.billing?.returnPaths,
  }
}

/**
 * Whether the app took this Stripe event as its own. No by default, which is
 * the shell's own answer today: every event is the shell's.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export async function appHandlesStripeEvent(
  event: Stripe.Event,
  options: AppServerOptions = appServerOptions
): Promise<boolean> {
  return (await options.billing?.onStripeEvent?.(event)) ?? false
}

/** App-owned choices shown on the workspace copy form, or none. */
export function appWorkspaceCopyChoices(
  options: AppServerOptions = appServerOptions
): readonly WorkspaceCopyChoice[] {
  return options.workspaces?.copyChoices ?? []
}

/** Copies app-owned workspace rows, or does nothing when the app has none. */
export async function copyAppWorkspace(
  input: WorkspaceCopyInput,
  options: AppServerOptions = appServerOptions
): Promise<void> {
  const configured = new Set(
    (options.workspaces?.copyChoices ?? []).map((choice) => choice.key)
  )
  if (input.choices.some((choice) => !configured.has(choice))) {
    throw new Error("That workspace copy choice is not available.")
  }
  await options.workspaces?.onCopy?.(input)
}

/**
 * Whether the app vouches for an address the origin check did not recognise.
 *
 * No by default, which is the shell's own answer today: only the configured
 * addresses pass. Deliberately not awaited — see the option's own note.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export function appTrustsOrigin(
  origin: string,
  options: AppServerOptions = appServerOptions
): boolean {
  return options.security?.isTrustedOrigin?.(origin) ?? false
}

/** The app's public sitemap rows, or none when it has not added any. */
export async function appSitemapEntries(
  workspaceId: string,
  options: AppServerOptions = appServerOptions
): Promise<readonly SitemapEntry[]> {
  return (await options.sitemap?.extraEntries?.(workspaceId)) ?? []
}

/**
 * The numbered sitemap files this app serves, or none.
 *
 * None is what the shell always did: one flat `/sitemap.xml` listing every
 * address. An app only answers here when it has more content than one file can
 * carry.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export async function appSitemapChunkFiles(
  workspaceId: string,
  options: AppServerOptions = appServerOptions
): Promise<readonly SitemapChunkFile[]> {
  return (await options.sitemap?.chunkFiles?.(workspaceId)) ?? []
}

/** Results from the app's own public search sources, or none when unset. */
export async function appSiteSearchResults(
  workspaceId: string,
  query: string,
  limit: number,
  options: AppServerOptions = appServerOptions
): Promise<SiteSearchResult[]> {
  const sources = options.search?.sources ?? []
  const groups = await Promise.all(
    sources.map((source) => source(workspaceId, query, limit))
  )
  return groups.flatMap((results) => results.slice(0, limit))
}

/**
 * Tells the app somebody registered or signed in, and never lets it get in the
 * way of either.
 *
 * The swallow is here rather than at the two call sites so the rule is written
 * once: by the time this runs the account or the session already exists, and a
 * throw would break something that genuinely worked. Logged, because a hook
 * that quietly stops running is a bug nobody would find.
 *
 * The argument is only ever passed by the tests, which check that an unset
 * option still means today's behaviour — written this way so that check keeps
 * working inside an app that has set the option.
 */
export async function notifyAppAuthEvent(
  event: AppAuthEvent,
  options: AppServerOptions = appServerOptions
): Promise<void> {
  const handler = options.auth?.onAuthEvent
  if (!handler) return

  try {
    await handler(event)
  } catch (error) {
    console.error(`app auth hook failed for ${event.kind}`, error)
  }
}

/**
 * The dashboards this app keeps saved views for, by kind, or none. The
 * argument is only passed by tests.
 */
export function appSavedViewScreens(
  options: AppServerOptions = appServerOptions
): Record<string, SavedViewScreen> {
  return options.savedViews?.screens ?? {}
}

export function appStorageUsed(options: AppServerOptions = appServerOptions) {
  return options.media?.storageUsed ?? null
}
