import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { BookmarkIcon, Loader2Icon, Trash2Icon } from "lucide-react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { programRows } from "@/components/fitness/dashboard/view-rows"
import { runBin } from "@/components/fitness/move-to-bin"
import { PickedMenu } from "@/components/fitness/picked-menu"
import { NameView } from "@/components/fitness/program/name-view"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { useRowPicks } from "@/components/fitness/row-picks"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import { MassSelectButton } from "@/components/shared/mass-select"
import { SearchToggle } from "@/components/shared/search-toggle"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { deleteHistoryView, saveHistoryView, type SavedView } from "@/lib/api/fitness/saved-views"
import {
  filterHistory,
  HISTORY_FILTER_MAX,
  HISTORY_GROUP_LABELS,
  historyFilterCount,
  NO_HISTORY_FILTERS,
  readHistoryFilters,
  type HistoryFilters,
} from "@/lib/fitness/history-filters"
import { reportFitnessError } from "@/lib/fitness/report-error"
import { showErrorToast } from "@/lib/toast/error-toast"

const choices = (values: Iterable<string>) =>
  [...new Set(values)].sort((a, b) => a.localeCompare(b)).map((value) => ({ value, label: value }))

/**
 * History's tools in the middle header, in the 3 panel design's order: "N
 * selected", search, Select, Filter and Views. Every change replaces the
 * address rather than adding to Back's list, and closes the open workout only
 * when the filters hide it. They stay when another tab is opened and come back
 * with this one (Tyler, 1 Jan 2027, pick 78).
 */
export function HistoryTools(props: ProgramViewProps) {
  const { page, search, go } = props
  const [act, busy] = useProgramAction()
  const picks = useRowPicks("workouts")
  const [filterOpen, setFilterOpen] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  if (page.viewData.view !== "history") return null
  const rows = programRows(props)
  const names = choices(rows.map((row) => row.name))
  const exercises = choices(rows.flatMap((row) => row.exerciseNames))
  const filters = readHistoryFilters(search)

  function change(patch: HistoryFilters) {
    const stillShown = search.open && filterHistory(rows, { ...filters, ...patch }).some((row) => row.id === search.open)
    go({ ...patch, open: stillShown ? search.open : undefined }, { replace: true })
  }

  function openView(view: SavedView) {
    const missing: string[] = []
    const next: HistoryFilters = { ...view.filters }
    for (const [key, known] of [["name", names], ["exercise", exercises]] as const) {
      if (!next[key] || known.some(({ value }) => value === next[key])) continue
      missing.push(`${next[key]} isn't in this program's History any more`)
      delete next[key]
    }
    change({ ...NO_HISTORY_FILTERS, ...next })
    if (missing.length) showErrorToast(`${missing.join(". ")}, so "${view.name}" opened without it.`)
  }

  return (
    <>
      {picks.on ? (
        <PickedMenu picks={picks} onDelete={(ids) => runBin("bin", "workout", ids)} />
      ) : null}
      <SearchToggle
        name="workout-search"
        label="Search workouts"
        placeholder="Search workouts"
        value={search.q ?? ""}
        // The address keeps at most HISTORY_FILTER_MAX characters, so the box stops there too.
        onChange={(value) => change({ q: value.trim() ? value.slice(0, HISTORY_FILTER_MAX) : undefined })}
      />
      {page.program.mine ? <MassSelectButton on={picks.on} onToggle={() => picks.setOn(!picks.on)} /> : null}
      <FilterPopover
        count={historyFilterCount(filters)}
        open={filterOpen}
        onOpenChange={setFilterOpen}
        onClear={() => change({ name: undefined, status: undefined, exercise: undefined, coach: undefined })}
        save={
          <Button
            type="button"
            onClick={() => {
              setFilterOpen(false)
              setSaving(true)
            }}
          >
            Save as view
          </Button>
        }
      >
        <FilterChoice id="history-name" label="Workout" all="Every workout" value={filters.name} options={names} onPick={(name) => change({ name })} />
        <FilterChoice
          id="history-status"
          label="Status"
          all="Any"
          value={filters.status}
          options={[
            { value: "finished", label: "Finished" },
            { value: "unfinished", label: "Unfinished" },
          ]}
          onPick={(status) => change({ status })}
        />
        <FilterChoice id="history-exercise" label="Exercise" all="Any" value={filters.exercise} options={exercises} onPick={(exercise) => change({ exercise })} />
        <FilterChoice
          id="history-coach"
          label="Coach"
          all="Any"
          value={filters.coach}
          options={[{ value: "note", label: page.program.mine ? "With a coach's note" : "With a note of mine" }]}
          onPick={(coach) => change({ coach })}
        />
        <FilterChoice
          id="history-group"
          label="Group"
          all={HISTORY_GROUP_LABELS.week}
          value={filters.group === "week" ? undefined : filters.group}
          options={(["month", "none"] as const).map((group) => ({ value: group, label: HISTORY_GROUP_LABELS[group] }))}
          onPick={(group) => change({ group })}
        />
      </FilterPopover>
      <ViewsMenu views={page.viewData.views} onOpen={openView} />
      {saving ? (
        <ViewDropdown
          label="Save as view"
          onClose={() => setSaving(false)}
          view={(dropdown) => (
            <NameView
              {...dropdown}
              title="Save as view"
              label="Name"
              placeholder="Unfinished leg days"
              maxLength={60}
              submitLabel="Create view"
              busy={busy}
              onSave={(name) => act(() => saveHistoryView({ programId: page.program.id, name, filters }))}
            >
              <p className="text-sm text-muted-foreground">It shows: {describeView(filters)}. Only you see your views.</p>
            </NameView>
          )}
        />
      ) : null}
    </>
  )
}

