import type * as React from "react"
import { RefreshCwIcon, UsersIcon, XIcon } from "lucide-react"

import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import type { ProjectMenuMore } from "@/components/content-app/project-top"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import type { RecordAction } from "@/components/shared/record-footer"
import { NoneCell } from "@/components/shared/table-cells"
import { StatusLabel } from "@/components/shared/status-label"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import type { RecordWork } from "@/components/shared/three-panel/record-actions"
import type { Figure } from "@/components/social/commenting/commenting-types"
import { figureKey, figureWords } from "@/components/social/commenting/posts-list"
import type { OwnPost } from "@/components/social/own-posts/own-posts-types"
import { ErrorRow } from "@/components/ui/error-row"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { toAnswerText } from "@/lib/social/wording"

/** How many one Check again reads, as every network's server takes. */
const CHECKS_PER_CLICK = 50

const nameOf = (post: OwnPost) => post.title
const directionFor = (column: string) => (column === "post" || column === "account" || column === "state" || column === "where" ? "asc" : "desc")

/**
 * A project's own posts on X, LinkedIn, Medium and Reddit (Polish/22 Part D11):
 * the same list, tabs and header as Instagram's and YouTube's. A draft is
 * written on the right; one that went up shows its numbers and who answered.
 * With none open the right panel is the project's accounts (Tyler, 2 Dec 2026).
 */
