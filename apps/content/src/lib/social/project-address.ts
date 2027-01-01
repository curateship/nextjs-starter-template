import { readProjectArchiveSearch, type ArchiveSearch } from "@/lib/archive/search"
import { LINKEDIN_COMMENT_VIEWS, LINKEDIN_VIEWS, type LinkedinView } from "@/lib/social/linkedin/options"
import { MEDIUM_COMMENT_VIEWS, MEDIUM_VIEWS, type MediumView } from "@/lib/social/medium/options"
import { readPageSize } from "@/lib/content-app/page-size"
import { readPage } from "@/lib/nav/list-search"
import { isNetwork, type Network } from "@/lib/social/networks"
import { readAccountsFilter, type AccountsFilter } from "@/lib/social/projects-dashboard-search"
import { REDDIT_VIEWS, type RedditView } from "@/lib/social/reddit/options"
import { X_COMMENT_VIEWS, X_VIEWS, type XView } from "@/lib/social/x/options"
import { commentingAddress, type CommentingSearch } from "@/lib/content-app/commenting-search"
import { isCommentingNetwork, type Side } from "@/lib/social/sides"
import { ACTOR_STATUSES, type ActorStatus, NAMED_ASSET_KINDS } from "@/lib/video/assets"
import type { ExtraKind } from "@/lib/video/extras"

/**
 * What Assets' dropdown on a project's page names in the address: an extra's
 * kind, or the voices (Tyler, 30 Nov 2026: "for projects. move voice into
 * assets"). None is Actors.
 */
export type ProjectAssetKind = ExtraKind | "voices"
const PROJECT_ASSET_KINDS: readonly ProjectAssetKind[] = [...NAMED_ASSET_KINDS, "voices"]

/**
 * A project's address (`workspace/tasks/Projects/commenting-dashboard.md`),
 * read the same way by the admin page and the guest page. Each network has
 * two sides inside the project, your own posts and commenting on other
 * people's; `?side=commenting` picks the second.
 */

/** Ids are ours, so anything that is not a short plain id is dropped. */
function id(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Za-z0-9-]{1,40}$/.test(value) ? value : undefined
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : undefined
}

const ALL_TABS = [...new Set<MediumView | XView | LinkedinView>([...MEDIUM_VIEWS, ...X_VIEWS, ...LINKEDIN_VIEWS])]

/** Each network's tabs that belong to its Commenting, apart from Reddit's `?view=`. */
export const COMMENT_TABS: Record<"medium" | "x" | "linkedin", readonly string[]> = {
  medium: MEDIUM_COMMENT_VIEWS,
  x: X_COMMENT_VIEWS,
  linkedin: LINKEDIN_COMMENT_VIEWS,
}

export type ProjectSearch = Omit<ArchiveSearch, "project" | "open"> &
  AccountsFilter & {
  /**
   * The project's Accounts, Assets or Flow tab (`workspace/docs/content-app.md`,
   * "Accounts, Assets and Flow, tabs of a project"). `open` is then the
   * account, asset, voice or run on the right, `q` the search, and the Accounts
   * Filter's keys its filters.
   */
  pane?: "accounts" | "assets" | "flow"
  /** Flow: the run open on its steps page, and the step picked there. */
  run?: string
  step?: string
  /** Accounts: one network of the project's. */
  platform?: Network
  /** Assets: one kind of extra, or the voices; none is Actors. */
  asset?: ProjectAssetKind
  /** Assets' Actors: one status, from Filter. */
  actor?: ActorStatus
  network?: Network
  /** Commenting on other people's posts; none is your own posts. */
  side?: "commenting"
  /** Medium's, X's and LinkedIn's tab. */
  tab?: MediumView | XView | LinkedinView
  open?: string
  /** A Failed list, or Reddit's old Posts list under Comments (`?view=comments&list=posts`). */
  list?: "failed" | "posts"
  /** Reddit's commenting tab, or Instagram's and TikTok's Comments tab. */
  view?: RedditView
  /** One sent Reddit comment, or Instagram's and TikTok's open comment. */
  comment?: string
  /** A sent Reddit comment's Replies window. */
  replies?: string
  /** The Jobs window, or YouTube's description templates (YouTube task, part 6). */
  window?: "jobs" | "templates"
  /** The keyword whose posts are listed on Commenting; none is every keyword's. */
  keyword?: string
  /**
   * Content's All content. The plain address is Content too; this key is a
   * guest's Content, since a guest's plain address is Promote.
   */
  archive?: "1"
  /** Promote on a project with no network yet, where no network can be named. */
  promote?: "1"
  /** A long list's page and how many rows it has, when not the setting's. */
  page?: number
  size?: number
}

