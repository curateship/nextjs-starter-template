import * as React from "react"
import { BookmarkIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import {
  type ActionSavedList,
  deleteSavedListsWords,
  deleteSavedListWords,
  SavedListRecord,
} from "@/components/directory/listings-dashboard/records/saved-list-record"
import type { SectionProps } from "@/components/directory/listings-dashboard/section-parts"
import { deleteBulk } from "@/components/directory/record-bulk"
import type { RecordAction } from "@/components/shared/record-footer"
import { StatusLabel } from "@/components/shared/status-label"
import { makeRecordCache, NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { deleteAction, pageAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import {
  adminDeleteSavedLists,
  type AdminSavedCollectionSummary,
  getSaveErrorMessage,
  loadAdminSavedList,
  type loadSavesAdmin,
  SAVED_COLLECTION_SORT_COLUMNS,
  type SavedCollectionSortColumn,
} from "@/lib/api/directory/saves"
import { statusIn } from "@/lib/directory/listings-dashboard-search"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"

type Data = Awaited<ReturnType<typeof loadSavesAdmin>>

const NOUN = { one: "saved list", many: "saved lists" }

/** One read per list, shared by a hover and the open. */
const listCache = makeRecordCache((id: string) => loadAdminSavedList(id))

/** Deletes these, and says which were already gone. */
async function deleteLists(ids: string[]) {
  const { deleted } = await adminDeleteSavedLists(ids)
  return { done: deleted, kept: ids.filter((id) => !deleted.includes(id)) }
}

/**
 * The Saved lists tab: the lists visitors keep of what is on the site. Select
 * deletes. The open one is `records/saved-list-record.tsx`, whose Visibility
 * line makes it public or private, so a scroll in the list never does.
 */
export function SavedSection({ data, search, frame, onChanged }: SectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const page = data.savedLists
  const rows = page.collections
  const q = search.q ?? ""
  const sort = statusIn(search.sort, SAVED_COLLECTION_SORT_COLUMNS) ?? "name"
  const direction = search.direction ?? "asc"
  const toggleSort = useListSort<SavedCollectionSortColumn>({ sort, direction })
  const openId = search.open
  const work = useRecordWork({
    describeError: getSaveErrorMessage,
    refresh: () => {
      listCache.forget()
      return onChanged()
    },
  })
  const list = useRecordsList({
    noun: NOUN,
    rows,
    openId,
    filterKey: q,
    listKey: [q, sort, direction, page.page, page.pageSize].join("|"),
    work,
    describeError: getSaveErrorMessage,
  })
  const { ticked } = list
  // Visitors change their lists all the time, so none is kept once the tab is left.
  React.useEffect(() => () => listCache.forget(), [])

  const actionsOf = (saved: ActionSavedList): RecordAction[] => [
    // A private list has no page, so there is nothing to open.
    ...(saved.isPublic ? [pageAction({ word: "list", path: `/profile/${saved.ownerId}`, published: true })] : []),
    deleteAction({
      title: `Delete ${saved.name}?`,
      description: deleteSavedListWords(saved),
      describeError: getSaveErrorMessage,
      work: () => list.deleteMany(() => deleteLists([saved.id])),
    }),
  ]

  const middle = (
    <RecordsList<AdminSavedCollectionSummary, SavedCollectionSortColumn>
      name="saved-lists"
      list={list}
      rows={rows}
      tabs={<ListTabs value="saved" />}
      search={{ value: q, label: "Search saved lists by name or owner" }}
      main={{
        key: "name",
        label: "Saved list",
        cell: (row) => ({ name: row.name, narrow: row.isPublic ? "Public" : "Private", line: row.ownerEmail }),
      }}
      columns={[
        {
          key: "visibility",
          label: "Visibility",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => <StatusLabel tone={row.isPublic ? "live" : "quiet"}>{row.isPublic ? "Public" : "Private"}</StatusLabel>,
        },
        {
          key: "owner",
          label: "Made by",
          className: "hidden md:hidden @xl:table-cell",
          cell: (row) => <span className="block max-w-40 truncate">{row.ownerName}</span>,
        },
        // Everything in it: listings, properties, people and City tracker places (task real-estate/01, Part 39).
        { key: "listings", label: "Saved", className: "hidden md:hidden @md:table-cell", cellClassName: "tabular-nums", cell: (row) => row.itemCount },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      actions={actionsOf}
      bulk={{ actions: [deleteBulk(list, deleteSavedListsWords(ticked.length), () => deleteLists(ticked))] }}
      empty={
        q.trim() ? (
          <NoMatches words={q} noun="saved lists" onClear={() => setListSearch({ q: undefined, page: undefined })} />
        ) : (
          "Nobody has saved a list on this site yet."
        )
      }
      pager={page}
      prefetch={(id) => listCache.prefetch(id)}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Saved list",
      showLabel: "Show the saved list",
      content: openId ? (
        <SavedListRecord
          key={openId}
          listId={openId}
          title={rows.find((row) => row.id === openId)?.name ?? "Saved list"}
          read={listCache.get.bind(listCache)}
          work={work}
          actionsOf={actionsOf}
          onSaved={() => {
            listCache.forget(openId)
            void onChanged()
          }}
          onGone={list.skip}
        />
      ) : (
        <EmptyRecord
          title="Saved list"
          icon={<BookmarkIcon aria-hidden />}
          line={q.trim() ? NO_MATCH_LINE : "Nobody has saved a list yet."}
          hideLabel="Hide the saved list"
        />
      ),
    },
  })
}
