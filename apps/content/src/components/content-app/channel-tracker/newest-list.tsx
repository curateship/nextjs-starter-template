import * as React from "react"

import { ProjectHeading } from "@/components/content-app/channel-tracker/project-heading"
import { ProjectReadsMenu, ReadsNote, type ProjectReads } from "@/components/content-app/channel-tracker/project-reads"
import { ContentLayoutSwitch, type ContentLayout } from "@/components/content-app/content-layout"
import { ListHeader } from "@/components/content-app/list-header"
import { NoMatches } from "@/components/content-app/no-matches"
import { LoadMoreButton } from "@/components/shared/load-more-button"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { NEW_VIDEOS_MOST, NEW_VIDEOS_PAGE } from "@/lib/content-app/channel-tracker/new-videos"
import { followedWords, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { useLoad } from "@/lib/hooks/use-load"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"

/**
 * What the New videos and New posts tabs share (`workspace/docs/tools.md`,
 * "New videos"): the newest of every channel or account in a project, read 60
 * at a time, the first opening by itself, and the header over them. Each tab
 * draws its own cards, rows and right panel.
 */

type Page<Item> = { items: Item[]; total: number }

export function useNewest<Item>({
  search,
  load,
  idOf,
  errorMessage,
  keys,
  searched,
  narrowed,
}: {
  search: ToolSearch
  /** Reads the newest, as many as asked for, whose words hold the search. */
  load: (page: { q: string; limit: number }) => Promise<Page<Item>>
  idOf: (item: Item) => string
  errorMessage: (error: unknown) => string
  /** What the list is read again for: the project, and each channel or account read. */
  keys: readonly unknown[]
  /** What a search looks in, "titles". */
  searched: string
  /** The tab's own sort and filters, where it has them. */
  narrowed?: {
    /** The two in one word, so another choice reads the list again from its first 60. */
    key: string
    /** Whether a filter is set. */
    filtered: boolean
    /** Sorted another way than newest first. */
    sorted: boolean
    /** Takes the search and every filter off. */
    onClear: () => void
  }
}) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const words = followedWords(search.tool)
  const q = search.q ?? ""
  // Read again whole with each Load more, so one that arrives meanwhile never shows twice or pushes one out.
  const asked = `${q}|${narrowed?.key ?? ""}`
  const [shown, setShown] = React.useState({ asked, limit: NEW_VIDEOS_PAGE })
  const limit = shown.asked === asked ? shown.limit : NEW_VIDEOS_PAGE
  const read = useLoad(async () => ({ ...(await load({ q, limit })), asked }), errorMessage, { keys: [...keys, asked, limit] })

  const items = read.data?.items
  const total = read.data?.total ?? 0
  const more = Math.min(total, NEW_VIDEOS_MOST) > (items?.length ?? 0)
  const openItem = items?.find((item) => idOf(item) === search.open) ?? null

  // The right panel is never empty: the first opens while none of the list's is.
  const firstId = items?.[0] === undefined ? undefined : idOf(items[0])
  const openInList = openItem !== null
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  const [pressedId, setPressedId] = React.useState<string>()

  return {
    items,
    openItem,
    error: read.error,
    retry: read.retry,
    pick: (id: string) => {
      setPressedId(id)
      setOpen(id)
    },
    /** Nothing is said while another search's or filter's answer is still the one held. */
    empty:
      read.data?.asked !== asked ? null : narrowed?.filtered ? (
        <NoMatches words={q} noun={q ? searched : words.posts} clearLabel={q ? "Clear search and filters" : "Clear filters"} onClear={narrowed.onClear} />
      ) : q ? (
        <NoMatches words={q} noun={searched} clearLabel="Clear search" onClear={() => setListSearch({ q: undefined })} />
      ) : (
        `No ${words.posts} yet. Add ${words.one === "account" ? "an account with Tally an account" : "a channel with Tally a channel"}, and its ${words.posts} list here.`
      ),
    foot: more ? (
      <div className="flex justify-center p-3">
        <LoadMoreButton loading={!read.error && (items?.length ?? 0) < Math.min(limit, total)} onClick={() => setShown({ asked, limit: Math.min(limit + NEW_VIDEOS_PAGE, NEW_VIDEOS_MOST) })} />
      </div>
    ) : total > NEW_VIDEOS_MOST ? (
      <p className="p-3 text-center text-xs text-muted-foreground">
        {narrowed?.sorted
          ? `The first ${NEW_VIDEOS_MOST.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} ${words.posts}. Search or filter to find the rest.`
          : `The newest ${NEW_VIDEOS_MOST.toLocaleString("en-US")} ${words.posts}. Open ${words.one === "account" ? "an" : "a"} ${words.one} for its older ones.`}
      </p>
    ) : null,
    /** For the page's frame: its rows, and which panel a narrow window shows. */
    panels: {
      ids: items?.map(idOf) ?? [],
      showMiddleFor: `${asked}|new`,
      showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    },
    /** The right panel is waiting for the first to open. */
    opening: !items || Boolean(firstId),
  }
}

/** The header over the newest, and the line under it. */
export function NewestHeader({
  search,
  reads,
  newTally,
  layout,
  onLayout,
  showLabel,
  searchBox,
  filter,
}: {
  search: ToolSearch
  reads: ProjectReads
  newTally: React.ReactNode
  layout: ContentLayout
  onLayout: (layout: ContentLayout) => void
  /** The button that brings the right panel back, "Show the video". */
  showLabel: string
  searchBox: { name: string; label: string; placeholder: string }
  /** The tab's Filter button, where it has one. */
  filter?: React.ReactNode
}) {
  const setListSearch = useListSearchNavigate()
  return (
    <>
      <ListHeader
        tabs={<ProjectHeading search={search} />}
        end={<PanelReopenButton side="right" label={showLabel} />}
        choices={<ContentLayoutSwitch layout={layout} onChange={onLayout} />}
        filter={filter}
        menuLabel="More for this project"
        search={{ ...searchBox, value: search.q ?? "", onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }) }}
        massSelect={null}
        primary={
          <>
            {newTally}
            <ProjectReadsMenu reads={reads} />
          </>
        }
      />
      <ReadsNote reads={reads} />
    </>
  )
}
