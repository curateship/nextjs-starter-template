import type { PostKind } from "@/lib/content-app/ig-tracker/ig-tally"
import type { ThroughAnswer } from "@/server/browser/proxy-probe"
import type { IgAccountPost, IgAccountProfile } from "@/server/content-app/ig-research/calls"

/**
 * What Instagram's own pages say to a visitor who is signed in to nobody
 * (`workspace/docs/ig-account-tracker.md`, "Reading Instagram"). This file
 * and `docker/browser/routines/instagram.py` are the only two that know how
 * Instagram puts its data together: that one for a signed-in account, this
 * one for none.
 *
 * instagram.com writes the answers of its own data queries into each page, in
 * `<script type="application/json">` blocks. The later pages of a list come
 * from its data address, by the numbers below. Measured on 24 Dec 2026.
 */

/** Instagram's own numbers for its list queries. It changes them now and then; a read then says its page changed. */
export const LIST_QUERIES = {
  posts: { docId: "28904005159232689", key: "polaris_ordered_timeline_connection" },
  reels: { docId: "40242934402020099", key: "polaris_clips_connection" },
} as const

export type ListName = keyof typeof LIST_QUERIES

/** Instagram would not answer somebody signed out: its login page, a refusal, or "wait a few minutes". */
export class InstagramRefused extends Error {}

/** An answer with neither the data nor a refusal in it, so Instagram has changed its pages. */
export class InstagramChanged extends Error {}

type Data = Record<string, unknown>

const CAPTION_CHARS = 2_200
const SLIDES_MOST = 20
const CODE = /^[A-Za-z0-9_-]{5,20}$/
const HANDLE = /^[A-Za-z0-9._]{1,30}$/
const WAIT_WORDS = /please wait a few minutes/i

const isData = (value: unknown): value is Data => typeof value === "object" && value !== null && !Array.isArray(value)
const inside = (value: unknown, key: string): unknown => (isData(value) ? value[key] : undefined)
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const text = (value: unknown): string => (typeof value === "string" ? value : "")
const count = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : null)
const picture = (value: unknown): string | null => (text(value).startsWith("https://") ? text(value) : null)

/** Which of its pages Instagram answered with. Every page also lists the names of the others, so only this one says. */
const pageNameOf = (html: string): string => html.match(/"pageID":"(\w+)"/)?.[1] ?? ""

/** Throws when the answer is Instagram turning a signed-out visitor away. */
export function refuseIfTurnedAway(answer: ThroughAnswer): void {
  const { status } = answer
  if (status === 401 || status === 403 || status === 429) throw new InstagramRefused(`Instagram answered ${status}.`)
  if (status >= 300 && status < 400) {
    if (/\/(accounts\/login|challenge|checkpoint)/.test(answer.headers.location ?? "")) throw new InstagramRefused("Instagram asked for a sign-in.")
    throw new InstagramChanged("Instagram sent the read to another page.")
  }
  if (status !== 200) throw new Error(`Instagram answered ${status}.`)
  if (pageNameOf(answer.body) === "loginPage") throw new InstagramRefused("Instagram asked for a sign-in.")
  // Data answers are short; a whole page can hold those words in somebody's caption.
  if (answer.body.length < 5_000 && WAIT_WORDS.test(answer.body)) throw new InstagramRefused("Instagram asked to wait a few minutes.")
}

/** Every query answer written into a page that holds `key`. */
function answersIn(html: string, key: string): Data[] {
  const found: Data[] = []
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk)
    if (!isData(value)) return
    if (key in value) found.push(value)
    else Object.values(value).forEach(walk)
  }
  for (const [, block] of html.matchAll(/<script type="application\/json"[^>]*>(.*?)<\/script>/gs)) {
    if (!block.includes(`"${key}"`)) continue
    try {
      walk(JSON.parse(block))
    } catch {
      // Not data; the page's other blocks are still looked through.
    }
  }
  return found
}

/** Instagram's "Sorry, this page isn't available", which it answers as a page like any other. */
const isMissingPage = (html: string) => pageNameOf(html) === "httpErrorPage"

/** One post as a list shows it. The posts list says no numbers; the reels list says views, likes and comments. */
export type ListedPost = {
  code: string
  /** Instagram's number for the post, which grows with time. */
  pk: bigint
  kind: PostKind | null
  caption: string
  thumbnail: string | null
  /** Pinned to the top of the account's Reels tab, out of its place in time. The posts list never says so of its own pins. */
  pinned: boolean
  numbers: Pick<IgAccountPost, "plays" | "likes" | "comments">
}

