/**
 * The social choices and shapes both halves of the app need, whatever the
 * network.
 *
 * **Why these are here and not in `src/server/social/schema.ts`.** A runtime
 * value imported out of a `@/server/*` module drags that module's whole import
 * graph into the browser's bundle: the database driver, the AI key store, and
 * eventually the cookie helpers, which the build then refuses outright with
 * "Import denied in client environment". It cost one failed build to find out.
 * The shell learned the same lesson with `AI_USAGE_RANGES`, and the note on it
 * in `src/lib/ai/ai-models.ts` says so.
 *
 * So anything a panel needs at runtime lives here, and the schema imports it
 * from this file rather than the other way round. Types alone are erased at
 * compile time and are safe to import from anywhere.
 *
 * What belongs here is what every network will share: an account, a proxy, a
 * found post, a draft, a job. What belongs to one network — Reddit's own sort
 * orders, for instance — goes in `reddit/options.ts` beside it.
 */

/** Where a found post has got to. Only a person moves it, except "commented". */
export const FIND_STATUSES = [
  "new",
  "shortlisted",
  "skipped",
  "commented",
] as const
export type FindStatus = (typeof FIND_STATUSES)[number]

/**
 * The kinds of work the browser process does.
 *
 * `open`, `close` and `check` exist because the browser program is the only
 * thing that ever starts, stops or drives a browser. A dashboard that wants a
 * browser open writes an `open` job and reads the session row, rather than
 * starting one itself and leaving the browser program without the key to it.
 * `health` reads an account's karma, age and how its profile looks to a
 * stranger, from the Check now button or the ticker once a day.
 * `rules` reads the posted rules of the subreddits a search brought in, once
 * each. `comment_check` reads one sent comment again; it is not `check`,
 * which already means a person's look at a profile's browser.
 * `profile_check` is the stranger's half of a health reading, and
 * `warm_up` is a new account's daily visit to Reddit. `reply` answers a
 * reply under a sent comment, from the account that sent the comment.
 * `submit` sends a post of your own, and `delete_comment` and `edit_comment`
 * change a sent comment, each from the account that sent it. `help_read`
 * reads the newest posts in one account's everyday subreddits, and
 * `promo_threads` looks for a subreddit's self-promotion thread.
 * `forget` closes a browser profile and deletes its saved sign-in, after its
 * account moved to a phone, and `comment_link` finds the address of a
 * comment a phone posted, which the Reddit app does not show.
 * `app_post` posts a photo or video on Instagram or TikTok, `app_profile`
 * changes an account's profile there, `inbox_read` reads the messages or
 * comments a phone's notification said arrived, and `inbox_reply` answers
 * one, each from the account's own phone (phone farm file 06).
 *
 * The `medium_` kinds are Medium's (`workspace/tasks/Medium/01-medium-features.md`):
 * a keyword's search, one story read in full, and a sent response or article
 * read again, all in the reader; and from the account's own browser, opening
 * Medium's emailed sign-in link, a response or an answer, an article, an
 * edit, a delete, an article's views and reads, the daily warm-up, a story
 * put on the account's Medium list, and what a publication allows it.
 * `medium_profile` and `medium_find` are the reader's two lookups for an
 * account on a phone, whose app shows neither when it joined nor where a
 * response landed.
 *
 * The `x_` kinds are X's (`workspace/tasks/X/01-x-features.md`). X shows
 * nothing to a visitor who is not signed in, so its reads run in a search
 * account's browser (`X_SEARCHER_JOB_KINDS`), never the signed-out reader
 * and never an account that posts: a keyword's search, one post read with its
 * top replies, a sent reply or post read again, the posts naming an account,
 * the trends, a look-up of accounts, a community's rules, and the search-ban
 * look. From the account's own browser or phone: the sign-in code, a reply,
 * quote or answer, a post or thread of its own, an edit, a delete, a follow,
 * the daily warm-up, and an account put on its public list. X's direct
 * messages use `inbox_read` and `inbox_reply`, in a browser as on a phone.
 *
 * The `linkedin_` kinds are LinkedIn's
 * (`workspace/tasks/LinkedIn/01-linkedin-features.md`). LinkedIn shows almost
 * nothing to a visitor who is not signed in, so its reads run in a search
 * account's browser, as X's do (`LINKEDIN_SEARCHER_JOB_KINDS`): a keyword's
 * search, one post read with its top comments, a sent comment or post read
 * again, a look-up of people and pages, a group's rules, and the weekly look
 * at whether an account's comments still show. From the account's own
 * browser or phone: the emailed sign-in code, a comment, a reply or an
 * answer, a post, repost or newsletter issue of its own, an edit, a delete,
 * a connection request, reading and accepting the requests waiting on it,
 * who viewed its profile, its own numbers, its own feed, and the daily
 * warm-up. LinkedIn's messages use `inbox_read` and `inbox_reply`, in a
 * browser as on a phone.
 *
 * `READER_JOB_KINDS` run in the signed-out reader browser, never in the
 * account's own: the account Reddit sees commenting never searches.
 *
 * The `youtube_` kinds are YouTube's
 * (`workspace/tasks/YouTube/01-youtube-features.md`), each run as the channel
 * itself, in its own browser or on its phone: an upload, a long video or a
 * Short, and the daily reading of the channel's subscribers and each video's
 * numbers. The comments under its videos use `inbox_read` and `inbox_reply`,
 * in a browser as on a phone.
 *
 * `ig_search`, `ig_comments` and `ig_same_idea` are IG Research's reads of
 * Instagram, in a reading account's browser (`workspace/docs/ig-research.md`).
 * `ig_account` is IG Account Tracker's read of one account
 * (`workspace/docs/ig-account-tracker.md`), on the same reading accounts.
 */
