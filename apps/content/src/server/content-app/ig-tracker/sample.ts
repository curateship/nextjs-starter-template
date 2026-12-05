import { igKindTotals, type IgProfile, type PostKind, type TrackerNetwork } from "@/lib/content-app/ig-tracker/ig-tally"
import { now, uuid } from "@/server/auth/security"
import { contentIgTallies, contentIgTallyPostPlays, contentIgTallyPosts, contentIgTallyRuns, contentIgTallySampleMade, contentTiktokTallySampleMade } from "@/server/content-app/schema"
import type { CustomShellDb } from "@/server/db"

/**
 * The sample IG tally, so IG Account Tracker has something in it before a
 * real account is read (`workspace/docs/ig-account-tracker.md`). A made-up
 * account about desk stretches, the sample project's subject, as YT Channel
 * Tracker's sample is: a year of reels, carousels and photos, with sounds, a
 * pinned reel, paid partnerships and a collab, and four weekly runs so
 * Follower growth, the forecast and Bio and link changes have something to
 * show, and every post's numbers at each of those runs. Its numbers are made up, its name says "Sample", it is never read
 * and nothing in it reaches Instagram.
 *
 * Made once per person, the first time their list is read; deleted, it stays
 * deleted. TikTok Account Tracker has its own, made once apart (Features task
 * Part 3): the same account's videos alone, with no followers, since a TikTok
 * read without a phone never sees them.
 */

const SAMPLE_NAME = "Sample: Desk Stretch Daily"
const SAMPLE_HANDLE = "sample.deskstretch"

const REEL_CAPTIONS = [
  "30 second neck fix you can do in a meeting #deskstretch",
  "Do this stretch at your desk every hour",
  "Back pain fix in one move. Save it for later.",
  "The wrist stretch nobody does, and why typing hurts without it. I spent three years at a desk before a physio showed me this, and it changed my afternoons. Try it twice a day for a week and tell me how your wrists feel.",
  "Shoulder reset in 20 seconds",
  "Hip openers for people who sit all day #office #mobility",
]
const CAROUSEL_CAPTIONS = ["5 posture fixes, swipe through", "What sitting 8 hours does to your spine", "Your desk set-up, checked in 6 slides"]
const PHOTO_CAPTIONS = ["Monday desk", "New standing desk is in", "Stretch break with the team"]

const SOUNDS = [
  { id: "sample-sound-1", name: "Calm Loop", artist: "Lo Fi Co" },
  { id: "sample-sound-2", name: "Morning Steps", artist: "Studio Plant" },
  { id: "sample-sound-3", name: "Tiny Drums", artist: "Beat Desk" },
]

/** The same made-up numbers every time, from a seed. */
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return state / 2_147_483_648
  }
}

type SamplePost = typeof contentIgTallyPosts.$inferInsert

/** The sample's posts, over the year before `at`. */
function samplePosts(tallyId: string, at: Date, network: TrackerNetwork): SamplePost[] {
  const random = seeded(7)
  const day = 24 * 60 * 60 * 1000
  const posts: SamplePost[] = []
  const add = (kind: PostKind, index: number, daysAgo: number) => {
    const captions = kind === "reel" ? REEL_CAPTIONS : kind === "carousel" ? CAROUSEL_CAPTIONS : PHOTO_CAPTIONS
    // A few big hits, as a real account has.
    const hit = random() > 0.9 ? 6 : 1
    const plays = kind === "reel" ? Math.round((18_000 + random() * 90_000) * hit) : null
    const likes = Math.round((kind === "reel" ? (plays ?? 0) * (0.03 + random() * 0.03) : 600 + random() * 2_400 * hit))
    const sound = kind === "reel" ? (random() > 0.35 ? SOUNDS[index % SOUNDS.length] : null) : null
    // Each post goes up in the late afternoon UTC, give or take a few hours, so the best hour says something.
    const hour = 14 + Math.round(random() * 6)
    posts.push({
      tallyId,
      code: `SMPL${kind[0]}${String(index).padStart(4, "0")}`,
      kind,
      caption: captions[index % captions.length],
      thumbnailUrl: null,
      slides: [],
      plays,
      likes,
      comments: Math.round(likes * (0.01 + random() * 0.03)),
      postedAt: new Date(at.getTime() - daysAgo * day - (24 - hour) * 60 * 60 * 1000),
      durationSeconds: kind === "reel" ? Math.round(12 + random() * 50) : 0,
      soundId: sound?.id ?? null,
      soundName: sound?.name ?? null,
      soundArtist: sound?.artist ?? null,
      soundOriginal: kind === "reel" && !sound,
      pinned: kind === "reel" && index === 3,
      paid: network === "instagram" && kind === "reel" && index % 17 === 5,
      sponsors: network === "instagram" && kind === "reel" && index % 17 === 5 ? ["deskco"] : [],
      coauthors: kind === "carousel" && index % 9 === 2 ? ["posturelab"] : [],
      readAt: at,
    })
  }
  if (network === "tiktok") {
    for (let index = 0; index < 90; index += 1) add("reel", index, 360 - index * 4)
    return posts
  }
  for (let index = 0; index < 64; index += 1) add("reel", index, 360 - index * 5.6)
  for (let index = 0; index < 20; index += 1) add("carousel", index, 350 - index * 17)
  for (let index = 0; index < 9; index += 1) add("photo", index, 340 - index * 37)
  return posts
}