/** What the page's address may hold, with the keys it reads once and passes on. */
export type ProjectRouteSearch = ProjectSearch & {
  /** A Reddit post to open on Commenting, from a link. */
  post?: string
  /** A failed comment whose words go back in its box. */
  retry?: string
  /** A failed Reddit post, or a Viral draft, whose words New post opens with. */
  newPost?: string
}

export function readProjectSearch(search: Record<string, unknown>): ProjectRouteSearch {
  const own: ProjectRouteSearch = {
    network: isNetwork(search.network) ? search.network : undefined,
    side: oneOf(search.side, ["commenting"] as const),
    tab: oneOf(search.tab, ALL_TABS),
    // A link from before 1 Jan 2027 names a draft of Content's apart from its other items.
    open: id(search.draft) ?? id(search.open),
    list: oneOf(search.list, ["failed", "posts"] as const),
    view: oneOf(search.view, REDDIT_VIEWS),
    comment: id(search.comment),
    replies: id(search.replies),
    window: oneOf(search.window, ["jobs", "templates"] as const),
    keyword: id(search.keyword),
    post: id(search.post),
    retry: id(search.retry),
    newPost: id(search.newPost),
    pane: oneOf(search.pane, ["accounts", "assets", "flow"] as const),
    run: search.pane === "flow" ? id(search.run) : undefined,
    step: search.pane === "flow" ? id(search.step) : undefined,
    q: (search.pane === "flow" || search.network) && typeof search.q === "string" && search.q.trim() ? search.q.trim().slice(0, 120) : undefined,
    asset: search.pane === "assets" ? oneOf(search.asset, PROJECT_ASSET_KINDS) : undefined,
    actor: search.pane === "assets" && !search.asset ? oneOf(search.actor, ACTOR_STATUSES) : undefined,
    platform: isNetwork(search.platform) ? search.platform : undefined,
    // The router reads a bare 1 as a number, so both spellings count.
    promote: search.promote === "1" || search.promote === 1 ? "1" : undefined,
    page: readPage(search.page),
    size: readPageSize(search.size),
    ...readAccountsFilter(search),
  }
  return { ...own, ...readProjectArchiveSearch(search, projectTabOf(own, false) === "content") }
}

/**
 * Which of the project's tabs an address opens, on its page (Tyler, 27 Nov
 * 2026: "middle panel first load will be it's content archive"). Promote when
 * it names a network or anything only a network has, which is how every bell
 * notice and old link to a network still lands there; else Content. A guest's
 * plain address is Promote, as a guest's page always opened on the first
 * network, and `?archive=1` is a guest's Content. Research has a route of its
 * own (`/research`).
 */
export function projectTabOf(search: ProjectRouteSearch, guest: boolean): "content" | "promote" | "accounts" | "assets" | "flow" {
  // Accounts, Assets and Flow are tabs of their own beside Promote (Tyler, 28 Nov 2026: "voice and accounts
  // moved here as tabs", then "put the assets tab here", then "merge flow to projects"; Voices went into
  // Assets on 30 Nov: "move voice into assets"); a guest has none of them.
  if (search.pane && !guest) return search.pane
  const promote =
    search.network ??
    search.side ??
    search.tab ??
    search.list ??
    search.view ??
    search.comment ??
    search.replies ??
    search.window ??
    search.keyword ??
    search.post ??
    search.retry ??
    search.newPost ??
    search.promote
  if (promote) return "promote"
  if (search.archive) return "content"
  return guest ? "promote" : "content"
}

