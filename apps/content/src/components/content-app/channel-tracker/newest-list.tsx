import * as React from "react"
import type { LucideIcon } from "lucide-react"

import { ProjectHeading } from "@/components/content-app/channel-tracker/project-heading"
import { type ProjectReads, readsNotice, useReadsMenu } from "@/components/content-app/channel-tracker/project-reads"
import { InView } from "@/components/content-app/empty-line"
import { usePromoShell } from "@/components/social/guest/guest-mode"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { NEW_VIDEOS_MOST } from "@/lib/content-app/channel-tracker/new-videos"
import { followedWords, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate } from "@/lib/nav/list-search"

type Page<Item> = { items: Item[]; total: number }
type ListProps<Item extends { id: string }, Column extends string> = React.ComponentProps<typeof RecordsList<Item, Column>>

/**
 * What the New videos and New posts tabs share (`workspace/docs/tools.md`,
 * "New videos"): the newest of every channel or account in a project, a page
 * at a time, the first opening by itself, and the list they stand in. Each tab
 * gives its own cards, columns and right panel.
 */
export function NewestList<Item extends { id: string }, Column extends string>({
  one,
  icon: Icon,
  search,
  load,
  nameOf,
  errorMessage,
  keys,
  searched,
  narrowed,
  frame,
  reads,
  newTally,
  renderRecord,
  ...drawn
}: {
  /** What one is on the right: "video", "post". */
  one: string
  icon: LucideIcon
  search: ToolSearch
  /** Reads the newest, as many as asked for, whose words hold the search. */
  load: (page: { q: string; limit: number }) => Promise<Page<Item>>
  nameOf: (item: Item) => string
  errorMessage: (error: unknown) => string
  /** What the list is read again for: the project, and each channel or account read. */
  keys: readonly unknown[]
  /** What a search looks in, "title". */
  searched: string
  /** The tab's own sort and filters, where it has them. */
  narrowed?: {
    /** The two in one word. */
    key: string
    /** Whether a filter is set. */
    filtered: boolean
    /** Sorted another way than newest first. */
    sorted: boolean
    /** Takes the search and every filter off. */
    onClear: () => void
  }
  frame: CrmFrame
  reads: ProjectReads
  newTally: React.ReactNode
  renderRecord: (item: Item) => React.ReactNode
} & Pick<ListProps<Item, Column>, "name" | "main" | "columns" | "sort" | "direction" | "onSort" | "usualSort" | "onSortReset" | "filter" | "grid" | "actions" | "rowIcons">) {
  const setListSearch = useListSearchNavigate()
  const menu = useReadsMenu(reads)
  const words = followedWords(search.tool)
  const { rowsPerPage } = usePromoShell()
  const q = search.q ?? ""
  const pageSize = search.size ?? rowsPerPage
  const wanted = search.page ?? 1
  // Read from the newest each time, so one that arrives meanwhile never shows twice or pushes one out.
  const limit = Math.min(wanted * pageSize, NEW_VIDEOS_MOST)
  const asked = `${q}|${narrowed?.key ?? ""}`
  const read = useLoad(async () => ({ ...(await load({ q, limit })), asked, wanted, pageSize }), errorMessage, { keys: [...keys, asked, limit] })
  // The page held stays up while another is read.
  const held = read.data
  const total = Math.min(held?.total ?? 0, NEW_VIDEOS_MOST)
  const page = held ? Math.min(held.wanted, Math.max(1, Math.ceil(total / held.pageSize))) : 1
  const rows = held?.items.slice((page - 1) * held.pageSize, page * held.pageSize) ?? []
  const openItem = held?.items.find((item) => item.id === search.open) ?? null
  const last = held !== null && page * held.pageSize >= total

  const work = useRecordWork({ describeError: errorMessage, refresh: async () => undefined })
  const list = useRecordsList({
    noun: { one, many: words.posts },
    rows: rows.map((item) => ({ id: item.id, name: nameOf(item) })),
    openId: openItem ? search.open : undefined,
    filterKey: asked,
    listKey: `${asked}|new|${page}|${held?.pageSize ?? pageSize}`,
    work,
    describeError: errorMessage,
  })

  const title = one[0].toUpperCase() + one.slice(1)
  const capped = last && (held?.total ?? 0) > NEW_VIDEOS_MOST
  const warned = readsNotice(reads)
  const most = NEW_VIDEOS_MOST.toLocaleString("en-US")
  const notice =
    warned || capped ? (
      <>
        {warned}
        {capped ? (
          <p>
            {narrowed?.sorted
              ? `The first ${most} of ${held?.total.toLocaleString("en-US")} ${words.posts}. Search or filter to find the rest.`
              : `The newest ${most} ${words.posts}. Open ${words.one === "account" ? "an" : "a"} ${words.one} for its older ones.`}
          </p>
        ) : null}
      </>
    ) : null

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<Item, Column>
        {...drawn}
        list={list}
        rows={rows}
        tabs={<ProjectHeading search={search} />}
        notice={notice}
        search={{ value: q, label: `Search new ${words.posts} by ${searched}` }}
        menuItems={menu.items}
        primary={
          <>
            {menu.working}
            {newTally}
          </>
        }
        instead={
          read.error ? (
            <ErrorRow message={read.error} onRetry={read.retry} className="p-4" />
          ) : held ? undefined : (
            <LoadingRow label={`Finding the newest ${words.posts}`} />
          )
        }
        empty={
          // Nothing is said while another search's or filter's answer is still the one held.
          held?.asked !== asked ? (
            " "
          ) : q || narrowed?.filtered ? (
            <NoMatches
              words={q}
              noun={words.posts}
              onClear={narrowed?.onClear ?? (() => setListSearch({ q: undefined, page: undefined }))}
            />
          ) : (
            <InView>{`No ${words.posts} yet. Add ${words.one === "account" ? "an account with Tally an account" : "a channel with Tally a channel"}, and its ${words.posts} list here.`}</InView>
          )
        }
        pager={held ? { page, pageSize, total } : null}
      />
    ),
    right: {
      label: title,
      showLabel: `Show the ${one}`,
      content: openItem ? (
        renderRecord(openItem)
      ) : (
        <EmptyRecord
          title={title}
          icon={<Icon aria-hidden />}
          line={`New ${words.posts} show here.`}
          loading={!held || rows.length > 0}
          hideLabel={`Hide the ${one}`}
        />
      ),
    },
    windows: menu.window,
  })
}
