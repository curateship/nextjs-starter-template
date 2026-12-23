import { z } from "zod"

import type { WebInbox } from "@/lib/account-emails/mailbox"
import type { EmailPageName } from "@/lib/account-emails/tasks"
import { callPhone, PhoneActionError, type PhoneTarget } from "@/server/phones/dispatch"

/**
 * The typed way to talk to a running browser container.
 *
 * The container exposes a handful of named routines over HTTP on its command
 * port, each one belonging to a network: `reddit/search`,
 * `reddit/thread` and so on. This file is the only caller, and it parses every
 * answer before handing it on, so a redesign that changes the shape of what
 * comes back fails here with a sentence rather than three layers later with
 * `undefined is not an object`.
 *
 * The network is part of the address rather than assumed, so Instagram's own
 * routines slot in beside Reddit's with nothing here to change but the calls
 * at the bottom.
 */

/** Long enough for a slow page behind a residential proxy, short enough to give up. */
const DEFAULT_TIMEOUT_MS = 60_000

/** Starting a container and waiting for Reddit's first paint takes a while. */
const HEALTH_TIMEOUT_MS = 5_000

/**
 * A comment is a whole visit: a few minutes in the feed, the post read, the
 * comment typed at a person's pace (about two minutes for 900 characters),
 * then a little more feed. A warm-up is the same visit without the comment.
 * The launcher gives either 900 seconds and the visit plans to finish well
 * inside that; the app waits a little longer so it hears the launcher's own
 * answer rather than giving up first. Whatever happens, a comment job is
 * never tried twice.
 */
const VISIT_TIMEOUT_MS = 930_000

/**
 * A rules read or a comment check may have to load a Reddit page first, which
 * the browser gives 45 seconds, and then make its requests. On 11 Oct 2026 a
 * comment check in a browser just opened overran the default 60 seconds three
 * times in a row while a warm one answered in a few. The launcher allows any
 * routine 90 seconds, so waiting longer than that hears its own answer.
 */
const PAGE_THEN_READ_TIMEOUT_MS = 120_000

export class BrowserCommandError extends Error {
  readonly routine: string
  readonly status: number

  constructor(routine: string, status: number, message: string) {
    super(message)
    this.name = "BrowserCommandError"
    this.routine = routine
    this.status = status
  }
}

export type BrowserTarget = {
  /**
   * Where the command port answers: 127.0.0.1 on a Mac, where it is
   * published, or the container's name on the live server's Docker network
   * (`placement.ts`).
   */
  host: string
  /** The command port. */
  port: number
  /** The shared secret the container was started with. */
  token: string
}

/**
 * Where a routine runs: a browser container, or a phone on the rack. A
 * phone gets the same routine names and its answers are checked against the
 * same shapes, so nothing above this file knows which one it was.
 */
export type CommandTarget = BrowserTarget | PhoneTarget

/** The answer, checked against its shape, the same way for a browser and a phone. */
function checked<T>(routine: string, status: number, parsed: unknown, shape: z.ZodType<T>): T {
  const result = shape.safeParse(parsed)
  if (!result.success) {
    throw new BrowserCommandError(
      routine,
      status,
      `The browser answered ${routine} in a shape this app does not know: ${result.error.issues
        .map((issue) => `${issue.path.join(".") || "(root)"} ${issue.message}`)
        .join("; ")}`
    )
  }
  return result.data
}

/**
 * One routine on a browser or a phone, its answer checked against `shape`.
 * Exported for the phone-only networks' calls
 * (`src/server/social/phone-apps/calls.ts`), which never run in a browser.
 */
