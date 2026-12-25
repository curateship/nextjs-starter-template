import { and, asc, eq, isNotNull, isNull, like, lt } from "drizzle-orm"

import { DAILY_POSTS, FILL_POSTS, FIRST_READ_POSTS, WEEKLY_POSTS } from "@/lib/content-app/ig-tracker/ig-tally"
import { now, uuid } from "@/server/auth/security"
import { decryptSecret } from "@/server/auth/encryption"
import { buildAgent, publicAddresses, requestThrough } from "@/server/browser/proxy-probe"
import type { promoProxies } from "@/server/browser/schema"
import type { IgAccountAnswer, IgAccountPost } from "@/server/content-app/ig-research/calls"
import { clearRead, FAILED_WAIT_MS, HIDDEN_WAIT_MS, writeIgRead } from "@/server/content-app/ig-tracker/read"
import { InstagramChanged, InstagramRefused, LIST_QUERIES } from "@/server/content-app/ig-tracker/signed-out-pages"
import { walkAccount, type WalkFetch, type WalkFound, type WalkPage, type WalkPlace } from "@/server/content-app/ig-tracker/signed-out-walk"
import { clickedReserve, keepPickedProxy, restSignedOut, signedOutWay, spendSignedOut } from "@/server/content-app/ig-tracker/signed-out-way"
import { handToReadingAccount, WORKER_MARK } from "@/server/content-app/ig-tracker/tallies"
import { contentIgTallies, contentIgTallyPosts, type ContentIgTallyPostRow, type ContentIgTallyRow } from "@/server/content-app/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"

/**
 * IG Account Tracker's reads with no Instagram account, on the worker
 * (`workspace/docs/ig-account-tracker.md`, "Reading Instagram"). Tyler, 24
 * Dec 2026: "i dont think we need to add an account for it to track".
 *
 * A read waits on the tally itself (`readKind` set, no `readJobId`) until the
 * tracker's tick claims it with a mark of the worker's own, as TikTok's do.
 * One account is read at a time. What Instagram refuses, or shows to nobody
 * signed out, goes to a reading account when there is one.
 */

/** A first read is about 100 posts' pages and 20 of lists; this is the most any read asks for. */
const PAGES_MOST = 160
/** A read keeps what is in and stops after this long, well before its claim runs out. */
const READ_MOST_MS = 10 * 60 * 1000
/** A claim not renewed for this long was cut off by a restart. Each page renews it. */
const STUCK_MS = 15 * 60 * 1000
/** Instagram's pages are big, and a proxy is slower than a direct line. */
const PAGE_TIMEOUT_MS = 25_000
const BETWEEN_PAGES_MS = 400
const BEFORE_SECOND_TRY_MS = 2_000

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The tally was deleted, or its read was taken away, while it was being read. */
class ReadTaken extends Error {}

/** What a page is asked for with: a desktop Chrome's headers. With another Accept, Instagram leaves the data out. */
const PAGE_HEADERS = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "accept-language": "en-US,en;q=0.9",
  accept: "text/html",
  "sec-fetch-mode": "navigate",
}

/** The app id instagram.com's own pages send with every data call. */
const WEB_APP_ID = "936619743392459"

function requestFor(page: WalkPage) {
  if (!page.form) return { headers: PAGE_HEADERS }
  const { list, listId, token, after, handle } = page.form
  const variables = { id: listId, after: after || null, first: 12, __relay_internal__pv__PolarisSEOIsCrawlerrelayprovider: false }
  return {
    method: "POST" as const,
    headers: {
      ...PAGE_HEADERS,
      accept: "*/*",
      "sec-fetch-mode": "cors",
      "sec-fetch-site": "same-origin",
      "content-type": "application/x-www-form-urlencoded",
      "x-fb-lsd": token,
      "x-ig-app-id": WEB_APP_ID,
      referer: `https://www.instagram.com/${handle}/`,
    },
    body: Buffer.from(new URLSearchParams({ doc_id: LIST_QUERIES[list].docId, lsd: token, variables: JSON.stringify(variables) }).toString()),
  }
}

