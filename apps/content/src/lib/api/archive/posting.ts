import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { THREAD_POSTS } from "@/lib/social/phone-apps"
import type { ArchiveCaptions, CaptionNetwork } from "@/lib/archive/items"
import type { ArchiveCard } from "@/server/archive/items"
import { editorGet, editorPost } from "@/server/social/editor-guards"
import { actorFor } from "@/server/social/project-guests"

/**
 * Posting from the Archive. Write captions lets in a guest from Project for
 * an item in their project, paid from the owner's AI keys like the rest of
 * the project's AI.
 */

const captionsFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ itemId: z.string().min(1).max(36) }))
  .handler(async ({ context, data }) => {
    const items = await import("@/server/archive/items")
    const projectId = context.caller.guests.length ? await items.projectOfItem(data.itemId) : null
    const actor = await actorFor(context.caller, projectId)
    const posting = await import("@/server/archive/posting")
    return posting.writeArchiveCaptions(actor.userId, data.itemId)
  })

/** Write captions on an archive item (part 36). */
export function writeArchiveCaptions(itemId: string): Promise<{ captions: ArchiveCaptions; written: CaptionNetwork[] }> {
  return captionsFn({ data: { itemId } })
}

const picksFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(z.object({ projectId: z.string().min(1).max(36), network: z.enum(["instagram", "tiktok", "linkedin", "x", "threads", "youtube"]), pictures: z.boolean().optional() }))
  .handler(async ({ context, data }) => {
    const actor = await actorFor(context.caller, data.projectId)
    const posting = await import("@/server/archive/posting")
    return posting.listArchivePicks(actor.userId, data.projectId, data.network, undefined, data.pictures ?? false)
  })

/** What the From archive window lists for one network's post writer (parts 34 and 35). */
export function loadArchivePicks(
  projectId: string,
  network: "instagram" | "tiktok" | "linkedin" | "x" | "threads" | "youtube",
  pictures = false
): Promise<{ items: ArchiveCard[]; draftIds: string[] }> {
  return picksFn({ data: { projectId, network, pictures } })
}

const postsFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(
    z.object({
      accountIds: z.array(z.string().min(1).max(64)).min(1).max(20),
      // Empty on a Threads post of words only or a thread of posts.
      mediaUrl: z.string().max(2048),
      mediaUrls: z.array(z.string().min(1).max(2048)).max(20).optional(),
      caption: z.string().max(10_000),
      draftCaption: z.string().max(10_000),
      placement: z.enum(["feed", "story"]).default("feed"),
      words: z.enum(["text", "thread"]).optional(),
      threadPosts: z.array(z.string().max(10_000)).max(THREAD_POSTS.max).optional(),
    })
  )
  .handler(async ({ context, data: { accountIds, ...post } }) => {
    const posting = await import("@/server/archive/posting")
    return posting.queuePostsFrom(context.caller, accountIds, post)
  })

/**
 * Post from several accounts at once (part 39): one post per ticked
 * account, straight away, each on its own phone. Answers how many went to a
 * phone and why any account was refused. A guest from Project posts only
 * archive files from their project's accounts (part 33).
 */
export function sendAppPosts(data: {
  accountIds: string[]
  mediaUrl: string
  mediaUrls?: string[]
  caption: string
  draftCaption: string
  /** "story" posts one picture or video as an Instagram Story, with no caption. */
  placement?: "feed" | "story"
  /** On Threads: words only, or a thread of `threadPosts` (Features task Part 10). */
  words?: "text" | "thread"
  threadPosts?: string[]
}): Promise<{ sent: number; refused: { accountId: string; reason: string }[] }> {
  return postsFn({ data })
}