export type JobKind =
  | "search"
  | "thread"
  | "comment"
  | "reply"
  | "open"
  | "close"
  | "check"
  | "site_check"
  | "backup"
  | "restore"
  | "health"
  | "rules"
  | "comment_check"
  | "post_check"
  | "post_answer"
  | "profile_check"
  | "warm_up"
  | "submit"
  | "delete_comment"
  | "edit_comment"
  | "help_read"
  | "promo_threads"
  | "forget"
  | "comment_link"
  | "app_post"
  | "app_profile"
  | "app_warm_up"
  | "ban_look"
  | "inbox_read"
  | "inbox_reply"
  | "medium_search"
  | "medium_story"
  | "medium_check"
  | "medium_sign_in"
  | "medium_respond"
  | "medium_publish"
  | "medium_edit"
  | "medium_delete"
  | "medium_stats"
  | "medium_warm_up"
  | "medium_list_add"
  | "medium_publication"
  | "medium_profile"
  | "medium_find"
  | "x_search"
  | "x_read"
  | "x_check"
  | "x_mentions"
  | "x_trends"
  | "x_lookup"
  | "x_community"
  | "x_reach"
  | "x_code"
  | "x_reply"
  | "x_publish"
  | "x_edit"
  | "x_delete"
  | "x_follow"
  | "x_warm_up"
  | "x_list_add"
  | "linkedin_search"
  | "linkedin_read"
  | "linkedin_check"
  | "linkedin_lookup"
  | "linkedin_group"
  | "linkedin_seen"
  | "linkedin_code"
  | "linkedin_comment"
  | "linkedin_publish"
  | "linkedin_edit"
  | "linkedin_delete"
  | "linkedin_connect"
  | "linkedin_invites"
  | "linkedin_accept"
  | "linkedin_viewers"
  | "linkedin_numbers"
  | "linkedin_feed"
  | "linkedin_warm_up"
  | "youtube_upload"
  | "youtube_health"
  // The Emails task: which email an account is signed up with, read on its
  // network's own page (part 2), and an emailed code read from its mailbox
  // in its own profile (part 9).
  | "email_read"
  | "mailbox_code"
  // Making and reading emails (workspace/tasks/Emails/02-make-and-manage-emails.md):
  // a page opened or read for an email task, something typed because a person
  // pressed a button, a mailbox's newest messages, one message or a search
  // read for a waiting page, and a confirm link opened.
  | "email_page"
  | "email_look"
  | "type_here"
  | "mail_read"
  | "mail_message"
  | "mail_search"
  | "mail_link"
  // The Numbers task: a code texted to a bought number, typed into the
  // account's own browser (workspace/tasks/Numbers/01-texted-code-numbers.md, part 4).
  | "texted_code"
  // IG Research's reads, in a reading account's browser (workspace/docs/ig-research.md).
  | "ig_search"
  | "ig_comments"
  | "ig_same_idea"
  // IG Account Tracker's read of one account, on the same reading accounts (workspace/docs/ig-account-tracker.md).
  | "ig_account"
  // TikTok Account Tracker's read of one account on a TikTok account's phone, when TikTok refuses the server
  // (workspace/docs/tiktok-account-tracker.md).
  | "tiktok_account"

