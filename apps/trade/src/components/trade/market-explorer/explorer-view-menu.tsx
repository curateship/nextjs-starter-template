import * as React from "react"
import { DndContext, closestCenter, type DragEndEvent } from "@dnd-kit/core"
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { ChevronDownIcon, GripVerticalIcon } from "lucide-react"

import {
  DRAG_HANDLE_CLASS,
  reorderByDrag,
  useNavSensors,
  useSortableRow,
} from "@/components/settings/nav-editor-shared"
import { DropdownNameView } from "@/components/trade/dropdown-name-view"
import {
  DropdownView,
  DropdownViews,
  DropdownViewsContent,
} from "@/components/trade/dropdown-view"
import { OptionCard } from "@/components/trade/option-card"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { ExplorerVenue } from "@/lib/api/trade/market-explorer"
import {
  DEFAULT_EXPLORER_VIEW,
  EXPLORER_COLUMNS,
  EXPLORER_LABELS,
  type ExplorerColumn,
  type ExplorerPrefs,
  type ExplorerView,
} from "@/lib/trade/market-explorer"
import { WARNING } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"

import { Amount, Choice } from "./explorer-fields"

const MOST_VIEWS = 20

/** What the page says about its exchanges, for the Status card. */
export type ExplorerStatusShown = {
  /** "11 exchanges", beside the card's name. */
  summary: string
  /** An exchange failed or a wallet did not answer. */
  attention: boolean
  content: React.ReactNode
}

/**
 * The View button: feed status, the saved views, the layout and the columns,
 * each in a card that folds. Naming a view happens in here too, under a back
 * arrow (Tyler, 30 Dec 2026).
 */
export function ExplorerViewMenu({
  prefs,
  change,
  venues,
  status,
}: {
  prefs: ExplorerPrefs
  change: (prefs: ExplorerPrefs) => void
  venues: readonly ExplorerVenue[]
  status?: ExplorerStatusShown
}) {
  const [open, setOpen] = React.useState(false)
  const [naming, setNaming] = React.useState<"create" | "rename" | null>(null)
  const [deleting, setDeleting] = React.useState(false)
  /** The button the name was opened from, which gets the keyboard back. */
  const [cameFrom, setCameFrom] = React.useState<"create" | "rename" | null>(
    null
  )
  const view = prefs.current
  const active = prefs.views.find((one) => one.id === prefs.activeView)
  const update = (patch: Partial<ExplorerView>) => {
    const next = { ...view, ...patch }
    change({
      ...prefs,
      current: next,
      views: prefs.views.map((one) =>
        one.id === prefs.activeView ? { ...one, view: next } : one
      ),
    })
  }
  const leaveNaming = () => {
    setCameFrom(naming)
    setNaming(null)
  }

  return (
    <>
      <DropdownViews
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) return
          setNaming(null)
          setCameFrom(null)
        }}
      >
        <PopoverTrigger asChild>
          <Button variant="outline">
            View
            {status?.attention ? (
              <>
                <span
                  aria-hidden
                  className={cn("size-1.5 rounded-full bg-current", WARNING)}
                />
                <span className="sr-only">, status needs attention</span>
              </>
            ) : null}
            <ChevronDownIcon />
          </Button>
        </PopoverTrigger>
        <DropdownViewsContent align="end" aria-label="View">
          {naming ? (
            <NameView
              key={naming}
              kind={naming}
              prefs={prefs}
              change={change}
              onLeave={leaveNaming}
            />
          ) : (
            <DropdownView
              title="View"
              back={false}
              onLeave={() => setOpen(false)}
            >
              {status ? (
                <OptionCard
                  id="discovery-status"
                  title="Status"
                  summary={
                    status.attention ? (
                      <span className={WARNING}>Needs attention</span>
                    ) : (
                      status.summary
                    )
                  }
                >
                  {status.content}
                </OptionCard>
              ) : null}
              <OptionCard
                id="discovery-saved-views"
                title="Saved views"
                summary={active?.name ?? "All markets"}
              >
                <Select
                  value={prefs.activeView}
                  onValueChange={(id) =>
                    change({
                      ...prefs,
                      activeView: id,
                      current:
                        id === "all"
                          ? { ...DEFAULT_EXPLORER_VIEW }
                          : prefs.views.find((one) => one.id === id)!.view,
                    })
                  }
                >
                  <SelectTrigger aria-label="Saved view" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All markets</SelectItem>
                    {prefs.views.map((one) => (
                      <SelectItem key={one.id} value={one.id}>
                        {one.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    autoFocus={cameFrom === "create"}
                    onClick={() => setNaming("create")}
                  >
                    Save view
                  </Button>
                  {active ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        autoFocus={cameFrom === "rename"}
                        onClick={() => setNaming("rename")}
                      >
                        Rename view
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => setDeleting(true)}
                      >
                        Delete view
                      </Button>
                    </>
                  ) : null}
                </div>
              </OptionCard>
              <OptionCard
                id="discovery-layout"
                title="Layout"
                summary={view.layout === "map" ? "Map" : "Table"}
              >
                <Layout view={view} update={update} />
              </OptionCard>
              <OptionCard
                id="discovery-columns"
                title="Columns"
                summary={`${view.columns.length} shown`}
                defaultOpen={false}
              >
                <Columns view={view} update={update} venues={venues} />
              </OptionCard>
            </DropdownView>
          )}
        </DropdownViewsContent>
      </DropdownViews>
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete view"
        description={`Delete ${active?.name ?? "this view"}? Your current filters stay on screen.`}
        confirmLabel="Delete view"
        onConfirm={() => {
          change({
            ...prefs,
            activeView: "all",
            views: prefs.views.filter((one) => one.id !== prefs.activeView),
          })
          setDeleting(false)
        }}
      />
    </>
  )
}