export async function call<T>(
  target: CommandTarget,
  routine: string,
  args: Record<string, unknown> | null,
  shape: z.ZodType<T>,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
  if ("phone" in target) {
    let answer: unknown
    try {
      answer = await callPhone(target, routine, args, timeoutMs)
    } catch (error) {
      if (error instanceof PhoneActionError) throw new BrowserCommandError(routine, 0, error.message)
      throw error
    }
    return checked(routine, 200, answer, shape)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let response: Response
  try {
    response = await fetch(`http://${target.host}:${target.port}/${routine}`, {
      method: args === null ? "GET" : "POST",
      headers: {
        "x-promo-token": target.token,
        ...(args === null ? {} : { "content-type": "application/json" }),
      },
      body: args === null ? undefined : JSON.stringify(args),
      signal: controller.signal,
    })
  } catch (error) {
    // An abort and a refused connection are different problems and a person
    // can act on each: one means the page is stuck, the other means the
    // container is not there.
    const stuck = controller.signal.aborted
    throw new BrowserCommandError(
      routine,
      0,
      stuck
        ? `The browser did not answer ${routine} within ${Math.round(timeoutMs / 1000)} seconds.`
        : `The browser is not listening on ${target.host}:${target.port}. ${
            error instanceof Error ? error.message : String(error)
          }`
    )
  } finally {
    clearTimeout(timer)
  }

  const text = await response.text()
  let parsed: unknown = null
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    throw new BrowserCommandError(
      routine,
      response.status,
      `The browser answered ${routine} with something that is not JSON.`
    )
  }

  if (!response.ok) {
    const message =
      parsed && typeof parsed === "object" && "error" in parsed
        ? String((parsed as { error: unknown }).error)
        : `status ${response.status}`
    throw new BrowserCommandError(routine, response.status, message)
  }

  return checked(routine, response.status, parsed, shape)
}

/** A post as the browser read it. Seconds, not a Date: JSON has no dates. */
const postShape = z.object({
  redditId: z.string(),
  permalink: z.string(),
  subreddit: z.string(),
  title: z.string(),
  body: z.string(),
  /**
   * Where a link post points, as Reddit gave it, or "". Defaults to "" so a
   * browser image built before link posts were read still answers.
   */
  linkUrl: z.string().default(""),
  author: z.string(),
  score: z.number(),
  commentCount: z.number(),
  postedAtSeconds: z.number().nullable(),
  /** Where Reddit put it in its own relevance order, 0 being first. */
  position: z.number().default(0),
})

export type BrowserPost = z.infer<typeof postShape>

const searchShape = z.object({
  /** "json" when Reddit's own data answered, "page" when it was scraped. */
  source: z.enum(["json", "page"]),
  posts: z.array(postShape),
  url: z.string(),
})

const replyShape = z.object({
  author: z.string(),
  text: z.string(),
  score: z.number(),
  /**
   * The reply's own address on Reddit, from Reddit's data, or "". Read to
   * find the link of a comment a phone posted (`comment-link.ts`); "" from
   * the page fallback and from an image built before it was read.
   */
  permalink: z.string().default(""),
})

const threadShape = z.object({
  source: z.enum(["json", "page"]),
  post: postShape.nullable(),
  replies: z.array(replyShape),
})

/**
 * The account's karma and when it was made, read from the same "who am I"
 * answer as the handle. Null when signed out, and from an image built before
 * these were read, so an old browser answers rather than failing the shape.
 */
const accountFigures = {
  karma: z.number().nullable().default(null),
  /** Seconds since 1970, as Reddit gives it. */
  createdSeconds: z.number().nullable().default(null),
}

const stateShape = z.object({
  /** Null means signed out. */
  handle: z.string().nullable(),
  ...accountFigures,
  /** True when a challenge or captcha needs a person. */
  blocked: z.boolean(),
  reason: z.string().default(""),
  /** Reddit's own words when the page says the account is suspended or locked (Bans task, part 7), or null. */
  banScreen: z.string().nullable().default(null),
  url: z.string().default(""),
})


const quickStateShape = z.object({
  /**
   * False when the page is not on the network's site, so a cookie read from
   * it would say "signed out" about an account that is signed in. Nothing is
   * written down from an answer that was not checked.
   */
  checked: z.boolean(),
  handle: z.string().nullable(),
  ...accountFigures,
  blocked: z.boolean(),
  reason: z.string().default(""),
  banScreen: z.string().nullable().default(null),
})

/** One read of a profile's own data. Status 0 means the request never got an answer. */
const profileReadShape = z.object({
  status: z.number(),
  found: z.boolean(),
  suspended: z.boolean(),
})