/** The kinds that name a profile and an email or an email task, and run in that profile whatever its accounts are doing. */
export const PROFILE_MAIL_JOB_KINDS: readonly JobKind[] = ["email_page", "email_look", "type_here", "mail_read", "mail_message", "mail_search", "mail_link"]

/** The kinds that run in the reader browser, signed in to nobody. */
export const READER_JOB_KINDS: readonly JobKind[] = [
  "search",
  "thread",
  "rules",
  "comment_check",
  "post_check",
  "profile_check",
  "help_read",
  "promo_threads",
  "comment_link",
  "medium_search",
  "medium_story",
  "medium_check",
  "medium_profile",
  "medium_find",
]

/**
 * X's reads, which run in a search account's browser: signed in to a
 * throwaway X account that never posts (parts 3 to 5).
 */
export const X_SEARCHER_JOB_KINDS: readonly JobKind[] = [
  "x_search",
  "x_read",
  "x_check",
  "x_mentions",
  "x_trends",
  "x_lookup",
  "x_community",
  "x_reach",
]

/**
 * IG Research's and IG Account Tracker's reads, which run in a reading
 * account's browser: signed in to a throwaway Instagram account that never
 * posts (`workspace/docs/ig-research.md`, `workspace/docs/ig-account-tracker.md`).
 */
export const IG_READER_JOB_KINDS: readonly JobKind[] = ["ig_search", "ig_comments", "ig_same_idea", "ig_account"]

/**
 * LinkedIn's reads, which run in a search account's browser: signed in to a
 * spare LinkedIn account that never comments or posts (part 3).
 */
export const LINKEDIN_SEARCHER_JOB_KINDS: readonly JobKind[] = [
  "linkedin_search",
  "linkedin_read",
  "linkedin_check",
  "linkedin_lookup",
  "linkedin_group",
  "linkedin_seen",
]

/**
 * The kinds that write to a network from an account's own browser or phone,
 * each because a person pressed a button. Every one is tried once and never handed back
 * after its browser stopped part-way, because a second go could post twice.
 */
export const WRITE_JOB_KINDS: readonly JobKind[] = [
  "comment",
  "reply",
  "post_answer",
  "submit",
  "delete_comment",
  "edit_comment",
  "app_post",
  "app_profile",
  "inbox_reply",
  "medium_respond",
  "medium_publish",
  "medium_edit",
  "medium_delete",
  "medium_list_add",
  "x_reply",
  "x_publish",
  "x_edit",
  "x_delete",
  "x_follow",
  "x_list_add",
  "linkedin_comment",
  "linkedin_publish",
  "linkedin_edit",
  "linkedin_delete",
  "linkedin_connect",
  "linkedin_accept",
  "youtube_upload",
]

/**
 * The kinds that comment on somebody else's post, or reach out to a person
 * found while commenting: what Pause commenting holds back on the Commenting
 * dashboard (part 20 of `workspace/tasks/Projects/commenting-dashboard.md`).
 * A post of your own, its edits and the answers in your own inbox are not
 * among them, so they keep going out.
 */
export const COMMENTING_JOB_KINDS: readonly JobKind[] = [
  "comment",
  "reply",
  "post_answer",
  "medium_respond",
  "x_reply",
  "linkedin_comment",
  "linkedin_connect",
]

/**
 * The account's profile, asked for once signed in and once signed out, as it
 * is stored. Only what was seen: each answer's status, whether it carried a
 * profile, and whether Reddit marked it suspended. The words are worked out
 * when it is shown (`profileCheckWords`), never stored.
 */
export type ProfileCheck = {
  /** The handle that was asked about, which may not be the one signed in now. */
  handle: string
  /** Status 0 means the request got no answer at all. */
  signedInStatus: number
  signedInFound: boolean
  signedOutStatus: number
  signedOutFound: boolean
  suspended: boolean
  /** When it was read, as an ISO date, since this is stored as JSON. */
  readAt: string
}