const PROFILE: IgProfile = { name: SAMPLE_NAME, bio: "Two-minute stretches for people at desks. New reel every other day.", link: "deskstretch.example/guide", category: "Health/beauty" }

export async function ensureSampleIgTally(ownerId: string, database: CustomShellDb, network: TrackerNetwork = "instagram") {
  const madeTable = network === "tiktok" ? contentTiktokTallySampleMade : contentIgTallySampleMade
  const [made] = await database.insert(madeTable).values({ ownerId, madeAt: now() }).onConflictDoNothing().returning({ ownerId: madeTable.ownerId })
  if (!made) return
  const at = now()
  const id = uuid()
  const posts = samplePosts(id, at, network)
  const week = 7 * 24 * 60 * 60 * 1000
  // Four weekly runs, so growth, the forecast and a changed link have something to show. TikTok's have no followers.
  const followers = network === "tiktok" ? [null, null, null, null] : [41_200, 42_900, 44_100, 45_600]
  await database.insert(contentIgTallies).values({
    id,
    ownerId,
    network,
    handle: SAMPLE_HANDLE,
    name: SAMPLE_NAME,
    // TikTok names no category, and its videos are videos.
    bio: network === "tiktok" ? PROFILE.bio.replace("reel", "video") : PROFILE.bio,
    link: PROFILE.link,
    category: network === "tiktok" ? "" : PROFILE.category,
    followers: followers[3],
    following: network === "tiktok" ? null : 212,
    mediaCount: posts.length,
    isSample: true,
    savedAt: at,
    lastRunAt: at,
    weeklyRunAt: at,
    fillDone: true,
    createdAt: at,
    updatedAt: at,
  })
  await database.insert(contentIgTallyPosts).values(posts)
  const runs = followers.map((count, index) => {
    const ranAt = new Date(at.getTime() - (3 - index) * week)
    const seen = posts.filter((post) => (post.postedAt as Date) <= ranAt)
    // Each earlier run saw a little fewer plays and likes than now.
    const share = 0.9 + index * 0.033
    return {
      id: uuid(),
      tallyId: id,
      ranAt,
      kind: index === 0 ? ("first" as const) : ("weekly" as const),
      followers: count,
      following: network === "tiktok" ? null : 212,
      mediaCount: seen.length,
      totals: igKindTotals(
        seen.map((post) => ({
          kind: post.kind,
          plays: post.plays === null || post.plays === undefined ? null : Math.round(post.plays * share),
          likes: post.likes === null || post.likes === undefined ? null : Math.round(post.likes * share),
          comments: post.comments ?? null,
        }))
      ),
      // The link in bio changed at the newest run.
      profile: index === 3 ? PROFILE : { ...PROFILE, link: "deskstretch.example" },
      postsRead: index === 0 ? Math.min(100, seen.length) : 24,
    }
  })
  await database.insert(contentIgTallyRuns).values(runs)
  // Every post's numbers at each run after it went up, so Plays run by run has lines on any post opened. A real
  // account's older posts read only while filling in have none; the sample shows what the card is for.
  await database.insert(contentIgTallyPostPlays).values(
    runs.flatMap((run, index) =>
      posts
        .filter((post) => (post.postedAt as Date) <= run.ranAt)
        .map((post) => ({
          runId: run.id,
          tallyId: id,
          code: post.code,
          plays: post.plays ? Math.round(post.plays * (0.55 + index * 0.15)) : null,
          likes: post.likes ? Math.round(post.likes * (0.55 + index * 0.15)) : null,
          comments: post.comments ?? null,
          readAt: run.ranAt,
        }))
    )
  )
}
