import type { ThroughAnswer } from "@/server/browser/proxy-probe"
import type { IgAccountPost, IgAccountProfile } from "@/server/content-app/ig-research/calls"
import {
  InstagramChanged,
  postFromList,
  readListAnswer,
  readPostPage,
  readProfilePage,
  refuseIfTurnedAway,
  type ListedPost,
  type ListName,
  type ListPage,
} from "@/server/content-app/ig-tracker/signed-out-pages"

/**
 * One read of an account with no Instagram account, page by page
 * (`workspace/docs/ig-account-tracker.md`, "Reading Instagram"). It touches
 * no database: pages come from `fetch`, and what it found goes back.
 *
 * Instagram shows a visitor signed in to nobody three things, and no one of
 * them is enough. The list of posts has every post and no numbers. The list
 * of reels has the reels' views, likes and comments. A post's own page has
 * its date, likes and comments, and never its views. So a new post's page is
 * opened once, a known reel gets its numbers from the list of reels alone,
 * and a known photo or carousel is opened again only while it is among the
 * newest.
 */

/** Where reading the older posts got to: each list's next page, and "" for its first. */
export type WalkPlace = { posts: string; reels: string }

type WalkAsk = {
  handle: string
  /** The newest posts down to `most` (stopping at a known one once `least` are in), or older ones from `place`. */
  mode: "newest" | "older"
  /** The most new posts opened, and the fewest of the newest whose numbers are read again. */
  most: number
  least: number
  /** The account's saved posts by code, without their numbers, so an old number is never handed back as a new one. */
  known: ReadonlyMap<string, IgAccountPost>
  place: WalkPlace | null
  /** The most pages it may ask Instagram for. */
  pages: number
  /** When to stop and keep what is in. */
  until: number
}

export type WalkPage = { path: string; form?: { list: ListName; listId: string; token: string; after: string; handle: string } }

export type WalkFetch = (page: WalkPage) => Promise<ThroughAnswer>

export type WalkFound = {
  outcome: "read" | "missing" | "private" | "hidden"
  profile: IgAccountProfile | null
  posts: IgAccountPost[]
  /** Where the older posts carry on, or null once the oldest is read. */
  place: WalkPlace | null
  /** Newer posts may have been left out below where it stopped, so the older posts carry on from `place`. */
  gap: boolean
  /** Why it stopped early with some posts in, or null. */
  cutOff: Error | null
}

/** The most pages of a list walked past in one read when every post on them is known already. */
const LIST_PAGES_MOST = 40
/** An account can pin this many posts to the top of its profile. */
const PINS_MOST = 3

/** The day's pages or the read's time ran out: a stop, not a failure. */
class OutOfPages extends Error {}

export async function walkAccount(ask: WalkAsk, fetch: WalkFetch, clock: () => number = Date.now): Promise<WalkFound> {
  let asked = 0
  const get = async (page: WalkPage): Promise<string> => {
    if (asked >= ask.pages || clock() >= ask.until) throw new OutOfPages("Out of pages.")
    asked += 1
    const answer = await fetch(page)
    refuseIfTurnedAway(answer)
    return answer.body
  }

  const first = readProfilePage(await get({ path: `/${ask.handle}/` }))
  if (first === "missing") return found({ outcome: "missing" })
  if (first.profile.private) return found({ outcome: "private", profile: first.profile })
  if (!first.posts.posts.length) return found({ outcome: "hidden", profile: first.profile })

  const list = async (name: ListName, after: string): Promise<ListPage> =>
    readListAnswer(await get({ path: "/api/graphql", form: { list: name, listId: first.listId, token: first.token, after, handle: ask.handle } }), name)
  const reels = reelNumbers(ask.place?.reels ?? "", list)

  /** Only posts whose numbers this read saw, so a post it passed by keeps the time it was last read. */
  const posts = new Map<string, IgAccountPost>()
  const postOf = (code: string) => posts.get(code) ?? ask.known.get(code)
  const open = postOpener(get)
  const start: WalkPlace = { posts: ask.place?.posts ?? "", reels: ask.place?.reels ?? "" }
  let place: WalkPlace | null = start
  let passed = 0
  let opened = 0
  let metKnown = false
  let gap = true
  let cutOff: Error | null = null
  let oldest: bigint | null = null
  try {
    for (let turn = 0; place !== null && turn < LIST_PAGES_MOST && opened < ask.most; turn += 1) {
      const after: string = place.posts
      const onTop = after === ""
      const page: ListPage = onTop ? first.posts : await list("posts", after)
      // A saved post in its place on the first page: whatever is newer is on that page too, and the next run sees it whole.
      if (onTop && page.posts.some((listed, index) => ask.known.has(listed.code) && !page.posts.slice(index + 1).some((later) => later.pk > listed.pk))) gap = false
      // Oldest first, so a read cut off leaves only posts newer than those it saved, never a hole between two.
      for (const [index, listed] of [...page.posts.entries()].reverse()) {
        const saved = ask.known.get(listed.code)
        // The reels list has a known reel's numbers. A known photo or carousel is opened again while among the newest.
        if (saved && (saved.kind === "reel" || ask.mode === "older" || passed + index >= ask.least)) continue
        const read = await open(listed)
        if (!read) continue
        if (!saved) opened += 1
        posts.set(listed.code, saved ? withNumbers(saved, read) : read)
      }
      passed += page.posts.length
      const pins = new Set(onTop ? pinnedOnTop(page.posts, postOf) : [])
      if (onTop) markPins(posts, ask.known, pins)
      // A pinned post is out of its place in time, so the reels list is never walked down to an old one.
      const loose = page.posts.filter((listed) => !pins.has(listed.code))
      oldest = loose.reduce<bigint | null>((least, listed) => (least === null || listed.pk < least ? listed.pk : least), oldest)
      if (first.hasReels) await reels.reach(loose.filter((listed) => postOf(listed.code)?.kind === "reel"))

      // Moved on only now that the whole page is in, so a page cut short is read again from its start.
      place = page.next ? { posts: page.next, reels: reels.restart(oldest) } : null
      if (ask.mode === "newest" && loose.some((listed) => ask.known.has(listed.code))) {
        metKnown = true
        gap = false
      }
      if (metKnown && passed >= ask.least) break
    }
  } catch (error) {
    if (!(error instanceof OutOfPages)) {
      // With nothing read there is nothing to keep, so the failure is the answer.
      if (!posts.size && !reels.seen.size) throw error
      cutOff = error instanceof Error ? error : new Error("The read stopped.")
    }
  }

  // Every number the reels list gave, also for a reel saved before that this read only passed by.
  for (const [code, numbers] of reels.seen) {
    const post = postOf(code)
    if (post) posts.set(code, withNumbers(post, numbers))
  }
  return found({
    profile: ask.mode === "newest" ? first.profile : null,
    posts: [...posts.values()],
    place,
    gap,
    cutOff,
  })
}