/**
 * The account's half of a health reading. The profile as a stranger sees it
 * is the reader's half (`redditStrangerProfile`), never read in here.
 */
const accountHealthShape = z.object({
  handle: z.string().nullable(),
  ...accountFigures,
  blocked: z.boolean(),
  reason: z.string().default(""),
  /** Null when signed out, since there is no profile to ask about. */
  profile: z.object({ signedIn: profileReadShape }).nullable(),
})


/** The visit around a comment or a warm-up, as the browser reports it. */
const visitShape = z.object({
  beforeSeconds: z.number(),
  afterSeconds: z.number(),
  postsOpened: z.number(),
  reachedBy: z.enum(["subreddit", "address"]),
  scrolls: z.number(),
  problems: z.array(z.string()),
})

/**
 * The visit is optional on purpose. A comment answer that failed this shape
 * would be recorded as failed after Reddit took it, so an image built before
 * visits still answers with the address alone.
 */
const commentShape = z.object({
  commentUrl: z.string(),
  visit: visitShape.nullable().default(null),
})

/** What a day's warm-up did: its time in the feed, and the subreddits it joined. */
const warmUpShape = z.object({
  feedSeconds: z.number(),
  postsOpened: z.number(),
  scrolls: z.number(),
  /** Lower case, as asked. "Already" means Reddit showed it joined before the press. */
  joined: z.array(z.string()),
  alreadyJoined: z.array(z.string()),
  problems: z.array(z.string()),
})


/**
 * A subreddit's posted rules. `answered` false means Reddit would not say,
 * which is not the same answer as a subreddit with no rules.
 */
const rulesShape = z.object({
  answered: z.boolean(),
  /** Reddit's own status for the JSON request; 0 means no answer at all. */
  status: z.number(),
  source: z.enum(["json", "page"]),
  rules: z.array(z.object({ title: z.string(), description: z.string() })),
})


/**
 * One sent comment, read again. `seenAs` says whose view decided it: a
 * stranger's, which shows a moderator's removal, or the account's own when
 * Reddit refused the stranger, which may not.
 */
const commentCheckShape = z.object({
  seenAs: z.enum(["stranger", "you"]),
  visible: z.boolean(),
  /** Reddit's own words in place of the comment, "[removed]" or "[deleted]". */
  removedText: z.string().default(""),
  /** Null when Reddit hides the score for now. */
  upvotes: z.number().nullable(),
  replies: z.number(),
  /**
   * The replies directly under the comment, with their words. Empty from an
   * image built before replies were read, which the check then stores as
   * "not read" rather than "none".
   */
  incoming: z
    .array(
      z.object({
        id: z.string(),
        author: z.string(),
        text: z.string(),
        score: z.number(),
        url: z.string(),
        postedAtSeconds: z.number().nullable(),
      })
    )
    .optional(),
})


const healthShape = z.object({ ok: z.boolean() })

const identityIdShape = z.object({
  /** sha256 of the identity file in the profile's volume. */
  id: z.string(),
  /** True when this launch made it: the profile's first, or a renewal. */
  made: z.boolean(),
})

const identityReadingShape = z.object({
  userAgent: z.string(),
  platform: z.string(),
  oscpu: z.string().default(""),
  hardwareConcurrency: z.number(),
  screen: z.object({ width: z.number(), height: z.number(), colorDepth: z.number() }),
  devicePixelRatio: z.number(),
  gpuVendor: z.string(),
  gpuRenderer: z.string(),
  fonts: z.array(z.string()),
  timezone: z.string(),
  languages: z.array(z.string()),
})

const siteCheckShape = z.object({
  address: z.string(),
  country: z.string(),
  addressTimezone: z.string(),
  webrtc: z.object({
    available: z.boolean(),
    addresses: z.array(z.string()),
    error: z.string().optional(),
  }),
  identity: identityReadingShape,
  // Proxy quality, parts 18 to 20. Defaults, so a browser image from before
  // these reads still answers; its lines then say they were not read.
  dns: z
    .object({
      servers: z.array(z.object({ address: z.string(), country: z.string().default(""), network: z.string().default("") })),
      error: z.string().optional(),
    })
    .nullable()
    .default(null),
  ipv6: z.object({ available: z.boolean(), address: z.string().default("") }).nullable().default(null),
  connection: z.object({ system: z.string().default(""), error: z.string().optional() }).nullable().default(null),
})