/** Asks instagram.com for pages, through the proxy when there is one. A page that fails is asked for once more. */
export async function instagramFetch(proxy: typeof promoProxies.$inferSelect | null): Promise<WalkFetch> {
  let agent: ReturnType<typeof buildAgent> | undefined
  if (proxy) {
    const [address] = (await publicAddresses(proxy.host)) ?? []
    if (!address) throw new Error("The proxy's host has to resolve to a public address.")
    agent = buildAgent(
      { protocol: proxy.protocol, host: proxy.host, port: proxy.port, username: proxy.username, password: proxy.passwordEncrypted ? decryptSecret(proxy.passwordEncrypted) : "" },
      address
    )
  }
  let asked = false
  return async (page) => {
    if (asked) await wait(BETWEEN_PAGES_MS)
    asked = true
    const ask = () => requestThrough(`https://www.instagram.com${page.path}`, agent, { ...requestFor(page), timeoutMs: PAGE_TIMEOUT_MS, gzip: true })
    try {
      return await ask()
    } catch {
      await wait(BEFORE_SECOND_TRY_MS)
      return ask()
    }
  }
}

/** Lets go of reads a restart cut off, then claims the read that has waited longest, unless one is running. */
export async function claimSignedOutRead(at: Date = now(), db: CustomShellDb = defaultDb): Promise<ContentIgTallyRow | null> {
  const marked = and(eq(contentIgTallies.network, "instagram"), like(contentIgTallies.readJobId, `${WORKER_MARK}%`))
  await db
    .update(contentIgTallies)
    .set({ readJobId: null })
    .where(and(marked, lt(contentIgTallies.updatedAt, new Date(at.getTime() - STUCK_MS))))
  const [running] = await db.select({ id: contentIgTallies.id }).from(contentIgTallies).where(marked).limit(1)
  if (running) return null
  const waiting = and(eq(contentIgTallies.network, "instagram"), isNotNull(contentIgTallies.readKind), isNull(contentIgTallies.readJobId))
  const [next] = await db.select({ id: contentIgTallies.id }).from(contentIgTallies).where(waiting).orderBy(asc(contentIgTallies.updatedAt)).limit(1)
  if (!next) return null
  const [tally] = await db
    .update(contentIgTallies)
    .set({ readJobId: `${WORKER_MARK}${uuid().replaceAll("-", "")}`, updatedAt: at })
    .where(and(eq(contentIgTallies.id, next.id), waiting))
    .returning()
  return tally ?? null
}

/** A saved post as a read brings one, so a read that sees only its numbers keeps the rest. Its own numbers are left out: writing keeps the last one a read could not see. */
function savedPost(row: ContentIgTallyPostRow): IgAccountPost {
  return {
    code: row.code,
    kind: row.kind,
    caption: row.caption,
    plays: null,
    likes: null,
    comments: null,
    postedSeconds: Math.round(row.postedAt.getTime() / 1000),
    durationSeconds: row.durationSeconds,
    thumbnail: row.thumbnailUrl,
    slides: row.slides,
    pinned: row.pinned,
    paid: row.paid,
    sponsors: row.sponsors,
    coauthors: row.coauthors,
    soundId: row.soundId,
    soundName: row.soundName,
    soundArtist: row.soundArtist,
    soundOriginal: row.soundOriginal,
  }
}

function placeOf(cursor: string | null): WalkPlace | null {
  if (!cursor) return null
  const [posts, reels] = JSON.parse(cursor) as [string, string]
  return { posts, reels }
}

/** The walk's findings as the answer a tally is written from. */
function answerFrom(tally: ContentIgTallyRow, found: WalkFound): IgAccountAnswer {
  const { profile, place } = found
  return {
    // Instagram tells a visitor signed in to nobody neither how many posts there are nor the category. Whatever a page
    // leaves out stays as last known.
    profile: profile && {
      ...profile,
      mediaCount: profile.mediaCount ?? tally.mediaCount,
      followers: profile.followers ?? tally.followers,
      following: profile.following ?? tally.following,
      category: tally.category,
    },
    posts: found.posts,
    cursor: place && JSON.stringify([place.posts, place.reels]),
    more: place !== null,
    viewed: found.posts.length,
    limited: false,
    missing: false,
    private: found.outcome === "private",
  }
}

/** Reads one claimed tally with no account, or passes it on. Never throws: what went wrong is kept on the tally. */
export async function readSignedOut(tally: ContentIgTallyRow, db: CustomShellDb = defaultDb, fetcher: typeof instagramFetch = instagramFetch): Promise<void> {
  const mark = tally.readJobId ?? ""
  try {
    await readOne(tally, mark, db, fetcher)
  } catch (error) {
    if (error instanceof ReadTaken) return
    const at = now()
    if (error instanceof InstagramRefused) await restSignedOut(tally.ownerId, db, at)
    else console.error("An Instagram read with no account failed", tally.id, error)
    // Older posts wait for the next hour rather than take a reading account's posts. A page key Instagram no longer
    // knows reads as a changed page, so that one starts again from the newest, passing what is saved already.
    const staleKey = error instanceof InstagramChanged && tally.signedOutCursor !== null && tally.signedOutCursor !== FROM_THE_TOP
    if (tally.readKind === "fill" && (staleKey || !(error instanceof InstagramChanged))) {
      return clearRead(tally.id, mark, db, at, { readWaitUntil: new Date(at.getTime() + FAILED_WAIT_MS), ...(staleKey ? { signedOutCursor: FROM_THE_TOP } : {}) })
    }
    await handToReadingAccount(tally, mark, troubleWords(error), db, at)
  }
}