/**
 * Which side of the shown network the address opens. `?side=commenting` says
 * so, and so does anything only Commenting has, which is how addresses written
 * before 5 Nov 2026, when commenting had no side of its own, still land on it
 * (part 22): Reddit's `?view=`, `?post=`, `?retry=`, `?replies=` and
 * `?comment=`, a commenting `?tab=` on Medium, X or LinkedIn, `?open=` with no
 * tab there (your own posts always name their tab), a keyword, or the Jobs
 * window. Reddit's old Posts list (`?view=comments&list=posts`) is your posts.
 */
export function sideOf(network: Network | null, search: ProjectRouteSearch): Side {
  if (!network || !isCommentingNetwork(network)) return "posts"
  if (search.side === "commenting") return "commenting"
  // Your own posts name their tab, and have Jobs in the project's ⋮ too.
  if (network !== "reddit" && search.tab && !COMMENT_TABS[network].includes(search.tab)) return "posts"
  if (search.keyword || search.window) return "commenting"
  if (network === "reddit") {
    if (search.view === "comments" && search.list === "posts") return "posts"
    return search.view || search.post || search.retry || search.replies || search.comment ? "commenting" : "posts"
  }
  return search.tab || search.open ? "commenting" : "posts"
}

/** What a notice's address names on a network's Commenting. */
export type CommentingParams = {
  network: "reddit" | "medium" | "x" | "linkedin"
  view?: RedditView
  tab?: MediumView | XView | LinkedinView
  open?: string
  list?: "failed"
  /** The keyword whose posts are listed. */
  keyword?: string
}

/**
 * A network's Commenting address inside a project, from before 28 Nov 2026,
 * as its block's address on the Projects dashboard with that project in
 * Filter (Part 21; `workspace/docs/commenting.md`): every old
 * link, bookmark and bell notice lands on the same list, post, keyword and
 * window. Null when the address opens no Commenting of a network in a block.
 */
export function commentingBlockSearch(projectId: string, search: ProjectRouteSearch): CommentingSearch | null {
  const network = search.network
  if (!network || !isCommentingNetwork(network)) return null
  // Accounts, Assets and Flow are the project's own tabs, where `open` is one of theirs, not a post.
  if (search.pane) return null
  if (sideOf(network, search) !== "commenting") return null
  const list = network === "reddit" ? (search.view ?? "new") : (search.tab ?? COMMENT_TABS[network][0])
  // A sent comment named by an old notice is the record Sent opens.
  const open = network === "reddit" ? (search.post ?? search.replies ?? search.comment) : search.open
  return commentingAddress(network, list, {
    project: projectId,
    ...(open ? { open } : {}),
    ...(search.keyword ? { keyword: search.keyword } : {}),
    ...(search.list === "failed" ? { list: "failed" as const } : {}),
    ...(search.retry ? { retry: search.retry } : {}),
    ...(search.window === "jobs" ? { window: "jobs" as const } : {}),
  })
}

/**
 * The address of a network's Commenting for a project, which a notice
 * opens: its block's list on the Projects dashboard with the project in
 * Filter (Part 28). Written by the server, so the bell leads straight to the right list.
 */
export function commentingHref(projectId: string | null, params: CommentingParams): string {
  if (!projectId) return "/admin/projects"
  const list = params.view ?? params.tab ?? COMMENT_TABS_FIRST[params.network]
  const address = commentingAddress(params.network, list, {
    project: projectId,
    ...(params.open ? { open: params.open } : {}),
    ...(params.list ? { list: params.list } : {}),
    ...(params.keyword ? { keyword: params.keyword } : {}),
  })
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(address)) if (value) query.set(key, String(value))
  return `/admin/projects?${query.toString()}`
}

/** Each network's first commenting list, To look at. */
const COMMENT_TABS_FIRST = { reddit: "new", medium: MEDIUM_COMMENT_VIEWS[0], x: X_COMMENT_VIEWS[0], linkedin: LINKEDIN_COMMENT_VIEWS[0] } as const