const openPageShape = z.object({ opened: z.boolean(), reason: z.string().default("") })

/** Opens one of the pages the browser knows by name in a new tab of the live browser (Proxy quality, part 22; Emails task 02). */
export function browserOpenPage(target: CommandTarget, page: "whoer" | "browserleaks" | EmailPageName) {
  return call(target, "browser/open_page", { page }, openPageShape)
}


/**
 * Is the container's command server up? Says nothing about any network.
 *
 * The one routine with no network in front of it, because "the container is
 * up" and "the browser can reach Reddit" are different questions and a person
 * needs to be told which one failed.
 */
export function browserHealth(target: CommandTarget) {
  return call(target, "health", null, healthShape, HEALTH_TIMEOUT_MS)
}

/** Which identity the browser launched with, and whether it made it just now. */
export function browserIdentityId(target: CommandTarget) {
  return call(target, "identity", null, identityIdShape, HEALTH_TIMEOUT_MS)
}

/** The machine a site believes it is talking to, read in a tab of its own. */
export function browserIdentity(target: CommandTarget) {
  return call(target, "browser/identity", {}, identityReadingShape)
}

/**
 * What a website sees through this browser: its outside address, country and
 * clock, every address offered for a video call, and the identity.
 */
export function browserSiteCheck(target: CommandTarget) {
  return call(target, "browser/site_check", {}, siteCheckShape)
}

const readEmailShape = z.object({
  checked: z.boolean(),
  signedIn: z.boolean(),
  email: z.string().nullable(),
  reason: z.string().default(""),
})

/**
 * The email an account is signed up with, read off its network's own
 * account page in a tab of its own (Emails task, part 2). Nothing on the
 * page is typed into or pressed.
 */
export function browserReadEmail(target: CommandTarget, network: string) {
  return call(target, "browser/read_email", { network }, readEmailShape)
}

const mailboxCodeShape = z.object({
  checked: z.boolean(),
  signedIn: z.boolean(),
  account: z.string().nullable(),
  code: z.string().nullable(),
  reason: z.string().default(""),
})

/**
 * The newest emailed code from one sender, read in the mailbox's own web page
 * inside this profile (Emails task, part 9). It never signs in to the mailbox.
 */
export function browserMailboxCode(target: CommandTarget, input: { inbox: "gmail" | "outlook"; sender: string }) {
  // The mailbox is looked at up to five times while the email arrives.
  return call(target, "browser/mailbox_code", input, mailboxCodeShape, PAGE_THEN_READ_TIMEOUT_MS)
}

const enterTextedCodeShape = z.object({ typed: z.boolean(), reason: z.string().default("") })

/**
 * Types a code texted to a bought number into the tab of this browser that is
 * asking for one (Numbers task, part 4). Nothing is typed when no page asks.
 */
export function browserEnterTextedCode(target: CommandTarget, code: string) {
  return call(target, "browser/enter_texted_code", { code }, enterTextedCodeShape)
}

/** A mailbox takes a while to draw behind a proxy; the launcher gives it 150 seconds and the app hears its answer. */
const MAILBOX_TIMEOUT_MS = 180_000

const mailboxLook = { checked: z.boolean(), signedIn: z.boolean(), account: z.string().nullable() }

const mailRowsShape = z.object({
  ...mailboxLook,
  /** False when the page never showed a mailbox at all, which is not the same as an empty one. */
  drawn: z.boolean().default(true),
  rows: z.array(
    z.object({
      key: z.string(),
      senderName: z.string(),
      senderAddress: z.string(),
      subject: z.string(),
      preview: z.string(),
      unread: z.boolean(),
      receivedAt: z.string().nullable(),
    })
  ),
})