/** Where a walk starts that has no place to go on from. */
const FROM_THE_TOP = JSON.stringify(["", ""])

function troubleWords(error: unknown): string {
  if (error instanceof InstagramRefused) return "Instagram refused to be read with no account."
  if (error instanceof InstagramChanged) return "Instagram has changed its pages, so it can't be read with no account until Content is updated."
  return "Instagram could not be reached to read it with no account."
}

async function readOne(tally: ContentIgTallyRow, mark: string, db: CustomShellDb, fetcher: typeof instagramFetch): Promise<void> {
  const kind = tally.readKind ?? "first"
  const started = now()
  const way = await signedOutWay(tally.ownerId, db, started)
  if (!way.ready) {
    // It could be read when it was queued, and can't now. Older posts wait when time is all it takes.
    if (kind === "fill" && way.passes) return clearRead(tally.id, mark, db, started, { readWaitUntil: new Date(started.getTime() + FAILED_WAIT_MS) })
    return handToReadingAccount(tally, mark, way.words, db, started)
  }
  const left = kind === "fill" ? way.left - clickedReserve(way.perDay) : way.left
  if (left <= 0) return clearRead(tally.id, mark, db, started, { readWaitUntil: new Date(started.getTime() + FAILED_WAIT_MS) })
  if (way.proxy) await keepPickedProxy(tally.ownerId, way.proxy.id, db)
  const saved = await db.select().from(contentIgTallyPosts).where(eq(contentIgTallyPosts.tallyId, tally.id))
  const fetch = await fetcher(way.proxy)
  const found = await walkAccount(
    {
      handle: tally.handle,
      mode: kind === "fill" ? "older" : "newest",
      most: kind === "fill" ? FILL_POSTS : FIRST_READ_POSTS,
      least: kind === "first" || kind === "fill" ? 0 : kind === "daily" ? DAILY_POSTS : WEEKLY_POSTS,
      known: new Map(saved.map((row) => [row.code, savedPost(row)])),
      place: kind === "fill" ? placeOf(tally.signedOutCursor) : null,
      pages: Math.min(left, PAGES_MOST),
      until: started.getTime() + READ_MOST_MS,
    },
    async (page) => {
      const at = now()
      await spendSignedOut(tally.ownerId, 1, db, at)
      const held = await db
        .update(contentIgTallies)
        .set({ updatedAt: at })
        .where(and(eq(contentIgTallies.id, tally.id), eq(contentIgTallies.readJobId, mark)))
        .returning({ id: contentIgTallies.id })
      if (!held.length) throw new ReadTaken("The tally is gone, or its read was taken away.")
      return fetch(page)
    }
  )
  const at = now()
  if (found.outcome === "hidden" || found.outcome === "missing") {
    const words =
      found.outcome === "hidden"
        ? `Instagram shows no posts for @${tally.handle} to anyone signed out, or it has none.`
        : `Instagram shows no account at @${tally.handle} to anyone signed out. Check the handle.`
    await db.update(contentIgTallies).set({ hiddenUntil: new Date(at.getTime() + HIDDEN_WAIT_MS) }).where(eq(contentIgTallies.id, tally.id))
    return handToReadingAccount(tally, mark, words, db, at, HIDDEN_WAIT_MS)
  }
  if (found.cutOff instanceof ReadTaken) return
  await writeIgRead(tally, mark, kind, answerFrom(tally, found), db, at, { by: "nobody", gap: found.gap })
  if (!found.cutOff) return
  // Part of it is in and kept. Refusals rest; a page Instagram changed is said, since no later read would mend it.
  if (found.cutOff instanceof InstagramRefused) return restSignedOut(tally.ownerId, db, at)
  console.error("An Instagram read with no account stopped early", tally.id, found.cutOff)
  if (found.cutOff instanceof InstagramChanged) {
    await db
      .update(contentIgTallies)
      .set({ readError: troubleWords(found.cutOff), readErrorAt: at, readWaitUntil: new Date(at.getTime() + FAILED_WAIT_MS) })
      .where(eq(contentIgTallies.id, tally.id))
  }
}