export function OwnPostsList({
  name,
  networkName,
  noun,
  figures,
  rows,
  loading,
  error,
  onRetry,
  search,
  frame,
  windows,
  tabs,
  newPost,
  onNewPost,
  projectMenu,
  notice,
  accounts,
  actionsOf,
  check,
  dismiss = null,
  whereLabel,
  atLabel = "Posted",
  emptyLine = `No ${noun.many} of your own on ${networkName} yet.`,
  work,
  describeError,
  record,
}: {
  /** What its columns are saved under. Never renamed. */
  name: string
  networkName: string
  noun: { one: string; many: string }
  figures: Figure[]
  rows: OwnPost[]
  loading: boolean
  error: string | null
  onRetry: () => void
  search: { q?: string; open?: string; page?: number; size?: number }
  frame: CrmFrame
  windows: React.ReactNode
  tabs: React.ReactNode
  /** The header's +, with its popover. Null for a guest who can't post. */
  newPost: React.ReactNode
  onNewPost: (() => void) | null
  projectMenu: ProjectMenuMore
  notice?: React.ReactNode
  /** The right panel while no post is open. */
  accounts: React.ReactNode
  actionsOf: (id: string) => RecordAction[]
  /** Reads these again on the network, as many as one click takes. Null for a guest, who only looks. */
  check: ((ids: string[]) => Promise<unknown>) | null
  /** Clears these from the list, on a list of posts that did not go out. Every one can be ticked then. */
  dismiss?: ((ids: string[]) => Promise<unknown>) | null
  /** "Subreddit", on a network whose posts go to places. */
  whereLabel?: string
  /** What the time says: "Posted", "Failed". */
  atLabel?: string
  emptyLine?: string
  work: RecordWork
  describeError: (error: unknown) => string
  record: (id: string, actions: RecordAction[]) => React.ReactNode
}) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const columns = ["post", "account", ...(whereLabel ? ["where"] : []), "state", ...figures.map((figure) => figureKey(figure.label)), "posted"]
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<string>(name, columns, { sort: "posted", direction: "desc" }, directionFor)
  const found = sortRows(
    rows.filter((post) => !needle || `${post.title}\n${post.words}\n${post.account ?? ""}\n${post.where ?? ""}`.toLowerCase().includes(needle)),
    { sort, direction },
    {
      post: (post: OwnPost) => post.title.toLowerCase(),
      account: (post: OwnPost) => post.account?.toLowerCase() ?? "~",
      where: (post: OwnPost) => post.where?.toLowerCase() ?? "~",
      state: (post: OwnPost) => post.status.label,
      posted: (post: OwnPost) => (post.at ? new Date(post.at).getTime() : 0),
      ...Object.fromEntries(figures.map((figure, index) => [figureKey(figure.label), (post: OwnPost) => post.figures[index] ?? -1])),
    }
  )
  const openPost = rows.find((post) => post.id === search.open) ?? null
  const { list, shown, pager } = useLocalList({
    noun,
    rows: found,
    nameOf,
    tickable: (post) => post.live || Boolean(dismiss),
    search,
    known: loading || openPost !== null,
    filterKey: `${name}|${q}`,
    sortKey: `${sort}|${direction}`,
    openFirst: false,
    work,
    describeError,
  })
  const clear = (ids: readonly string[]) =>
    void work.run(() =>
      list.deleteMany(async () => {
        await dismiss?.([...ids])
        return { done: [...ids], kept: [] }
      })
    )
  const rowActions = (post: OwnPost): RecordAction[] => [
    ...(check && post.live ? [{ tick: "check", label: "Check again", short: "Check", icon: RefreshCwIcon, act: () => work.act(post.id, () => check([post.id])) }] : []),
    ...actionsOf(post.id),
    ...(dismiss ? [{ tick: "dismiss", label: "Dismiss", icon: XIcon, act: () => clear([post.id]) }] : []),
  ]
  const showAccounts = (post: OwnPost): RecordAction => ({
    tick: "accounts",
    label: "Show the accounts",
    icon: UsersIcon,
    // A button only on a post with no other, so its footer is never a ⋮ alone.
    pinned: rowActions(post).length === 0,
    act: () => setOpen(undefined),
  })

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    windows,
    middle: (
      <PageList<OwnPost, string>
        name={name}
        list={list}
        rows={shown}
        tabs={tabs}
        search={{ value: q, label: `Search ${noun.many} by their words${whereLabel ? `, ${whereLabel.toLowerCase()}` : ""} or account` }}
        primary={newPost}
        projectMenu={projectMenu}
        notice={notice}
        main={{
          key: "post",
          label: noun.one[0].toUpperCase() + noun.one.slice(1),
          cell: (post) => ({
            name: post.title,
            lead: <post.kind.icon className="size-4 shrink-0 text-muted-foreground" aria-label={post.kind.label} />,
            narrow: [post.status.label, post.where, post.account, toAnswerText(post.toAnswer)].filter(Boolean).join(" · "),
          }),
        }}
        columns={[
          { key: "account", label: "Account", className: "hidden md:hidden @6xl:table-cell", cellClassName: "max-w-32", cell: (post) => <span className="block truncate">{post.account ?? <span className="text-muted-foreground">Not picked</span>}</span> },
          ...(whereLabel ? [{ key: "where", label: whereLabel, className: "hidden md:hidden @lg:table-cell", cellClassName: "max-w-32", cell: (post: OwnPost) => <span className="block truncate">{post.where}</span> }] : []),
          {
            key: "state",
            label: "Status",
            className: "hidden md:hidden @md:table-cell",
            cell: (post) => (
              <span className="flex min-w-0 items-center gap-2">
                <StatusLabel tone={post.status.tone}>{post.status.label}</StatusLabel>
                {post.toAnswer ? <span className="hidden whitespace-nowrap text-muted-foreground @2xl:inline">{toAnswerText(post.toAnswer)}</span> : null}
              </span>
            ),
          },
          ...figures.map((figure, index) => ({
            key: figureKey(figure.label),
            label: figure.label,
            className: index ? "hidden md:hidden @5xl:table-cell" : "hidden md:hidden @2xl:table-cell",
            cellClassName: "tabular-nums",
            // A draft or a failed one has no numbers to read.
            cell: (post: OwnPost) => (post.live ? figureWords(post.figures[index]) : <NoneCell />),
          })),
          { key: "posted", label: atLabel, className: "hidden md:hidden @xl:table-cell", cell: (post) => <When at={post.at} never="Not yet" /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={rowActions}
        bulk={
          check
            ? {
                actions: [
                  {
                    tick: "check",
                    label: "Check again",
                    short: "Check",
                    icon: RefreshCwIcon,
                    act: () =>
                      void work.run(() =>
                        list.changeMany(
                          list.ticked,
                          async () => {
                            const now = list.ticked.slice(0, CHECKS_PER_CLICK)
                            await check([...now])
                            return { done: [...now], same: [], kept: list.ticked.slice(CHECKS_PER_CLICK).map((id) => ({ id, reason: `${CHECKS_PER_CLICK} go at a time` })) }
                          },
                          { could: "could not be checked" }
                        )
                      ),
                  },
                ],
              }
            : dismiss
              ? { actions: [{ tick: "dismiss", label: "Dismiss", icon: XIcon, act: () => clear(list.ticked) }] }
              : null
        }
        instead={error ? <ErrorRow message={`The ${noun.many} could not be read. ${error}`} onRetry={onRetry} className="p-4" /> : undefined}
        empty={
          loading ? null : needle && rows.length ? (
            <NoMatches words={q} noun={noun.many} onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>
              <EmptyLine line={emptyLine} action={onNewPost ? <EmptyLineButton label="New post" onClick={onNewPost} /> : undefined} />
            </InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: openPost ? noun.one[0].toUpperCase() + noun.one.slice(1) : "Accounts",
      showLabel: openPost ? `Show the ${noun.one}` : "Show the accounts",
      content: openPost ? record(openPost.id, [...rowActions(openPost), showAccounts(openPost)]) : accounts,
    },
  })
}