export type ListPage = { posts: ListedPost[]; next: string | null }

const kindOf = (mediaType: unknown): PostKind | null => (mediaType === 1 ? "photo" : mediaType === 2 ? "reel" : mediaType === 8 ? "carousel" : null)

function pkOf(node: Data): bigint | null {
  const pk = text(node.pk)
  return /^\d{1,25}$/.test(pk) ? BigInt(pk) : null
}

/** Likes and views the account hides are unknown, never 0. */
function numbersOf(media: Data): ListedPost["numbers"] {
  const hidden = media.like_and_view_counts_disabled === true
  return { plays: hidden ? null : count(media.play_count), likes: hidden ? null : count(media.like_count), comments: count(media.comment_count) }
}

function listPage(connection: unknown): ListPage | null {
  if (!isData(connection) || !Array.isArray(connection.edges)) return null
  const posts = connection.edges.flatMap((edge): ListedPost[] => {
    const node = inside(edge, "node")
    if (!isData(node)) return []
    const code = text(node.code)
    const pk = pkOf(node)
    if (!CODE.test(code) || pk === null) return []
    return [
      {
        code,
        pk,
        kind: kindOf(node.media_type),
        caption: text(inside(node.caption, "text")).slice(0, CAPTION_CHARS),
        thumbnail: picture(node.display_uri),
        pinned: listOf(node.clips_tab_pinned_user_ids).length > 0,
        numbers: numbersOf(node),
      },
    ]
  })
  const info = connection.page_info
  const next = inside(info, "has_next_page") === true ? text(inside(info, "end_cursor")) : ""
  return { posts, next: next || null }
}

type ProfilePage = {
  profile: IgAccountProfile
  posts: ListPage
  hasReels: boolean
  /** What the later pages of its lists are asked for with. */
  listId: string
  token: string
}

/** An account's own page: its profile and its newest 12 posts, or "missing" when Instagram has no such page. */
export function readProfilePage(html: string): ProfilePage | "missing" {
  const users = answersIn(html, "xig_user_by_username").flatMap((data) => (isData(data.xig_user_by_username) ? [data.xig_user_by_username] : []))
  const user = users.find((each) => text(each.username))
  const lists = users.find((each) => LIST_QUERIES.posts.key in each)
  if (!user) {
    if (isMissingPage(html)) return "missing"
    throw new InstagramChanged("The account's page held no account.")
  }
  const posts = listPage(lists?.[LIST_QUERIES.posts.key])
  const listId = text(user.id)
  const token = html.match(/"LSD",\[\],\{[^{}]*"token":"([^"]+)"/)?.[1] ?? ""
  if (!posts || !listId || !token) throw new InstagramChanged("The account's page held no list of posts.")
  return {
    profile: {
      // The number a reading account asks for the account by. `id` is another one, for the lists alone.
      userPk: text(user.pk).slice(0, 40) || null,
      handle: text(user.username).slice(0, 30).toLowerCase(),
      name: text(user.full_name).slice(0, 200),
      bio: text(user.biography).slice(0, 2_200),
      link: text(inside(listOf(user.bio_links)[0], "url")).slice(0, 500),
      category: "",
      avatar: picture(user.profile_pic_url),
      followers: count(user.follower_count),
      following: count(user.following_count),
      // Instagram leaves the number of posts out for a visitor signed in to nobody.
      mediaCount: count(user.all_media_count),
      private: user.is_private === true,
    },
    posts,
    hasReels: user.has_any_clips !== false,
    listId,
    token,
  }
}

/** A later page of one of the account's lists. */
export function readListAnswer(body: string, list: ListName): ListPage {
  let answer: unknown
  try {
    answer = JSON.parse(body)
  } catch {
    throw new InstagramChanged("The list's answer was not data.")
  }
  const page = listPage(inside(inside(inside(answer, "data"), "node"), LIST_QUERIES[list].key))
  if (!page) throw new InstagramChanged("The list's answer held no posts.")
  return page
}

