import * as React from "react"
import { CopyIcon, PlusIcon, TentIcon, Trash2Icon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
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
import { FestivalRecord } from "@/components/events/events-dashboard/festival-record"
import type { EventsLoaded, EventsSectionProps } from "@/components/events/events-dashboard/load-section"
import { RowThumbnail } from "@/components/events/events-dashboard/row-thumbnail"
import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  copyFestival,
  getFestivalErrorMessage,
  loadFestivalForEdit,
  removeFestivals,
  saveNewFestival,
  type FestivalSummary,
} from "@/lib/api/events/festivals"
import {
  FESTIVAL_SORT_COLUMNS,
  FESTIVAL_STATUS_LABELS,
  FESTIVAL_STATUSES,
  festivalDeleteWords,
  festivalShownText,
  festivalSortDirection,
  MAX_FESTIVAL_TITLE,
  type FestivalSortColumn,
} from "@/lib/events/festivals"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { useSelection } from "@/lib/hooks/use-selection"
import { readOneOf, useListSearchNavigate, useListSort, useOpenRecord } from "@/lib/nav/list-search"

type Data = Extract<EventsLoaded, { section: "festivals" }>

/** One read per festival, shared by a hover and the open, and dropped when Festivals is left. */
const festivalCache = makeRecordCache((id: string) => loadFestivalForEdit(id))

/**
 * The Festivals row (task events/38, Part 1): each festival is one page for
 * many events. It works as the Listings dashboard's Guides row does.
 *
 * - **Header:** "N selected" (Delete), search, Select, Filter (Status),
 *   New festival.
 * - **Rows:** Duplicate, the cog and the bin; right-click holds Mass select,
 *   Duplicate and Delete.
 * - **Right:** the open festival, which saves itself (`festival-record.tsx`).
 */
