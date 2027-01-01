import * as React from "react"
import { BanIcon, ExternalLinkIcon, MessageSquareTextIcon } from "lucide-react"

import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { RecordAction } from "@/components/shared/record-footer"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import { NetworkIcon } from "@/components/social/network-icon"
import { type SkipFinds, skipFindsAction } from "@/components/social/post-record"
import { useEveryProject } from "@/components/social/project-names"
import { Hint } from "@/components/social/hint"
import { ErrorRow } from "@/components/ui/error-row"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { plural } from "@/lib/format/plural"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { matchesFindSearch } from "@/lib/social/find-search"
import { isFindsTab, type FindsTab, type RedditView } from "@/lib/social/reddit/options"
import { emptyFindsWords } from "@/lib/social/wording"
import type { FindRow } from "@/server/social/keywords"
import { FIT_BAND_LABELS, FIT_BANDS } from "@/server/social/reddit/rank"

/** The tabs across the top: which stored status each of posts means, then Today and Sent, the comments that went out. */
export const TABS: Array<{ id: RedditView; label: string }> = [
  { id: "new", label: "To look at" },
  { id: "commented", label: "Replied" },
  { id: "skipped", label: "Skipped" },
  { id: "today", label: "Today" },
  { id: "comments", label: "Sent" },
]

/** Shortlisted posts still need looking at, so they sit under the first tab rather than in a fourth nobody asked for. */
const tabOf = (find: FindRow): FindsTab => (find.status === "commented" ? "commented" : find.status === "skipped" ? "skipped" : "new")

/** How many posts each tab holds, counted after the search, so a tab's number is how many of its posts are on offer. */
export function findsTabCounts(matched: readonly FindRow[]): Record<FindsTab, number> {
  const out: Record<FindsTab, number> = { new: 0, commented: 0, skipped: 0 }
  for (const find of matched) out[tabOf(find)] += 1
  return out
}

/** The tabs with their counts; Today and Sent count nothing here, their lists do. */
export function findsTabChoices(counts: Record<FindsTab, number>) {
  return [
    ...TABS.map((item) => ({ value: item.id as string, label: item.label, count: isFindsTab(item.id) ? counts[item.id] : undefined })),
    // Every keyword, the block's last tab (Part 24).
    { value: "keywords", label: "Keywords", count: undefined },
  ]
}

const COLUMNS = ["post", "project", "where", "posted", "upvotes", "replies"] as const
type Column = (typeof COLUMNS)[number]
// A name sorts A to Z first, a figure or a day biggest first. Post is the best-fit order, best first.
const directionFor = (column: Column) => (column === "where" || column === "project" ? "asc" : "desc")

const NOUN = { one: "post", many: "posts" }
const nameOf = (find: FindRow) => find.title

/** Only an address on Reddit is ever opened from a stored value. */
export function openOnReddit(url: string) {
  if (url.startsWith("https://www.reddit.com/")) window.open(url, "_blank", "noopener,noreferrer")
}
export const openOnRedditAction = (url: string): RecordAction => ({ tick: "open", label: "Open on Reddit", short: "Open", icon: ExternalLinkIcon, act: () => openOnReddit(url) })

/**
 * The posts, best to answer first, grouped under three named bands.
 *
 * The order is the point of this list. Reddit's own search answers "which
 * posts match these words", which is not "where would a comment of mine be
 * read". A post with 2,288 replies matches perfectly and buries a new comment
 * at reply 2,289, so the rows are ordered by `rank.ts` instead.
 *
 * **The score itself is never shown.** It was a column called "Worth it" until
 * Tyler asked what it meant on 5 Oct 2026, which is the answer: a bare 2.0 on
 * no scale tells a reader nothing. The same order said in words is the three
 * bands these rows group under. Sorted by a column, the list is one list with
 * no bands, since they would cut the order up (Tyler, 13 Oct 2026).
 */