/** "Chest day · Unfinished · Bench press", so a view says what it shows before it is opened. */
function describeView(filters: HistoryFilters) {
  const parts = [
    filters.q && `"${filters.q}"`,
    filters.name,
    filters.status && (filters.status === "finished" ? "Finished" : "Unfinished"),
    filters.exercise,
    filters.coach && "With a coach's note",
    filters.group && `Group: ${HISTORY_GROUP_LABELS[filters.group]}`,
  ]
  return parts.filter(Boolean).join(" · ") || "Every workout"
}

/** The Views button: the person's own saved filters on this program, each opened in one click. */
function ViewsMenu({ views, onOpen }: { views: SavedView[]; onOpen: (view: SavedView) => void }) {
  const router = useRouter()
  const [deleting, setDeleting] = React.useState<string | null>(null)

  async function remove(view: SavedView) {
    setDeleting(view.id)
    try {
      await deleteHistoryView(view.id)
      await router.invalidate()
    } catch (error) {
      reportFitnessError(error)
    } finally {
      setDeleting(null)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <DashboardToolbarButton type="button" variant="ghost" aria-label={views.length ? `Views, ${views.length} saved` : "Views"}>
          <BookmarkIcon className="size-4" />
          <span className="@max-4xl:sr-only">Views</span>
          {views.length ? <span className="text-muted-foreground">{views.length}</span> : null}
        </DashboardToolbarButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>My views</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {views.length === 0 ? (
          <p className="px-2 py-2 text-sm text-muted-foreground">
            None yet. Search or pick filters, then click Save as view in Filter.
          </p>
        ) : (
          views.map((view) => (
            <div key={view.id} className="flex items-center gap-1">
              <DropdownMenuItem className="flex min-w-0 flex-1" onSelect={() => onOpen(view)}>
                <span className="grid min-w-0 flex-1">
                  <span className="truncate">{view.name}</span>
                  <span className="truncate text-xs text-muted-foreground">{describeView(view.filters)}</span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="shrink-0 self-stretch text-muted-foreground"
                aria-label={`Delete ${view.name}`}
                onSelect={(event) => {
                  // The menu stays open, so a second view can go too.
                  event.preventDefault()
                  void remove(view)
                }}
              >
                {deleting === view.id ? <Loader2Icon className="animate-spin" aria-hidden /> : <Trash2Icon aria-hidden />}
              </DropdownMenuItem>
            </div>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
