import * as React from "react"
import { CopyIcon, PlusIcon, LibraryIcon, Trash2Icon } from "lucide-react"

import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import {
  ListPager,
  makeRecordCache,
  NO_MATCH_LINE,
  NoMatches,
  prefetchHandlers,
  PrefetchMark,
  useOpenFirstRow,
} from "@/components/directory/listings-dashboard/section-parts"
import { RowThumbnail } from "@/components/events/events-dashboard/row-thumbnail"
import type { PostsLoaded, PostsSectionProps } from "@/components/posts/posts-dashboard/load-section"
import { SeriesRecord } from "@/components/posts/posts-dashboard/series-record"
import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { TableCell } from "@/components/ui/table"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { copySeries, loadSeriesForEdit, removeSeries, saveNewSeries } from "@/lib/api/posts/setup"
import { formatDate } from "@/lib/format/format-time"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { useSelection } from "@/lib/hooks/use-selection"
import { readOneOf, useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"
import { MAX_SERIES_TITLE } from "@/lib/posts/post-limits"
import {
  SERIES_SORT_COLUMNS,
  seriesSortDirection,
  type PostSeriesRow,
  type SeriesSortColumn,
} from "@/lib/posts/post-series"

type Data = Extract<PostsLoaded, { section: "series" }>

/** One read per series, shared by a hover and the open, and dropped when Series is left. */
const seriesCache = makeRecordCache((id: string) => loadSeriesForEdit(id))

/**
 * The Series row (task posts/01, Part 6): several posts told in order, with a
 * page of their own. It works as the Events dashboard's Festivals row does.
 *
 * - **Header:** "N selected" (Delete), search, Select, New series.
 * - **Rows:** Duplicate, the cog and the bin; right-click holds Mass select,
 *   Duplicate and Delete.
 * - **Right:** the open series, which saves itself (`series-record.tsx`).
 */
export function SeriesSection({ data, search, frame, onChanged }: PostsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const page = data.page
  const q = search.q ?? ""
  const sort = readOneOf(search.sort, SERIES_SORT_COLUMNS) ?? "updated"
  const direction = search.direction ?? seriesSortDirection(sort)
  const toggleSort = useListSort<SeriesSortColumn>({ sort, direction }, seriesSortDirection)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [confirm, setConfirm] = React.useState<PostSeriesRow[] | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm) ?? []
  const [run, busy] = useAsyncAction(getPostErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()

  const listKey = `${q}|${sort}|${direction}|${page.page}|${page.pageSize}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const rows = page.series
  const ids = rows.map((series) => series.id)
  const openId = search.open
  useOpenFirstRow(ids, openId, listKey)
  const openRow = rows.find((series) => series.id === openId) ?? null
  const narrowed = Boolean(q.trim())

  // A series keeps its posts' titles and stages, and those change under Posts.
  React.useEffect(() => () => seriesCache.forget(), [])

  const refresh = async () => {
    seriesCache.forget()
    await onChanged()
  }

  /** The same words and cover with no posts, since a post is in one series. It opens on the right. */
  const duplicate = (series: { id: string }) =>
    void run(async () => {
      const made = await copySeries(series.id)
      await refresh()
      setOpen(made.id)
    })

  const actionsFor = (series: PostSeriesRow): RowMenuItem[] => [
    { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(series) },
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setConfirm([series]) },
  ]

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }
  const ticked = rows.filter((series) => selection.selected.has(series.id))
  const rightClicked = rightClick ? rows.find((series) => series.id === rightClick.id) : undefined

  const middle = (
    <div
      className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card"
      {...prefetchHandlers((id) => seriesCache.prefetch(id))}
    >
      <CrmListHeader
        tabs={<MiddleHeading icon={LibraryIcon} label="Series" />}
        end={<PanelReopenButton side="right" label="Show the series" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <SelectedMenuRow
                  className="text-destructive"
                  onClick={() => {
                    menu.close()
                    setConfirm(ticked)
                  }}
                >
                  <Trash2Icon className="size-4" />
                  Delete
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel="More for series"
        search={{
          name: "series-search",
          label: "Search series by title or address",
          placeholder: "Search series",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        primary={
          <NewSeriesDropdown
            onCreated={async (id) => {
              await refresh()
              setOpen(id)
            }}
          />
        }
      />
      <CrmTable<SeriesSortColumn>
        columns={[
          { key: "title", label: "Series", column: "main", className: "min-w-40" },
          { key: "posts", label: "Posts", column: "meta", className: "hidden md:hidden @md:table-cell" },
          { key: "updated", label: "Updated", column: "meta", className: "hidden md:hidden @lg:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        select={
          massSelect
            ? {
                noun: "series",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0 ? null : narrowed ? (
            <NoMatches words={q} noun="series" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            "No series yet. A series is several posts told in order. Make one with New series."
          )
        }
      >
        {rows.map((series) => (
          <CrmTableRow
            key={series.id}
            open={series.id === openId}
            label={series.title}
            tick={{
              shown: massSelect,
              ticked: selection.selected.has(series.id),
              onToggle: () => selection.toggle(series.id),
            }}
            onOpen={() => {
              setPressedId(series.id)
              setOpen(series.id)
            }}
            buttons={[
              { label: `Duplicate ${series.title}`, icon: <CopyIcon className="size-4" />, onPress: () => duplicate(series) },
            ]}
            onDelete={() => setConfirm([series])}
            onRightClick={(x, y) => setRightClick({ id: series.id, x, y })}
          >
            <MainCell
              lead={<RowThumbnail url={series.coverImage} icon={LibraryIcon} />}
              name={series.title}
              line={`/posts/series/${series.slug}`}
            >
              <PrefetchMark id={series.id} />
            </MainCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @md:table-cell">
              {series.published === series.posts ? series.posts : `${series.published} of ${series.posts} published`}
            </TableCell>
            <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
              {formatDate(series.updatedAt)}
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      <ListPager page={page.page} pageSize={page.pageSize} total={page.total} />
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={actionsFor(rightClicked)}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Series",
      showLabel: "Show the series",
      content: openId ? (
        <SeriesRecord
          key={openId}
          seriesId={openId}
          title={openRow?.title ?? "Series"}
          read={seriesCache.get.bind(seriesCache)}
          actions={openRow ? actionsFor(openRow) : []}
          busy={busy}
          onSaved={() => {
            seriesCache.forget(openId)
            return onChanged()
          }}
        />
      ) : (
        <EmptyRecord
          title="Series"
          icon={<LibraryIcon aria-hidden />}
          line={
            page.total
              ? "Click a series to see it here."
              : narrowed
                ? NO_MATCH_LINE
                : "Make a series with New series to see it here."
          }
          hideLabel="Hide the series"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={lastConfirm.length > 1 ? `Delete ${lastConfirm.length} series?` : "Delete this series?"}
        description={lastConfirm.length ? deleteWords(lastConfirm) : null}
        confirmLabel={lastConfirm.length > 1 ? `Delete ${lastConfirm.length} series` : "Delete series"}
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!confirm) return
            const { done, kept } = await removeSeries(confirm.map((series) => series.id))
            // The list is read again first: moving to another record at the
            // same moment would call that reading off and leave the row there.
            await refresh()
            // The open series gone, the first row opens in its place.
            if (openId && done.includes(openId)) setOpen(undefined)
            selection.setSelected(new Set(kept))
            if (done.length === 0) {
              throw new Error("No series were deleted. They may already be gone, and the list has been read again.")
            }
            setConfirm(null)
          })
        }
      />
    ),
  })
}

/** New series: a title, as a dropdown under its button. It starts as a draft and opens on the right. */
function NewSeriesDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  const [open, setOpen] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [run, saving] = useAsyncAction(getPostErrorMessage)
  const needed = useNeededBoxes({ "new-series-title": title.trim() ? undefined : "Give the series a title." })
  return (
    <NewRecordDropdown
      label="New series"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create series"
      busy={saving}
      onSubmit={() => {
        if (needed.refused()) return
        void run(async () => {
          const made = await saveNewSeries(title.trim())
          setTitle("")
          needed.startAgain()
          setOpen(false)
          await onCreated(made.id)
        })
      }}
      trigger={
        <DashboardToolbarButton type="button" aria-label="New series">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New series</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="new-series-title" hint="It has a page once one of its posts is published.">
            Title
          </FieldLabel>
          <CharacterCount value={title} max={MAX_SERIES_TITLE} />
        </div>
        <Input
          id="new-series-title"
          autoFocus
          value={title}
          maxLength={MAX_SERIES_TITLE}
          disabled={saving}
          {...needed.mark("new-series-title")}
          onChange={(event) => setTitle(event.target.value)}
        />
        <BoxProblem id="new-series-title" words={needed.words("new-series-title")} />
      </div>
    </NewRecordDropdown>
  )
}

function deleteWords(series: PostSeriesRow[]): string {
  const posts = series.reduce((sum, row) => sum + row.posts, 0)
  const goes = series.length === 1 ? `${series[0]!.title} goes for good, and its page stops existing.` : `${series.length} series go for good, and their pages stop existing.`
  return posts ? `${goes} ${posts} ${plural(posts, "post is", "posts are")} in no series after that. No post is deleted.` : goes
}