function soundOf(media: Data): Pick<IgAccountPost, "soundId" | "soundName" | "soundArtist" | "soundOriginal"> {
  const clips = media.clips_metadata
  const music = inside(inside(clips, "music_info"), "music_asset_info")
  if (isData(music)) {
    const id = music.audio_cluster_id ?? music.audio_asset_id ?? music.id
    return { soundId: id ? String(id).slice(0, 64) : null, soundName: text(music.title).slice(0, 300) || null, soundArtist: text(music.display_artist).slice(0, 300) || null, soundOriginal: false }
  }
  const original = inside(clips, "original_sound_info")
  if (isData(original)) {
    const id = original.audio_asset_id
    return {
      soundId: id ? String(id).slice(0, 64) : null,
      soundName: (text(original.original_audio_title) || "Original audio").slice(0, 300),
      soundArtist: text(inside(original.ig_artist, "username")).slice(0, 300) || null,
      soundOriginal: true,
    }
  }
  return { soundId: null, soundName: null, soundArtist: null, soundOriginal: false }
}

const firstPicture = (media: unknown): string | null =>
  picture(inside(listOf(inside(inside(media, "image_versions2"), "candidates"))[0], "url")) ?? picture(inside(media, "display_uri"))

/** "PT1M48.4S", as the video's own description gives its length, in seconds. */
function lengthOf(media: Data): number {
  const [, hours, minutes, seconds] = text(media.video_dash_manifest).match(/mediaPresentationDuration="PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?"/) ?? []
  return Math.round(Number(hours ?? 0) * 3_600 + Number(minutes ?? 0) * 60 + Number(seconds ?? 0))
}

/** When a post was made, near enough, from its number: Instagram counts milliseconds from its own first day in it. */
function secondsFromPk(pk: bigint): number {
  return Math.floor((Number(pk >> 23n) + 1_314_220_021_721) / 1000)
}

/**
 * A post's own page: everything about it but its views, which only the reels
 * list says, and whether it is a paid partnership, which no page shows a
 * visitor signed in to nobody. "missing" when the post has gone, "gated" when
 * Instagram shows it to nobody signed out.
 */
export function readPostPage(html: string, listed: ListedPost): IgAccountPost | "missing" | "gated" {
  const holder = answersIn(html, "xig_polaris_media").map((data) => data.xig_polaris_media).find((media) => text(inside(media, "code")) === listed.code)
  if (!isData(holder)) {
    if (isMissingPage(html)) return "missing"
    throw new InstagramChanged("The post's page held no post.")
  }
  const media = holder.if_not_gated_logged_out
  if (!isData(media)) return "gated"
  const kind = kindOf(media.media_type) ?? listed.kind
  if (!kind) return "missing"
  const slides = kind === "carousel" ? listOf(media.carousel_media).flatMap((slide) => firstPicture(slide) ?? []) : []
  const { likes, comments } = numbersOf(media)
  return {
    code: listed.code,
    kind,
    caption: text(inside(media.caption, "text")).slice(0, CAPTION_CHARS),
    plays: null,
    likes,
    comments,
    postedSeconds: count(media.taken_at) || secondsFromPk(listed.pk),
    durationSeconds: kind === "reel" ? lengthOf(media) : 0,
    thumbnail: firstPicture(media) ?? slides[0] ?? listed.thumbnail,
    slides: slides.slice(0, SLIDES_MOST),
    pinned: false,
    paid: false,
    sponsors: [],
    coauthors: listOf(media.coauthor_producers).flatMap((user) => {
      const name = text(inside(user, "username"))
      return HANDLE.test(name) ? [name.toLowerCase()] : []
    }),
    ...(kind === "reel" ? soundOf(media) : { soundId: null, soundName: null, soundArtist: null, soundOriginal: false }),
  }
}

/** A post known only from a list, when its own page is shown to nobody signed out: its numbers stay unknown. */
export function postFromList(listed: ListedPost): IgAccountPost | null {
  if (!listed.kind) return null
  return {
    code: listed.code,
    kind: listed.kind,
    caption: listed.caption,
    plays: null,
    likes: null,
    comments: null,
    postedSeconds: secondsFromPk(listed.pk),
    durationSeconds: 0,
    thumbnail: listed.thumbnail,
    slides: [],
    pinned: false,
    paid: false,
    sponsors: [],
    coauthors: [],
    soundId: null,
    soundName: null,
    soundArtist: null,
    soundOriginal: false,
  }
}