/**
 * What every Reddit job and the settings tab say when the account's browser
 * profile is gone. Here rather than beside the code that throws it, because
 * the settings tab's error lookup needs the same words at runtime.
 */
export const NO_PROFILE_MESSAGE =
  "This Reddit account has no browser profile or phone, so it can't post. Pick where it runs with its settings button on the Accounts dashboard."

/**
 * Why Post is off on the Projects dashboard before an account is picked. A
 * comment always goes out from the account picked in the dropdown beside
 * Post, so there is never a default one to fall back to.
 */
export const PICK_AN_ACCOUNT = "Pick an account under Comment as."

/**
 * What a search, a reply read or a stranger's check says when no reader
 * browser is picked. They are refused rather than run in the account's own
 * browser, because the account Reddit sees commenting never searches.
 */
export const NO_READER_MESSAGE =
  "There is no reader browser, so this is refused rather than run in your account's own browser. Pick a reader in the ⋮ of Projects, under Behaviour."

/**
 * The visit around one comment, as the browser reported it. Seconds are whole
 * seconds. `reachedBy` is how the browser got to the post: through the
 * subreddit's own listing, or straight to its address when the listing did not
 * show it. `problems` are steps of the visit that failed, which never stop the
 * comment.
 */
export type VisitRecord = {
  beforeSeconds: number
  afterSeconds: number
  postsOpened: number
  reachedBy: "subreddit" | "address"
  scrolls: number
  problems: string[]
}

/** The behaviour settings, and the bounds the tab and the server both check. */
export const BEHAVIOUR_DEFAULTS = {
  wakeFromMinute: 480,
  wakeUntilMinute: 1380,
  warmUpDays: 3,
  youngDays: 90,
  youngPerHour: 2,
  youngPerDay: 6,
  warnPerHour: 4,
  searchEveryHours: 4,
  appWarmUpDays: 7,
} as const

export const BEHAVIOUR_RANGES = {
  wakeFromMinute: { min: 0, max: 1439 },
  wakeUntilMinute: { min: 0, max: 1439 },
  warmUpDays: { min: 0, max: 60 },
  youngDays: { min: 0, max: 730 },
  youngPerHour: { min: 1, max: 30 },
  youngPerDay: { min: 1, max: 200 },
  warnPerHour: { min: 1, max: 60 },
  searchEveryHours: { min: 0, max: 48 },
  appWarmUpDays: { min: 0, max: 60 },
} as const

export const PROXY_PROTOCOLS = ["http", "https", "socks5"] as const
export type ProxyProtocol = (typeof PROXY_PROTOCOLS)[number]

/**
 * What kind of line a proxy is. Residential is the default. ISP is a home
 * address sold from a data centre. Which kinds each network's accounts take
 * on a browser profile is set in the ⋮ of Anti Detect, under Proxies
 * (`src/lib/browser/proxy-rules.ts`); it starts with YouTube on ISP only
 * (Tyler, 29 Nov 2026: "Youtube accounts can only use ISP but ISP proxy can
 * be use whereevr").
 */
export const PROXY_KINDS = ["residential", "mobile", "datacenter", "isp"] as const
export type ProxyKind = (typeof PROXY_KINDS)[number]

export type SessionStatus = "starting" | "running" | "stopped" | "error"

/**
 * How a browser's run ended: closed by a person, shut for being idle, found
 * dead, failed to start, or replaced after the browser program restarted.
 */
export type SessionEndedBy = "closed" | "idle" | "dead" | "failed" | "replaced"

/**
 * A profile's identity as the app keeps it. The identity itself, about 400KB,
 * lives in the profile's own volume beside its cookies; this is its short id
 * and what a page read through it. See `docker/browser/launch.py`.
 */
export type ProfileIdentity = {
  /** sha256 of the identity file. A different id is a different machine. */
  id?: string
  madeAt?: string
  /** What a page read the last time anyone looked. */
  seen?: IdentityReading
  seenAt?: string
  /** Set by "Make a new identity"; the next launch makes one and clears it. */
  renew?: boolean
}

/** What a page reads about the machine, as `routines/browser.py` returns it. */
export type IdentityReading = {
  userAgent: string
  platform: string
  oscpu: string
  hardwareConcurrency: number
  screen: { width: number; height: number; colorDepth: number }
  devicePixelRatio: number
  gpuVendor: string
  gpuRenderer: string
  fonts: string[]
  timezone: string
  languages: string[]
}

