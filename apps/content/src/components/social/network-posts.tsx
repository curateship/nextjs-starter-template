import * as React from "react"
import { AlignLeftIcon, AtSignIcon, ClockIcon, EyeIcon, ExternalLinkIcon, HeartIcon, type LucideIcon, MessageSquareIcon, TypeIcon, UsersIcon, XIcon } from "lucide-react"

import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import type { ProjectMenuMore } from "@/components/content-app/project-top"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { RecordFrame } from "@/components/crm/record-frame"
import { PropertyDate, PropertyFact, PropertyLong, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT, StatusLabel, type StatusTone } from "@/components/shared/status-label"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { NoneCell } from "@/components/shared/table-cells"
import type { BulkChange } from "@/lib/bulk-change"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { accountNameWords, NETWORK_NAMES, type Network } from "@/lib/social/networks"
import { countWords } from "@/lib/social/phone-apps"

type PostColumn = "post" | "account" | "status" | "views" | "likes" | "comments" | "posted"
const SORTS: readonly PostColumn[] = ["post", "account", "status", "views", "likes", "comments", "posted"]
const directionFor = (column: PostColumn) => (column === "post" || column === "account" || column === "status" ? "asc" : "desc")

/** A post of this project on a network, from whichever network's own list. */
export type NetworkPost = {
  id: string
  title: string
  /** The caption or description, whole. */
  words: string
  /** What was posted: "Video", "Story". */
  kind: { label: string; icon: LucideIcon }
  account: { handle: string }
  status: "waiting" | "posted" | "failed"
  postUrl: string
  lastError: string
  cancellable: boolean
  views: number | null
  likes: number | null
  comments: number | null
  numbersReadAt: Date | string | null
  createdAt: Date | string
  postedAt: Date | string | null
  /** What went up with it, such as its subtitles: a line each in Details. */
  extras?: { icon: React.ReactNode; label: string; value: string }[]
  /** What could not be set after it went up, each said behind the dot. */
  troubles?: string[]
}

const STATUSES: Record<NetworkPost["status"], { label: string; tone: StatusTone }> = {
  waiting: { label: "On its way", tone: "coming" },
  posted: { label: "Posted", tone: "live" },
  failed: { label: "Failed", tone: "wrong" },
}

const nameOf = (post: NetworkPost) => post.title
const time = (value: Date | string) => new Date(value).getTime()
const figure = (value: number | null) => value ?? -1
const whenOf = (post: NetworkPost) => post.postedAt ?? post.createdAt

/**
 * A network's Posts on Promote: everything this project posted there, newest
 * first, with the views, likes and comments the daily reading last read off
 * each (phone farm part 39, YouTube task parts 3 and 8). One click shows a post
 * on the right, and a double click opens it on the network. Until one is
 * clicked the right panel is the project's accounts (Tyler, 2 Dec 2026: "The
 * right panel should be something else useful or leave it blank"), which Show
 * the accounts in a post's footer brings back.
 *
 * One still waiting can be called off; once the phone or browser has started it
 * cannot. Instagram, TikTok, Threads and YouTube all draw this.
 */