export function FestivalsSection({ data, search, frame, onChanged }: EventsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const page = data.page
  const q = search.q ?? ""
  const status = search.status
  const sort = readOneOf(search.sort, FESTIVAL_SORT_COLUMNS) ?? "dates"
  const direction = search.direction ?? festivalSortDirection(sort)
  const toggleSort = useListSort<FestivalSortColumn>({ sort, direction }, festivalSortDirection)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [confirm, setConfirm] = React.useState<FestivalSummary[] | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm) ?? []
  const [run, busy] = useAsyncAction(getFestivalErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()

  const listKey = `${q}|${status ?? ""}|${sort}|${direction}|${page.page}|${page.pageSize}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const rows = page.festivals
  const ids = rows.map((festival) => festival.id)
  const openId = search.open
  useOpenFirstRow(ids, openId, listKey)
  const openRow = rows.find((festival) => festival.id === openId) ?? null
  const narrowed = Boolean(q.trim() || status)

  // A festival keeps its events' titles and statuses, and those change under Events.
  React.useEffect(() => () => festivalCache.forget(), [])

  const refresh = async () => {
    festivalCache.forget()
    await onChanged()
  }

  /** Next year's to start from: the same words and cover, a draft with no events. It opens on the right. */
  const duplicate = (festival: { id: string }) =>
    void run(async () => {
      const made = await copyFestival(festival.id)
      await refresh()
      setOpen(made.id)
    })

  const actionsFor = (festival: FestivalSummary): RowMenuItem[] => [
    { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(festival) },
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setConfirm([festival]) },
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
  const ticked = rows.filter((festival) => selection.selected.has(festival.id))
  const rightClicked = rightClick ? rows.find((festival) => festival.id === rightClick.id) : undefined

  const middle = (
    <div
      className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card"
      {...prefetchHandlers((id) => festivalCache.prefetch(id))}
    >
      <CrmListHeader
        tabs={<MiddleHeading icon={TentIcon} label="Festivals" />}
        end={<PanelReopenButton side="right" label="Show the festival" />}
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
        menuLabel="More for festivals"
        search={{
          name: "festival-search",
          label: "Search festivals by title or address",
          placeholder: "Search festivals",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        filter={
          <FilterPopover
            contentClassName="w-60"
            count={status ? 1 : 0}
            onClear={() => setListSearch({ status: undefined, page: undefined })}
            save={null}
          >
            <FilterRow id="festivals-status" label="Status">
              <Select
                value={status ?? "all"}
                onValueChange={(value) => setListSearch({ status: value === "all" ? undefined : value, page: undefined })}
              >
                <SelectTrigger id="festivals-status" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {[...FESTIVAL_STATUSES].reverse().map((each) => (
                    <SelectItem key={each} value={each}>
                      {FESTIVAL_STATUS_LABELS[each]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
          </FilterPopover>
        }
        primary={
          <NewFestivalDropdown
            onCreated={async (id) => {
              await refresh()
              setOpen(id)
            }}
          />
        }
      />
      <CrmTable<FestivalSortColumn>
        columns={[
          { key: "title", label: "Festival", column: "main", className: "min-w-40" },
          { key: "dates", label: "Dates", column: "meta" },
          { key: "events", label: "Events", column: "meta", className: "hidden md:hidden @lg:table-cell" },
          { key: "status", label: "Status", column: "meta", className: "hidden md:hidden @2xl:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        select={
          massSelect
            ? {
                noun: "festivals",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0 ? null : narrowed ? (
            <NoMatches words={q} noun="festivals" onClear={() => setListSearch({ q: undefined, status: undefined, page: undefined })} />
          ) : (
            "No festivals yet. A festival is one page for many events. Make one with New festival."
          )
        }
      >
        {rows.map((festival) => (
          <CrmTableRow
            key={festival.id}
            open={festival.id === openId}
            label={festival.title}
            tick={{
              shown: massSelect,
              ticked: selection.selected.has(festival.id),
              onToggle: () => selection.toggle(festival.id),
            }}
            onOpen={() => {
              setPressedId(festival.id)
              setOpen(festival.id)
            }}
            buttons={[
              { label: `Duplicate ${festival.title}`, icon: <CopyIcon className="size-4" />, onPress: () => duplicate(festival) },
            ]}
            onDelete={() => setConfirm([festival])}
            onRightClick={(x, y) => setRightClick({ id: festival.id, x, y })}
          >
            <MainCell
              lead={<RowThumbnail url={festival.coverImage} icon={TentIcon} />}
              name={festival.title}
              line={`${festival.featured ? "Featured · " : ""}/festivals/${festival.slug}`}
            >
              <PrefetchMark id={festival.id} />
            </MainCell>
            <TableCell column="mutedMeta">{festival.dates ?? "No dates yet"}</TableCell>
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @lg:table-cell">
              {festivalShownText(festival.shown, festival.events)}
            </TableCell>
            <TableCell column="meta" className="hidden md:hidden @2xl:table-cell">
              <Chip muted>{FESTIVAL_STATUS_LABELS[festival.status]}</Chip>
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
      label: "Festival",
      showLabel: "Show the festival",
      content: openId ? (
        <FestivalRecord
          key={openId}
          festivalId={openId}
          title={openRow?.title ?? "Festival"}
          read={festivalCache.get.bind(festivalCache)}
          actions={openRow ? actionsFor(openRow) : []}
          busy={busy}
          onSaved={() => {
            festivalCache.forget(openId)
            void onChanged()
          }}
        />
      ) : (
        <EmptyRecord
          title="Festival"
          icon={<TentIcon aria-hidden />}
          line={
            page.total
              ? "Click a festival to see it here."
              : narrowed
                ? NO_MATCH_LINE
                : "Make a festival with New festival to see it here."
          }
          hideLabel="Hide the festival"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={lastConfirm.length > 1 ? `Delete ${lastConfirm.length} festivals?` : "Delete this festival?"}
        description={lastConfirm.length ? festivalDeleteWords(lastConfirm) : null}
        confirmLabel={lastConfirm.length > 1 ? `Delete ${lastConfirm.length} festivals` : "Delete festival"}
        destructive
        loading={busy}
        onConfirm={() =>
          void run(async () => {
            if (!confirm) return
            const { done, kept } = await removeFestivals(confirm.map((festival) => festival.id))
            // The list is read again first: moving to another record at the
            // same moment would call that reading off and leave the row there.
            await refresh()
            // The open festival gone, the first row opens in its place.
            if (openId && done.includes(openId)) setOpen(undefined)
            selection.setSelected(new Set(kept))
            if (done.length === 0) {
              throw new Error("No festivals were deleted. They may already be gone, and the list has been read again.")
            }
            setConfirm(null)
          })
        }
      />
    ),
  })
}

/** New festival: a title, as a dropdown under its button. It starts as a draft and opens on the right. */
function NewFestivalDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  const [open, setOpen] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [run, saving] = useAsyncAction(getFestivalErrorMessage)
  const needed = useNeededBoxes({ "new-festival-title": title.trim() ? undefined : "Give the festival a title." })
  return (
    <NewRecordDropdown
      label="New festival"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create festival"
      busy={saving}
      onSubmit={() => {
        if (needed.refused()) return
        void run(async () => {
          const made = await saveNewFestival({ title: title.trim() })
          setTitle("")
          needed.startAgain()
          setOpen(false)
          await onCreated(made.id)
        })
      }}
      trigger={
        <DashboardToolbarButton type="button" aria-label="New festival">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New festival</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="new-festival-title" hint="It starts as a draft.">
            Title
          </FieldLabel>
          <CharacterCount value={title} max={MAX_FESTIVAL_TITLE} />
        </div>
        <Input
          id="new-festival-title"
          autoFocus
          value={title}
          maxLength={MAX_FESTIVAL_TITLE}
          disabled={saving}
          {...needed.mark("new-festival-title")}
          onChange={(event) => setTitle(event.target.value)}
        />
        <BoxProblem id="new-festival-title" words={needed.words("new-festival-title")} />
      </div>
    </NewRecordDropdown>
  )
}