/** One line of "Check what a site sees". */
export type SiteCheckLine = {
  label: string
  verdict: "matches" | "differs" | "noted"
  text: string
}

/** The saved result of "Check what a site sees". */
export type SiteCheckResult = {
  checkedAt: string
  /** Null when the profile has no proxy. */
  proxy: { name: string; address: string; country: string; timezone: string } | null
  lines: SiteCheckLine[]
}

/** What the history in a profile's window records besides its runs. */
export type ProfileEventKind =
  | "proxy_changed"
  | "browser_dead"
  | "proxy_refused"
  | "backed_up"
  | "restored"
  | "sign_in_deleted"
  | "email_made"
  | "email_dropped"
export type SearchStatus = "running" | "done" | "failed"
export type DraftStatus = "draft" | "sent" | "discarded"

/**
 * The three ways the words in the comment box can be rewritten, in the order
 * their buttons sit. A rewrite is stored as a draft so the record of what the
 * AI wrote stays honest.
 */
export const DRAFT_REWRITES = ["shorter", "plainer", "no_product"] as const
export type DraftRewrite = (typeof DRAFT_REWRITES)[number]
export type JobStatus = "queued" | "running" | "done" | "failed"

/** What a proxy test found, or why it failed. */
export type ProxyTestResult = {
  ok: boolean
  ip?: string
  country?: string
  city?: string
  isp?: string
  /** The IANA zone of the exit IP, which the browser's clock copies. */
  timezone?: string
  latencyMs?: number
  /** Time to open a connection to the proxy itself, the "ping", apart from the whole request. */
  connectMs?: number
  /** "backup" when ipinfo.io did not answer and the second echo service read the address. */
  echo?: "ipinfo" | "backup"
  error?: string
}

/** One rule a subreddit has posted, as its moderators wrote it. */
export type SubredditRule = { title: string; description: string }

/**
 * What reading a subreddit's rules found: its rules, an answer with none
 * posted, or no answer at all.
 */
export type SubredditRulesStatus = "read" | "none" | "failed"

/**
 * One reply directly under a sent comment, as a check read it. `url` is
 * Reddit's own address for it, and `id` its Reddit id without the "t1_".
 * `postedAt` is an ISO date, since this is stored as JSON.
 */
export type IncomingReply = {
  id: string
  author: string
  text: string
  score: number
  url: string
  postedAt: string | null
}

/** The post and its top replies, as the browser last read them. */
export type FindThread = {
  body: string
  replies: Array<{ author: string; text: string; score: number }>
}

/**
 * What the page a link post points to says: its title and opening paragraph,
 * both capped, because the point is context for a comment and not the
 * article. `url` is where the reading ended up after any redirects.
 */
export type LinkPage = {
  url: string
  title: string
  text: string
}

/**
 * The longest comment the app will send.
 *
 * A Reddit comment past this is a blog post nobody reads, and it is the same
 * number three places have to agree on: the prompt's instructions, the
 * endpoint's check, and the character count under the box.
 */
export const MAX_COMMENT_CHARS = 900

/**
 * A post of your own: Reddit's own limit on a title, and this app's on the
 * words, long enough for a real post and short enough to read on a phone. The
 * New post window and the server check the same two numbers.
 */
export const MAX_POST_TITLE_CHARS = 300
export const MAX_POST_BODY_CHARS = 10_000

/** How many drafts one press asks for. */
export const DRAFTS_PER_PRESS = 2

/**
 * Days a found post can go unseen by any search before the tidy-up deletes
 * it if skipped, or clears its stored replies if still open. 0 switches the
 * tidy-up off. Here because the settings card checks the same bounds.
 */
export const TIDY_DEFAULT_DAYS = 30

/**
 * One Check press on the Comments screen reads at most this many comments,
 * so a select-all across pages cannot fill the queue.
 */
export const MAX_CHECKS_PER_PRESS = 50
export const TIDY_DAYS_RANGE = { min: 0, max: 365 } as const

/**
 * What a Reddit post of your own is: words, a picture from the person's own
 * media library, or a link (part 7 of
 * `workspace/tasks/New features/new-features-18-nov.md`).
 */
export const OWN_POST_KINDS = ["text", "picture", "link"] as const
export type OwnPostKind = (typeof OWN_POST_KINDS)[number]