/** A mailbox's newest 50 messages, or what the provider's own search finds. It opens none of them and never signs in. */
export function browserMailRows(target: CommandTarget, input: { inbox: WebInbox; query?: string }) {
  return call(target, "mail/read", input, mailRowsShape, MAILBOX_TIMEOUT_MS)
}

const mailMessageShape = z.object({
  ...mailboxLook,
  message: z
    .object({ senderName: z.string(), senderAddress: z.string(), subject: z.string(), text: z.string(), links: z.number() })
    .nullable(),
})

/** One message, as text. Its pictures are never loaded. */
export function browserMailMessage(target: CommandTarget, input: { inbox: WebInbox; key: string; query?: string }) {
  return call(target, "mail/message", input, mailMessageShape, MAILBOX_TIMEOUT_MS)
}

const mailLinkShape = z.object({ ...mailboxLook, opened: z.boolean(), reason: z.string().default("") })

/**
 * Opens a message's confirm link in the profile. The browser finds the link
 * itself and opens it only on one of `domains`; no address is ever sent.
 */
export function browserMailLink(target: CommandTarget, input: { inbox: WebInbox; key: string; domains: string[]; mailbox: string }) {
  return call(target, "mail/link", input, mailLinkShape, MAILBOX_TIMEOUT_MS)
}

/** Whose mailbox is signed in, for a sign-up just finished. */
export function browserMailAddress(target: CommandTarget, inbox: WebInbox) {
  return call(target, "mail/address", { inbox }, z.object(mailboxLook), PAGE_THEN_READ_TIMEOUT_MS)
}

const recoveryShape = z.object({ checked: z.boolean(), signedIn: z.boolean(), email: z.string(), phone: z.string(), hidden: z.boolean() })

/** The recovery email and phone the provider's own page shows. */
export function browserMailRecovery(target: CommandTarget, input: { inbox: WebInbox; own: string }) {
  return call(target, "mail/recovery", input, recoveryShape, PAGE_THEN_READ_TIMEOUT_MS)
}

/**
 * Types into the box the cursor is in, at a person's pace, because a person
 * pressed a button. With `domains`, only on one of those sites.
 */
export function browserTypeHere(target: CommandTarget, input: { text: string; domains?: readonly string[] }) {
  return call(target, "mail/type_here", input, enterTextedCodeShape)
}

/**
 * Who the browser is signed in to Reddit as, and whether anything is in the
 * way. Sends the page to Reddit's front page to find out, so it runs only for
 * a `check` job a person asked for. A sign-in form being typed into would be
 * replaced.
 */
export function redditState(target: CommandTarget) {
  return call(target, "reddit/state", null, stateShape)
}

/**
 * The same question without moving the page: Reddit's own "who am I" read
 * with the page's cookies, and the challenge signs on whatever is on screen.
 * The browser program asks this after every Reddit job.
 */
export function redditQuickState(target: CommandTarget) {
  return call(target, "reddit/quick_state", {}, quickStateShape)
}

/**
 * Karma, account age, and the profile read as the account, in a tab of its
 * own so the page a person may be using never moves. A read, so the ticker
 * may ask for it on a schedule.
 */
export function redditHealth(target: CommandTarget) {
  return call(target, "reddit/health", {}, accountHealthShape)
}

/**
 * A profile as a stranger sees it, asked from the reader browser, signed in
 * to nobody, in a tab of its own.
 */
export function redditStrangerProfile(target: CommandTarget, args: { handle: string }) {
  return call(target, "reddit/stranger_profile", { ...args }, profileReadShape, PAGE_THEN_READ_TIMEOUT_MS)
}

/**
 * A keyword's search, or a watch's new posts: an empty query with one
 * subreddit reads that subreddit's newest posts instead.
 */
export function redditSearch(
  target: CommandTarget,
  args: { query: string; subreddit?: string; sort: string; window: string }
) {
  return call(target, "reddit/search", { ...args }, searchShape)
}