function NameView({
  kind,
  prefs,
  change,
  onLeave,
}: {
  kind: "create" | "rename"
  prefs: ExplorerPrefs
  change: (prefs: ExplorerPrefs) => void
  onLeave: () => void
}) {
  const active = prefs.views.find((one) => one.id === prefs.activeView)

  function save(name: string): string | null {
    if (!name) return "Type a name for the view."
    const taken = prefs.views.some(
      (one) =>
        one.name.toLowerCase() === name.toLowerCase() &&
        (kind === "create" || one.id !== prefs.activeView)
    )
    if (taken) return "You already have a view with that name."
    if (kind === "create") {
      if (prefs.views.length >= MOST_VIEWS)
        return "You can save up to 20 views. Delete a view before adding another."
      const id = crypto.randomUUID()
      change({
        ...prefs,
        activeView: id,
        views: [...prefs.views, { id, name, view: prefs.current }],
      })
    } else {
      change({
        ...prefs,
        views: prefs.views.map((one) =>
          one.id === prefs.activeView ? { ...one, name } : one
        ),
      })
    }
    onLeave()
    return null
  }

  return (
    <DropdownNameView
      title={kind === "rename" ? "Rename view" : "Save view"}
      label="View name"
      submitLabel={kind === "rename" ? "Save changes" : "Create view"}
      opened={kind === "rename" ? active?.name : undefined}
      onSave={save}
      onLeave={onLeave}
    />
  )
}