/** This many posts' pages in a row that can't be read mean Instagram changed them, not that one post is odd. */
const ODD_PAGES_MOST = 3

/** Opens a post's own page. One Instagram shows to nobody signed out, or that reads oddly, is kept from what the list said. */
function postOpener(get: (page: WalkPage) => Promise<string>) {
  let odd = 0
  return async (listed: ListedPost): Promise<IgAccountPost | null> => {
    const html = await get({ path: `/p/${listed.code}/` })
    try {
      const read = readPostPage(html, listed)
      odd = 0
      if (read === "missing") return null
      return read === "gated" ? postFromList(listed) : read
    } catch (error) {
      odd += 1
      if (odd >= ODD_PAGES_MOST || !(error instanceof InstagramChanged)) throw error
      return postFromList(listed)
    }
  }
}

function found(over: Partial<WalkFound>): WalkFound {
  return { outcome: "read", profile: null, posts: [], place: null, gap: false, cutOff: null, ...over }
}

/** The post with the numbers this read saw. One it could not see is left as it was. */
function withNumbers(post: IgAccountPost, read: ListedPost["numbers"]): IgAccountPost {
  return { ...post, plays: read.plays ?? post.plays, likes: read.likes ?? post.likes, comments: read.comments ?? post.comments }
}

/** Marks the posts pinned now, and takes the mark off a saved one pinned no more, wherever down the profile it is. */
function markPins(posts: Map<string, IgAccountPost>, known: ReadonlyMap<string, IgAccountPost>, pins: ReadonlySet<string>): void {
  for (const post of [...known.values(), ...posts.values()]) {
    const now = posts.get(post.code) ?? post
    if (now.pinned !== pins.has(post.code)) posts.set(post.code, { ...now, pinned: pins.has(post.code) })
  }
}

/**
 * The posts pinned to the top of the profile. The list never says, but it is
 * newest first apart from the pins, so up to three at the top that are older
 * than one further down are pinned.
 */
function pinnedOnTop(listed: readonly ListedPost[], postOf: (code: string) => IgAccountPost | undefined): string[] {
  const made = listed.map((each) => postOf(each.code)?.postedSeconds ?? null)
  for (let pins = Math.min(PINS_MOST, listed.length - 1); pins > 0; pins -= 1) {
    const last = made[pins - 1]
    if (last !== null && made.slice(pins).some((later) => later !== null && later > last)) return listed.slice(0, pins).map((each) => each.code)
  }
  return []
}

/** The list of reels, walked only as far down as the reels being read. */
function reelNumbers(start: string, list: (name: ListName, after: string) => Promise<ListPage>) {
  const seen = new Map<string, ListedPost["numbers"]>()
  const walked: Array<{ start: string; pks: bigint[] }> = []
  let next: string | null = start
  return {
    seen,
    /** Reads on until every wanted reel is in, or a whole page is older than all of them. */
    async reach(wanted: readonly ListedPost[]): Promise<void> {
      const missing = () => wanted.filter((reel) => !seen.has(reel.code))
      while (next !== null && missing().length) {
        const floor = missing().reduce((least, reel) => (reel.pk < least ? reel.pk : least), missing()[0].pk)
        const last = walked.at(-1)
        if (last?.pks.length && last.pks.every((pk) => pk < floor)) return
        const page = await list("reels", next)
        walked.push({ start: next, pks: page.posts.filter((reel) => !reel.pinned).map((reel) => reel.pk) })
        for (const reel of page.posts) seen.set(reel.code, reel.numbers)
        next = page.next
      }
    },
    /** Where the next read starts, given the oldest post read so far: the first page holding a reel older than it. */
    restart(oldest: bigint | null): string {
      const ahead = walked.find((page) => oldest !== null && page.pks.some((pk) => pk < oldest))
      return ahead?.start ?? next ?? walked.at(-1)?.start ?? start
    },
  }
}
