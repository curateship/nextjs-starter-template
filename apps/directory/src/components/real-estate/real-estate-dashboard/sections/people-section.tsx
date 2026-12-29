import * as React from "react"
import { Building2Icon, Trash2Icon, type LucideIcon } from "lucide-react"
import { useNavigate } from "@tanstack/react-router"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { ListPager, NO_MATCH_LINE, NoMatches, useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import { PropertyButton, PropertyText } from "@/components/directory/property-rows"
import { WrappedTitle } from "@/components/directory/wrapped-title"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { getRealEstateErrorMessage } from "@/lib/api/real-estate/real-estate"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import type { RealEstateSearch } from "@/lib/real-estate/real-estate-dashboard-search"

/** What every one of the three rows shows of a person. */
export type PersonRow = { id: string; name: string; email: string }

/** What a row's own parts are handed to change things with. */
export type PeopleTools = {
  busy: boolean
  /** Runs a change, shows what went wrong in the row's own words, and says whether it worked. */
  run: (work: () => Promise<unknown>) => Promise<boolean>
  /** Unticks every row, after a change to the ticked ones. */
  clearTicks: () => void
  /** Asks before deleting these. */
  askDelete: (ids: string[]) => void
}

/**
 * The three rows of people on the Real estate dashboard (task real-estate/01,
 * Parts 32, 36 and 37): Enquiries, Viewings and Rental applications. Each is
 * the Jobs dashboard's Applications row with its own columns, Filter and
 * record, so the header, the table, the pager, the right-click menu and the
 * question before a delete are written here once.
 *
 * - **Header:** "N selected" (the row's own lines, then Delete), search,
 *   Select and Filter. A row nobody deletes from (Viewings) has no Select.
 * - **Right:** the record open, drawn by the row.
 */
export function PeopleSection<Row extends PersonRow>({
  frame,
  search,
  onChanged,
  rows,
  page,
  property,
  icon,
  label,
  noun,
  recordLabel,
  searchLabel,
  empty,
  emptyRecord,
  narrowedWords,
  columns,
  cells,
  filter,
  filterCount,
  clearedFilter,
  bulk,
  remove,
  record,
  windows,
}: {
  frame: CrmFrame
  search: RealEstateSearch
  onChanged: () => Promise<unknown>
  rows: Row[]
  page: { page: number; pageSize: number; total: number }
  /** The property the list is narrowed to, by name. Null when it is not, or the property is gone. */
  property: { id: string; title: string } | null
  icon: LucideIcon
  /** "Enquiries". */
  label: string
  /** "enquiries", for "No enquiries match". */
  noun: string
  /** "Enquiry", the right panel's name. */
  recordLabel: string
  searchLabel: string
  /** The table's line with nobody in it and nothing narrowing it. */
  empty: string
  /** The right panel's line then. */
  emptyRecord: string
  /** "Only people who asked about …", in the Filter while the list is one property's. */
  narrowedWords: (title: string) => string
  columns: { key: string; label: string; className: string }[]
  /** The cells after the person's own. */
  cells: (row: Row) => React.ReactNode
  /** The Filter's own lines. */
  filter: React.ReactNode
  /** How many of those lines are narrowing the list. */
  filterCount: number
  /** What clearing them leaves the address with. */
  clearedFilter: Partial<RealEstateSearch>
  /** The lines above Delete in the "N selected" menu. */
  bulk?: (ticked: string[], close: () => void, tools: PeopleTools) => React.ReactNode
  /** How records are deleted, with the words that ask first. Left out, nothing here is deleted. */
  remove?: { run: (ids: string[]) => Promise<unknown>; one: string; many: string; description: (count: number) => string }
  record: (row: Row, tools: PeopleTools) => React.ReactNode
  /** The row's own windows, such as "Not going ahead". */
  windows?: (tools: PeopleTools) => React.ReactNode
}) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  /** What a delete was asked about, with the person's name when it is one. */
  const [confirm, setConfirm] = React.useState<{ ids: string[]; name?: string } | null>(null)
  // Kept while the window fades out, so its title never loses the name first.
  const asked = useLastValue(confirm)
  const [run, busy] = useAsyncAction(getRealEstateErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()

  const narrowing = filterCount + (search.property ? 1 : 0)
  const listKey = `${q}|${search.stage ?? ""}|${search.when ?? ""}|${search.property ?? ""}|${page.page}|${page.pageSize}`
  useClearSelectionOnListChange(selection.setSelected, listKey)
  const ids = rows.map((row) => row.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openRow = rows.find((row) => row.id === openId) ?? null
  const ticked = [...selection.selected]
  const rightClicked = rightClick ? rows.find((row) => row.id === rightClick.id) : undefined
  const askDelete = (list: string[]) =>
    setConfirm({ ids: list, name: list.length === 1 ? rows.find((row) => row.id === list[0])?.name : undefined })
  const tools: PeopleTools = { busy, run, clearTicks: selection.clear, askDelete }
  const cleared = { ...clearedFilter, property: undefined, page: undefined }

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const lowerLabel = recordLabel.toLowerCase()
  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={icon} label={label} />}
        end={<PanelReopenButton side="right" label={`Show the ${lowerLabel}`} />}
        selected={
          remove && massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <>
                  {bulk ? (
                    <>
                      {bulk(ticked, menu.close, tools)}
                      <SelectedMenuSeparator />
                    </>
                  ) : null}
                  <SelectedMenuRow
                    className="text-destructive"
                    onClick={() => {
                      menu.close()
                      askDelete(ticked)
                    }}
                  >
                    <Trash2Icon className="size-4" />
                    Delete
                  </SelectedMenuRow>
                </>
              )}
            />
          ) : null
        }
        menuLabel={`More for ${noun}`}
        search={{
          name: `${noun.replaceAll(" ", "-")}-search`,
          label: searchLabel,
          placeholder: `Search ${noun}`,
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
        }}
        massSelect={remove ? { on: massSelect, onToggle: () => toggleMassSelect() } : null}
        filter={
          <FilterPopover contentClassName="w-60" count={narrowing} onClear={() => setListSearch(cleared)} save={null}>
            {filter}
            {search.property ? (
              <p className="text-sm text-muted-foreground">{narrowedWords(property?.title ?? "a property that is gone")}</p>
            ) : null}
          </FilterPopover>
        }
        primary={null}
      />
      <CrmTable<string>
        columns={[
          { key: "person", label: "Person", column: "main", className: "w-auto min-w-40", sortable: false },
          ...columns.map((column) => ({ ...column, column: "meta" as const, sortable: false as const })),
        ]}
        sort="person"
        direction="asc"
        onSort={() => undefined}
        select={
          remove && massSelect
            ? {
                noun,
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0 ? null : q.trim() || narrowing ? (
            <NoMatches words={q} noun={noun} onClear={() => setListSearch({ ...cleared, q: undefined })} />
          ) : (
            empty
          )
        }
      >
        {rows.map((row) => (
          <CrmTableRow
            key={row.id}
            open={row.id === openId}
            label={row.name}
            tick={
              remove
                ? { shown: massSelect, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }
                : null
            }
            onOpen={() => {
              setPressedId(row.id)
              setOpen(row.id)
            }}
            onDelete={remove ? () => askDelete([row.id]) : undefined}
            onRightClick={remove ? (x, y) => setRightClick({ id: row.id, x, y }) : undefined}
          >
            <MainCell avatar={{ name: row.name, email: row.email }} name={row.name} line={row.email} />
            {cells(row)}
          </CrmTableRow>
        ))}
      </CrmTable>
      <ListPager page={page.page} pageSize={page.pageSize} total={page.total} />
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={[
            {
              label: "Delete",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: () => askDelete([rightClicked.id]),
            },
          ]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  const askedCount = asked?.ids.length ?? 1
  return frame({
    ids,
    showMiddleFor: listKey,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: recordLabel,
      showLabel: `Show the ${lowerLabel}`,
      content: openRow ? (
        <React.Fragment key={openRow.id}>{record(openRow, tools)}</React.Fragment>
      ) : (
        <EmptyRecord
          title={recordLabel}
          icon={React.createElement(icon, { "aria-hidden": true })}
          line={q.trim() || narrowing ? NO_MATCH_LINE : emptyRecord}
          hideLabel={`Hide the ${lowerLabel}`}
        />
      ),
    },
    windows: (
      <>
        {windows?.(tools)}
        {remove ? (
          <ConfirmDialog
            open={confirm !== null}
            onOpenChange={(open) => {
              if (!open) setConfirm(null)
            }}
            title={
              <WrappedTitle>
                {askedCount > 1
                  ? `Delete ${askedCount} ${remove.many}?`
                  : asked?.name
                    ? `Delete the ${remove.one} from ${asked.name}?`
                    : `Delete this ${remove.one}?`}
              </WrappedTitle>
            }
            description={remove.description(askedCount)}
            confirmLabel={askedCount > 1 ? `Delete ${askedCount} ${remove.many}` : `Delete ${remove.one}`}
            destructive
            loading={busy}
            onConfirm={() =>
              void run(async () => {
                if (!confirm) return
                await remove.run(confirm.ids)
                if (openId && confirm.ids.includes(openId)) setOpen(undefined)
                selection.clear()
                setConfirm(null)
                await onChanged()
              })
            }
          />
        ) : null}
      </>
    ),
  })
}

/** The line that opens the property a person asked about, on the tab it is on. */
export function PersonPropertyButton({ id, title, ended }: { id: string; title: string; ended: boolean }) {
  const navigate = useNavigate()
  return (
    <PropertyButton
      icon={<Building2Icon />}
      label="Property"
      value={<PropertyText>{title}</PropertyText>}
      onClick={() => void navigate({ to: "/admin/real-estate", search: { tab: ended ? "ended" : undefined, open: id } })}
    />
  )
}