function Layout({
  view,
  update,
}: {
  view: ExplorerView
  update: (patch: Partial<ExplorerView>) => void
}) {
  const groupId = React.useId()
  return (
    <>
      <Tabs
        value={view.layout}
        onValueChange={(layout) =>
          update({ layout: layout as ExplorerView["layout"] })
        }
      >
        <TabsList>
          <TabsTrigger value="table">Table</TabsTrigger>
          <TabsTrigger value="map">Map</TabsTrigger>
        </TabsList>
      </Tabs>
      {view.layout === "map" && (
        <Choice
          label="Map move window"
          value={view.mapWindow}
          options={[
            ["5s", "5 seconds"],
            ["1m", "1 minute"],
            ["5m", "5 minutes"],
            ["24h", "24 hours"],
          ]}
          onChange={(mapWindow) =>
            update({ mapWindow: mapWindow as ExplorerView["mapWindow"] })
          }
        />
      )}
      <label className="flex items-center gap-2 text-sm">
        <Switch
          checked={view.liveSort}
          onCheckedChange={(liveSort) => update({ liveSort })}
        />
        Live sort
      </label>
      <div className="flex items-center gap-2 text-sm">
        <Switch
          id={groupId}
          checked={view.groupByCoin}
          onCheckedChange={(groupByCoin) => update({ groupByCoin })}
        />
        <FieldLabel
          htmlFor={groupId}
          className="[&_label]:font-normal"
          hint="Puts the same coin on every exchange in one row. The gap compares prices per coin, after contract multipliers."
        >
          Group by coin
        </FieldLabel>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Switch
          checked={view.arrivals}
          onCheckedChange={(arrivals) => update({ arrivals })}
        />
        Watch arrivals
      </label>
      {view.arrivals && (
        <>
          <p className="text-xs text-muted-foreground">
            Only while this page is open.
          </p>
          <Amount
            label="Notify when pace crosses N×"
            value={view.alertPace}
            onChange={(alertPace) => update({ alertPace })}
          />
        </>
      )}
    </>
  )
}

/**
 * The columns in the order the table draws them, dragged by their handle, then
 * the ones that are off. Open interest is left out when no chosen exchange
 * gives it, and then keeps its place in the saved order.
 */
function Columns({
  view,
  update,
  venues,
}: {
  view: ExplorerView
  update: (patch: Partial<ExplorerView>) => void
  venues: readonly ExplorerVenue[]
}) {
  const sensors = useNavSensors()
  const offered = (column: ExplorerColumn) =>
    column !== "openInterestUsd" ||
    venues.some((venue) => venue.catalog?.picker.openInterest)
  const shown = view.columns.filter(offered)
  const off = EXPLORER_COLUMNS.filter(
    (column) => offered(column) && !view.columns.includes(column)
  )

  const toggle = (column: ExplorerColumn, on: boolean) => {
    const columns = on
      ? [...view.columns, column]
      : view.columns.filter((one) => one !== column)
    const sort = view.sort === column && !on ? "volume24hUsd" : view.sort
    if (sort === "volume24hUsd" && !columns.includes(sort)) columns.push(sort)
    update({ columns, sort })
  }
  const reorder = (event: DragEndEvent) => {
    const next = reorderByDrag(shown, shown, event)
    if (!next) return
    let at = 0
    update({
      columns: view.columns.map((one) => (offered(one) ? next[at++] : one)),
    })
  }

  return (
    <div className="grid gap-1">
      <p className="text-xs text-muted-foreground">
        Exchange and Market always show.
      </p>
      <DndContext
        id="discovery-columns"
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={reorder}
      >
        <SortableContext items={shown} strategy={verticalListSortingStrategy}>
          {shown.map((column) => (
            <ShownColumn
              key={column}
              column={column}
              onHide={() => toggle(column, false)}
            />
          ))}
        </SortableContext>
      </DndContext>
      {off.map((column) => (
        <label
          key={column}
          className="ml-8 flex h-8 items-center gap-2 text-sm"
        >
          <Checkbox
            checked={false}
            onCheckedChange={() => toggle(column, true)}
          />
          {EXPLORER_LABELS[column]}
        </label>
      ))}
    </div>
  )
}

function ShownColumn({
  column,
  onHide,
}: {
  column: ExplorerColumn
  onHide: () => void
}) {
  const { attributes, listeners, setNodeRef, style } = useSortableRow(
    column,
    true
  )
  return (
    <div ref={setNodeRef} style={style} className="flex h-8 items-center">
      <button
        type="button"
        {...attributes}
        {...listeners}
        className={DRAG_HANDLE_CLASS}
        aria-label={`Move ${EXPLORER_LABELS[column]}`}
      >
        <GripVerticalIcon className="size-4" />
      </button>
      <label className="flex flex-1 items-center gap-2 text-sm">
        <Checkbox checked onCheckedChange={onHide} />
        {EXPLORER_LABELS[column]}
      </label>
    </div>
  )
}
