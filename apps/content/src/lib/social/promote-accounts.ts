import { accountNameWords, type Network } from "@/lib/social/networks"

/** One of the project's accounts on a network, as Promote's right panel lists it. */
export type PromoteAccountLine = {
  id: string
  name: string
  /** The browser profile or phone it runs on, or null when it has none. */
  where: string | null
  signedIn: boolean
  /** A check screen or sign-in in the way, in the network's words; empty when there is none. */
  blockedReason: string
  /** When it last posted in this project, or null when it never has. */
  lastPostAt: Date | string | null
}

/** X's, LinkedIn's and Medium's accounts as the panel lists them: each runs in a browser profile or on a phone. */
export function promoteAccountLines(
  network: Network,
  accounts: ReadonlyArray<{ id: string; handle: string; runsIn: string | null; blocked: boolean; blockedReason: string }>,
  lastPosts: Map<string, Date>
): PromoteAccountLine[] {
  return accounts.map((account) => ({
    id: account.id,
    name: accountNameWords(network, account.handle),
    where: account.runsIn,
    signedIn: Boolean(account.handle),
    blockedReason: account.blocked ? account.blockedReason || "It is asking something only a person can answer." : "",
    lastPostAt: lastPosts.get(account.id) ?? null,
  }))
}

/** The newest post time of each account among a project's posts on one network. */
export function lastPostByAccount(posts: ReadonlyArray<{ account: { id: string } | null; postedAt: Date | string | null }>) {
  const newest = new Map<string, Date>()
  for (const post of posts) {
    if (!post.postedAt || !post.account) continue
    const at = new Date(post.postedAt)
    const kept = newest.get(post.account.id)
    if (!kept || at > kept) newest.set(post.account.id, at)
  }
  return newest
}