/** A post and its replies. `sort` "new" puts the newest replies first, as a just-posted comment is. */
export function redditThread(
  target: CommandTarget,
  args: { permalink: string; replyLimit?: number; sort?: "new" }
) {
  return call(target, "reddit/thread", { ...args }, threadShape)
}

/**
 * Writes one Reddit comment, inside a visit: feed before, the post reached
 * through its subreddit where it can be, feed after. Only ever called after a
 * person pressed Post, which is enforced by the endpoint that calls it rather
 * than here.
 */
export function redditComment(
  target: CommandTarget,
  args: { permalink: string; text: string; subreddit: string }
) {
  return call(target, "reddit/comment", { ...args }, commentShape, VISIT_TIMEOUT_MS)
}

/** Where a reply landed, and the visit around it. */
const replySentShape = z.object({
  replyUrl: z.string(),
  visit: visitShape.nullable().default(null),
})

/**
 * Answers one reply under a comment the account sent, in that reply's own
 * box, inside the same visit a comment gets. Only ever called after a person
 * pressed Reply, which the endpoint that queues it enforces.
 */
export function redditReply(target: CommandTarget, args: { replyUrl: string; text: string }) {
  return call(target, "reddit/reply", { ...args }, replySentShape, VISIT_TIMEOUT_MS)
}

/**
 * A warming account's daily visit: the feed, a few posts, and joining the
 * subreddits named. Nothing is written and nothing is voted on.
 */
export function redditWarmUp(target: CommandTarget, args: { subreddits: string[] }) {
  return call(target, "reddit/warm_up", { ...args }, warmUpShape, VISIT_TIMEOUT_MS)
}

/**
 * The rules a subreddit has posted. Goes to the subreddit's rules page, so it
 * runs as a job of its own in the profile's lane, never during a comment.
 */
export function redditRules(target: CommandTarget, args: { subreddit: string }) {
  return call(target, "reddit/rules", { ...args }, rulesShape, PAGE_THEN_READ_TIMEOUT_MS)
}

/** A sent comment's upvotes, replies, and whether a stranger still sees it. */
export function redditCommentCheck(target: CommandTarget, args: { commentUrl: string }) {
  return call(target, "reddit/comment_check", { ...args }, commentCheckShape, PAGE_THEN_READ_TIMEOUT_MS)
}

/** What deleting or editing a comment found when it looked again afterwards. */
const commentChangeShape = z.object({
  /** True when the account's own view of the comment shows the change. */
  done: z.boolean(),
})

/**
 * Deletes one comment the account sent, from that account's own browser,
 * through the comment's own menu. Only ever called after a person pressed
 * Delete on the Comments screen and confirmed it.
 */
export function redditDeleteComment(target: CommandTarget, args: { commentUrl: string }) {
  return call(target, "reddit/delete_comment", { ...args }, commentChangeShape, PAGE_THEN_READ_TIMEOUT_MS)
}

/**
 * Changes the words of one comment the account sent, typed like a person
 * into the comment's own edit box. Only ever called after a person pressed
 * Save changes on the Comments screen.
 */
export function redditEditComment(target: CommandTarget, args: { commentUrl: string; text: string }) {
  return call(target, "reddit/edit_comment", { ...args }, commentChangeShape, VISIT_TIMEOUT_MS)
}

/** Where a post of your own landed, and the visit around it. */
const submitShape = z.object({
  postUrl: z.string(),
  visit: visitShape.nullable().default(null),
})

/**
 * Sends a post of your own to a subreddit, inside the same visit a comment
 * gets: feed before, the subreddit's submit page, title and words typed like
 * a person, feed after. Only ever called after a person pressed Post.
 */
export function redditSubmit(
  target: CommandTarget,
  args: { subreddit: string; title: string; body: string; kind?: "text" | "picture" | "link"; imageUrl?: string; linkUrl?: string }
) {
  // A picture or link post goes to a routine of its own name, so a browser image
  // built before them refuses it outright instead of sending a title-only text post.
  const routine = args.kind === "picture" || args.kind === "link" ? "reddit/submit_media" : "reddit/submit"
  return call(target, routine, { ...args }, submitShape, VISIT_TIMEOUT_MS)
}