export function FindsList({
  frame,
  tab,
  tabs,
  search,
  openId,
  known,
  finds,
  loading,
  error,
  onRetry,
  everything,
  hasKeywords,
  filter,
  view,
  primary,
  onNewKeyword,
  work,
  onSkip,
  onBlock,
  record,
  windows,
}: {
  frame: CrmFrame
  tab: FindsTab
  /** The block's tabs, with the counts of the posts the search leaves. */
  tabs: (counts: Record<FindsTab, number>) => React.ReactNode
  search: { q?: string; page?: number; size?: number }
  openId: string | undefined
  /** False once the open post turned out to be gone. */
  known: boolean
  /** Every post for the keyword, whatever its status. This list splits them. */
  finds: FindRow[]
  loading: boolean
  error: string | null
  onRetry: () => void
  /** True when every keyword's posts are listed together rather than one keyword's. */
  everything: boolean
  /** Whether any keyword is saved, so an empty list can say to add one. */
  hasKeywords: boolean
  filter: React.ReactNode
  view: React.ReactNode
  primary: React.ReactNode
  onNewKeyword: () => void
  work: RecordWork
  onSkip: SkipFinds
  /**
   * Blocks the subreddit a row came from, across every keyword. Its stored
   * posts leave the list in the same request, apart from any already
   * commented on.
   */
  onBlock: (subreddit: string) => Promise<unknown>
  /** The open post, handed what can be done to it. */
  record: (actions: (find: FindRow) => RecordAction[]) => React.ReactNode
  windows: React.ReactNode
}) {
  const everyProject = useEveryProject()
  const setListSearch = useListSearchNavigate()
  const { sort, direction, toggleSort, pickSort, usualSort, resetSort } = useRememberedTableSort<Column>("content-reddit-finds", COLUMNS, { sort: "post", direction: "desc" }, directionFor)
  const q = search.q ?? ""
  const matched = React.useMemo(() => finds.filter((find) => matchesFindSearch(find, q)), [finds, q])
  const counts = React.useMemo(() => findsTabCounts(matched), [matched])
  const inTab = finds.filter((find) => tabOf(find) === tab)
  const order = new Map(finds.map((find, index) => [find.id, FIT_BANDS.length * 1000 - FIT_BANDS.indexOf(find.fit) * 1000 - index]))
  const rows = sortRows(
    matched.filter((find) => tabOf(find) === tab),
    { sort, direction },
    {
      post: (find) => order.get(find.id) ?? 0,
      project: (find) => find.projectName.toLowerCase(),
      where: (find) => find.subreddit.toLowerCase(),
      posted: (find) => (find.postedAt ? new Date(find.postedAt).getTime() : 0),
      upvotes: (find) => find.score,
      replies: (find) => find.commentCount,
    }
  )
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf,
    search: { ...search, open: openId },
    known: loading || known,
    filterKey: `${tab}|${q}|${everything}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: (problem) => (problem instanceof Error ? problem.message : "Something went wrong with Reddit."),
  })
  const actionsOf = (find: FindRow): RecordAction[] => [
    ...(tabOf(find) === "new" ? [skipFindsAction({ ids: [find.id], leave: tab === "new", list, work, skip: onSkip })] : []),
    openOnRedditAction(find.url),
    // A post already replied to is never hidden, and blocking hides a subreddit from every project.
    ...(find.status === "commented"
      ? []
      : [{ tick: "block", label: `Block r/${find.subreddit}`, short: "Block", icon: BanIcon, destructive: true, act: () => work.act(find.id, () => onBlock(find.subreddit)) }]),
  ]
  const bestFit = sort === "post"

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows,
    middle: (
      <PageList<FindRow, Column>
        name="content-reddit-finds"
        list={list}
        rows={shown}
        tabs={tabs(counts)}
        search={{ value: q, label: "Search these posts by title, subreddit or author" }}
        filter={filter}
        view={view}
        primary={primary}
        groups={bestFit ? FIT_BANDS.map((band) => ({ key: band, label: FIT_BAND_LABELS[band], has: (find: FindRow) => find.fit === band })) : undefined}
        main={{
          key: "post",
          label: "Post",
          cell: (find) => ({
            name: find.title,
            // A phone has no other column, so the row says where it is from and how busy it is (Part 52).
            line: (
              <span className="@lg:hidden">
                {[everyProject ? find.projectName : null, `r/${find.subreddit}`, `${find.score.toLocaleString()} ${plural(find.score, "upvote")}`, `${find.commentCount.toLocaleString()} ${plural(find.commentCount, "reply", "replies")}`]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            ),
            // A quiet mark that the replies are already read, so the post can be answered at once.
            children: find.threadRead ? (
              <Hint label="Replies read, ready to answer">
                <MessageSquareTextIcon className="size-3.5 shrink-0 text-muted-foreground" role="img" aria-label="Replies read, ready to answer" />
              </Hint>
            ) : null,
          }),
        }}
        columns={[
          ...(everyProject
            ? [{ key: "project" as const, label: "Project", className: "hidden md:hidden @3xl:table-cell", cellClassName: "max-w-32", cell: (find: FindRow) => <span className="block truncate">{find.projectName}</span> }]
            : []),
          { key: "where", label: "Where", className: "hidden md:hidden @lg:table-cell", cellClassName: "max-w-36", cell: (find) => <span className="block truncate">r/{find.subreddit}</span> },
          { key: "posted", label: "Posted", className: "hidden md:hidden @2xl:table-cell", cell: (find) => <When at={find.postedAt} never="Unknown" /> },
          { key: "upvotes", label: "Upvotes", className: "hidden md:hidden @2xl:table-cell", cellClassName: "tabular-nums", cell: (find) => find.score.toLocaleString() },
          { key: "replies", label: "Replies", className: "hidden md:hidden @5xl:table-cell", cellClassName: "tabular-nums", cell: (find) => find.commentCount.toLocaleString() },
        ]}
        sort={sort}
        direction={direction}
        // Post is the best-fit order, which has no other way round.
        onSort={(column) => (column === "post" ? pickSort("post", "desc") : toggleSort(column))}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        // Only posts still to look at can be ticked: a skipped one is skipped already, and one replied to never is.
        bulk={tab === "new" ? { actions: [skipFindsAction({ ids: list.ticked, leave: true, list, work, skip: onSkip })] } : null}
        instead={error ? <ErrorRow message={`The posts could not be read. ${error}`} onRetry={onRetry} className="p-4" /> : undefined}
        empty={
          loading ? null : q.trim() && inTab.length ? (
            <NoMatches words={q} noun="posts" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>
              {tab === "new" ? (
                <EmptyLine line={emptyFindsWords({ loading, everything, hasKeywords, tab, searchHidAll: false })} action={<EmptyLineButton label="New keyword" onClick={onNewKeyword} />} />
              ) : (
                emptyFindsWords({ loading, everything, hasKeywords, tab, searchHidAll: false })
              )}
            </InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Post",
      showLabel: "Show the post",
      content: openId && (loading || known) ? (
        record(actionsOf)
      ) : (
        <EmptyRecord
          title="Post"
          icon={<NetworkIcon network="reddit" />}
          line={q.trim() && inTab.length ? NO_MATCH_LINE : "A post opens here, with what people replied and the comment you would send."}
          hideLabel="Hide the post"
        />
      ),
    },
  })
}