export function NetworkPosts({
  name,
  network,
  noun,
  accountLabel,
  posts,
  reading,
  search,
  tabs,
  newPost,
  onNewPost,
  projectMenu,
  accounts,
  callOff,
  refresh,
  describeError,
  frame,
}: {
  /** What the list's columns are saved under. */
  name: string
  network: Network
  noun: { one: string; many: string }
  /** "Account", or YouTube's "Channel". */
  accountLabel: string
  posts: NetworkPost[]
  /**
   * While the posts are read, what shows in place of an empty line (reading,
   * or why it failed). The list is the same one either way, so its header is
   * drawn once and not again when the posts arrive.
   */
  reading: React.ReactNode
  search: { q?: string; open?: string; page?: number; size?: number }
  /** The project's tabs and the network's own lists. */
  tabs: React.ReactNode
  /** The header's +, with its popover. Null for a guest who can't post. */
  newPost: React.ReactNode
  onNewPost: (() => void) | null
  projectMenu: ProjectMenuMore
  /** The right panel while no post is open. */
  accounts: React.ReactNode
  /** Takes these off the queue. Null for a guest, who only looks. */
  callOff: ((ids: string[]) => Promise<BulkChange>) | null
  refresh: () => Promise<void>
  describeError: (error: unknown) => string
  frame: CrmFrame
}) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<PostColumn>(name, SORTS, { sort: "posted", direction: "desc" }, directionFor)
  const rows = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    const needle = q.trim().toLowerCase()
    return posts
      .filter((post) => !needle || `${post.title} ${post.words} ${post.account.handle}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        if (sort === "account") return sign * (a.account.handle || "~").localeCompare(b.account.handle || "~")
        if (sort === "status") return sign * a.status.localeCompare(b.status)
        if (sort === "views") return sign * (figure(a.views) - figure(b.views))
        if (sort === "likes") return sign * (figure(a.likes) - figure(b.likes))
        if (sort === "comments") return sign * (figure(a.comments) - figure(b.comments))
        if (sort === "posted") return sign * (time(whenOf(a)) - time(whenOf(b)))
        return sign * a.title.localeCompare(b.title)
      })
  }, [direction, posts, q, sort])
  const openPost = posts.find((post) => post.id === search.open) ?? null

  const work = useRecordWork({ describeError, refresh })
  const { list, shown, pager } = useLocalList({
    noun,
    rows,
    nameOf,
    tickable: (post) => post.cancellable,
    search,
    known: openPost !== null,
    filterKey: q,
    sortKey: `${sort}|${direction}`,
    openFirst: false,
    work,
    describeError,
  })

  const onNetwork = (post: NetworkPost) => {
    if (post.postUrl) window.open(post.postUrl, "_blank", "noopener,noreferrer")
  }
  const callOffThese = (ids: string[]): RecordAction => ({
    tick: "call-off",
    label: "Call off",
    icon: XIcon,
    act: () => void work.run(() => list.changeMany(ids, () => callOff!(ids), { could: "could not be called off" })),
  })
  const actionsOf = (post: NetworkPost): RecordAction[] => [
    ...(post.postUrl ? [{ tick: "open-on", label: `Open on ${NETWORK_NAMES[network]}`, short: "Open", icon: ExternalLinkIcon, primary: true, act: () => onNetwork(post) }] : []),
    ...(callOff && post.cancellable ? [callOffThese([post.id])] : []),
  ]
  // A button only on a post with no other, so its footer is never a ⋮ alone.
  const showAccounts = (post: NetworkPost): RecordAction => ({
    tick: "accounts",
    label: "Show the accounts",
    icon: UsersIcon,
    pinned: actionsOf(post).length === 0,
    act: () => setOpen(undefined),
  })

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <PageList<NetworkPost, PostColumn>
        name={name}
        list={list}
        rows={shown}
        tabs={tabs}
        search={{ value: q, label: `Search ${noun.many} by words or ${accountLabel.toLowerCase()}` }}
        primary={newPost}
        projectMenu={projectMenu}
        main={{
          key: "post",
          label: noun.one[0]!.toUpperCase() + noun.one.slice(1),
          cell: (post) => ({
            name: post.title,
            lead: <post.kind.icon className="size-4 shrink-0 text-muted-foreground" aria-label={post.kind.label} />,
            narrow: [STATUSES[post.status].label, accountNameWords(network, post.account.handle)].join(" · "),
          }),
        }}
        columns={[
          {
            key: "account",
            label: accountLabel,
            className: "hidden md:hidden @[60rem]:table-cell",
            cellClassName: "max-w-32",
            cell: (post) => <span className="block truncate">{accountNameWords(network, post.account.handle)}</span>,
          },
          { key: "status", label: "Status", className: "hidden md:hidden @md:table-cell", cell: (post) => <StatusLabel tone={STATUSES[post.status].tone}>{STATUSES[post.status].label}</StatusLabel> },
          { key: "views", label: "Views", className: "hidden md:hidden @lg:table-cell", cellClassName: "tabular-nums", cell: (post) => <Count value={post.views} /> },
          { key: "likes", label: "Likes", className: "hidden md:hidden @[43rem]:table-cell", cellClassName: "tabular-nums", cell: (post) => <Count value={post.likes} /> },
          { key: "comments", label: "Comments", className: "hidden md:hidden @[52rem]:table-cell", cellClassName: "tabular-nums", cell: (post) => <Count value={post.comments} /> },
          { key: "posted", label: "Posted", className: "hidden md:hidden @[38rem]:table-cell", cell: (post) => <When at={whenOf(post)} /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        bulk={callOff ? { actions: [callOffThese(list.ticked)] } : null}
        onEnter={(id) => {
          const post = posts.find((each) => each.id === id)
          if (post) onNetwork(post)
        }}
        empty={
          reading ??
          (q.trim() ? (
            <NoMatches words={q} noun={noun.many} onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>
              <EmptyLine
                line={`Nothing posted on ${NETWORK_NAMES[network]} from this project yet.`}
                action={onNewPost ? <EmptyLineButton label="New post" onClick={onNewPost} /> : null}
              />
            </InView>
          ))
        }
        pager={pager}
      />
    ),
    right: {
      label: openPost ? "Post" : "Accounts",
      showLabel: openPost ? "Show the post" : "Show the accounts",
      content: openPost ? (
        <PostRecord key={openPost.id} post={openPost} network={network} accountLabel={accountLabel} actions={[...actionsOf(openPost), showAccounts(openPost)]} />
      ) : (
        accounts
      ),
    },
  })
}

/** A count, or None until the daily reading has read it. */
function Count({ value }: { value: number | null }) {
  return value === null ? <NoneCell /> : countWords(value)
}

/** One post on the right: what was posted and how it did. Its words are whole, and the network has the rest. */
function PostRecord({ post, network, accountLabel, actions }: { post: NetworkPost; network: Network; accountLabel: string; actions: RecordAction[] }) {
  const status = STATUSES[post.status]
  const troubles = post.troubles ?? []
  const counts = [
    { label: "Views", icon: <EyeIcon />, value: post.views },
    { label: "Likes", icon: <HeartIcon />, value: post.likes },
    { label: "Comments", icon: <MessageSquareIcon />, value: post.comments },
  ]
  return (
    <RecordFrame
      avatar={<post.kind.icon aria-hidden />}
      title={post.title}
      status={{ label: status.label, dot: STATUS_DOT[troubles.length && post.status === "posted" ? "waiting" : status.tone] }}
      hideLabel="Hide the post"
      body={
        <>
          {post.status === "failed" && post.lastError ? <RecordNotice>It did not go out: {post.lastError}</RecordNotice> : null}
          {troubles.length ? (
            <RecordNotice>
              <ul className="grid gap-1">
                {troubles.map((trouble) => (
                  <li key={trouble}>{trouble}</li>
                ))}
              </ul>
            </RecordNotice>
          ) : null}
          <RecordDetails
            storageId="content-network-post-details"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <PropertyRows>
                    <PropertyFact icon={<AtSignIcon />} label={accountLabel} value={accountNameWords(network, post.account.handle)} />
                    <PropertyFact icon={<TypeIcon />} label="Kind" value={post.kind.label} />
                    <PropertyFact icon={<ClockIcon />} label={post.postedAt ? "Posted" : "Added"} value={<PropertyDate value={whenOf(post)} time />} />
                    {post.words.trim() ? <PropertyLong icon={<AlignLeftIcon />} label="Words">{post.words}</PropertyLong> : null}
                    {post.extras?.map((extra) => (
                      <PropertyFact key={extra.label} icon={extra.icon} label={extra.label} value={extra.value} />
                    ))}
                  </PropertyRows>
                ),
              },
              {
                key: "numbers",
                name: "Numbers",
                lines: (
                  <PropertyRows>
                    {counts.map((count) => (
                      <PropertyFact key={count.label} icon={count.icon} label={count.label} value={count.value === null ? "None" : count.value.toLocaleString("en-US")} tone={count.value === null ? "empty" : "plain"} />
                    ))}
                    <PropertyFact
                      icon={<ClockIcon />}
                      label="Read"
                      value={post.numbersReadAt ? <PropertyDate value={post.numbersReadAt} time /> : "Not read yet"}
                      tone={post.numbersReadAt ? "plain" : "empty"}
                      tip="Once a day, off the post itself."
                    />
                  </PropertyRows>
                ),
              },
            ]}
          />
        </>
      }
      footer={<RecordFooter kind="content-network-post" defaults={["open-on", "call-off"]} label="More for this post" actions={actions} />}
    />
  )
}
