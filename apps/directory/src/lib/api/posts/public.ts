import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import { PUBLIC_POST_SORTS } from "@/lib/posts/post-sort"
import { getAppLinkStatus } from "@/server/app-url"
import { findCurrentUser } from "@/server/auth/security"
import { getHumanCheckSiteKey } from "@/server/auth/turnstile"
import { readPageVisibility } from "@/server/content/pages"
import { visitorSite, type VisitorSite } from "@/server/directory/public"
import { peopleCardsInPost } from "@/server/directory-people/post-people"
import { newsletterCanSend } from "@/server/newsletter/sign-ups"
import { readPublicPost, type PublicPost, type PublicPostPage } from "@/server/posts/public"
import {
  readPublicKindPage,
  readPublicPosts,
  readPublicSeries,
  type PublicPostsPage,
  type PublicSeriesPage,
} from "@/server/posts/public-lists"

/**
 * The public posts pages' doors. None carries a guard, because a public page
 * that needs a session is not a public page; each is written down in
 * `src/app/open-endpoints.ts` with the reason.
 *
 * Each checks the Posts page's own switch before reading anything. The route
 * checks it too, but the route only decides what a browser draws, and anyone
 * can call these directly. A switched-off Posts page, or a members-only one
 * asked for by somebody signed out, answers null, the same as a page that
 * does not exist.
 */

async function siteWithOpenPosts(): Promise<VisitorSite | null> {
  const site = await visitorSite()
  if (!site) return null
  const visibility = await readPageVisibility(site.id, "/posts")
  if (visibility === "off") return null
  if (visibility === "members") {
    const viewer = await findCurrentUser().catch(() => null)
    if (!viewer) return null
  }
  return site
}

const slugInput = z.string().min(1).max(160)

/** What the band at the top can ask for. A kind's own page is asked by its address. */
const listInput = z.object({
  page: z.number().int().min(1).max(10_000).optional(),
  q: z.string().max(120).optional(),
  category: slugInput.optional(),
  kind: slugInput.optional(),
  sort: z.enum(PUBLIC_POST_SORTS).optional(),
})
export type PostsListInput = z.infer<typeof listInput>

const readPostsFn = createServerFn({ method: "GET" })
  .inputValidator(listInput)
  .handler(async ({ data }): Promise<PublicPostsPage | null> => {
    const site = await siteWithOpenPosts()
    return site ? readPublicPosts(site, data) : null
  })

/** One page of the visited site's published posts. */
export function loadPosts(input: PostsListInput) {
  return readPostsFn({ data: input })
}

const readKindPageFn = createServerFn({ method: "GET" })
  .inputValidator(listInput.omit({ kind: true }).extend({ slug: slugInput }))
  .handler(async ({ data: { slug, ...query } }): Promise<PublicPostsPage | null> => {
    const site = await siteWithOpenPosts()
    return site ? readPublicKindPage(site, slug, query) : null
  })

/** The page of one kind of post, or null while it has no published post. */
export function loadPostKindPage(input: Omit<PostsListInput, "kind"> & { slug: string }) {
  return readKindPageFn({ data: input })
}

const readSeriesPageFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: slugInput }))
  .handler(async ({ data }): Promise<PublicSeriesPage | null> => {
    const site = await siteWithOpenPosts()
    return site ? readPublicSeries(site, data.slug) : null
  })

/** The published parts of one series, or null while it has none. */
export function loadPostSeriesPage(slug: string) {
  return readSeriesPageFn({ data: { slug } })
}

/** What a post's page needs beside the post. The same for every reader. */
export type PostPageLoad = PublicPostPage & {
  /** What the sign-up box needs, or null while the site can't send email. */
  signUp: { humanCheckSiteKey: string | null } | null
  /** Where the Edit button leads. It is a link and nothing more: the page there asks for a sign-in. */
  editUrl: string
  /** The people whose cards are in its words, while the People page is open to this visitor. */
  people: PublicPersonCard[]
}

const readPostFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: slugInput }))
  .handler(async ({ data }): Promise<PostPageLoad | null> => {
    const site = await siteWithOpenPosts()
    if (!site) return null
    const [page, canSend] = await Promise.all([readPublicPost(site, data.slug), newsletterCanSend(site.id)])
    if (!page) return null
    return {
      ...page,
      signUp: canSend ? { humanCheckSiteKey: getHumanCheckSiteKey() } : null,
      editUrl: `${getAppLinkStatus().address}/admin/posts?open=${page.post.id}`,
      people: await peopleCardsInPost(site.id, page.post.body, async () => Boolean(await findCurrentUser().catch(() => null))),
    }
  })

/** One published post by its address, or null if there is not one. */
export function loadPost(slug: string) {
  return readPostFn({ data: { slug } })
}

export type { PublicPostCard } from "@/server/posts/cards"
export type { PublicPost, PublicPostPage, PublicPostsPage, PublicSeriesPage }
