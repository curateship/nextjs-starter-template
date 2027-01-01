import * as React from "react"
import { EyeIcon, EyeOffIcon, LightbulbIcon, Loader2Icon } from "lucide-react"

import { ActionsMenu } from "@/components/fitness/actions-menu"
import { useBoardLayout } from "@/components/fitness/board/board-layout"
import { useRowPicks } from "@/components/fitness/row-picks"
import { useLibrary } from "@/components/fitness/board/board-data"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { NumberLine } from "@/components/fitness/number-box"
import { dateThisWeek } from "@/components/fitness/program/day-groups"
import { restOptions } from "@/components/fitness/program/plan-rows"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { IconButton } from "@/components/fitness/icon-button"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import { MassSelectButton, SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import { SavedViewsControls, SaveViewDialog, type SavedViewsScreen } from "@/components/shared/saved-views"
import { SearchToggle } from "@/components/shared/search-toggle"
import { Button } from "@/components/ui/button"
import { changeBoard } from "@/lib/api/fitness/programs"
import {
  BOARD_FIND_MAX,
  boardFilterCount,
  boardFilterWords,
  holdsIn,
  NO_BOARD_FILTERS,
  readBoardFilters,
  SETS_CHOICES,
  SETS_LABELS,
  type BoardFilters,
} from "@/lib/fitness/board"
import { WEEK_MONDAY_FIRST, WEEKDAY_NAMES } from "@/lib/fitness/dates"
import { BODY_PART_LABELS, BODY_PARTS, bodyPartOf } from "@/lib/fitness/exercise-catalog"
import { BOARD_VIEW_KIND } from "@/lib/fitness/program-search"
import { savedViewScreen } from "@/lib/saved-views"

const kept = (filters: Record<string, unknown>) => ({ ...readBoardFilters(filters) })

/** The Board's and the List's own buttons, in the 3 panel design's order: "N selected", search, Select, the light bulb, Filter and Views. */
export function BoardTools(props: ProgramViewProps) {
  const { page, search, go } = props
  const picks = useRowPicks("exercises")
  const layout = useBoardLayout(page.program.id)
  const library = useLibrary(page)
  const [filterOpen, setFilterOpen] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const views = page.viewData.view === "board" || page.viewData.view === "list" ? page.viewData.views : []
  const filters = readBoardFilters(search)
  const change = (next: Partial<BoardFilters>) => go(next, { replace: true })
  const onWeek = new Set([...page.week.flatMap((day) => day.exercises), ...page.ideas].map((row) => bodyPartOf(library.get(row.exerciseId)?.muscles ?? [])))
  const screen: SavedViewsScreen = {
    screen: savedViewScreen(BOARD_VIEW_KIND, page.program.id),
    describe: (values) => boardFilterWords(readBoardFilters(values)),
    kept,
  }
  const openView = React.useCallback(
    (view: { filters: Record<string, unknown> }) => go({ ...NO_BOARD_FILTERS, ...readBoardFilters(view.filters) }, { replace: true }),
    [go]
  )
  return (
    <>
      {picks.on && picks.ids.size ? <PickedMenu {...props} /> : null}
      <SearchToggle
        name="board-search"
        label="Search exercises"
        placeholder="Search exercises"
        value={search.find ?? ""}
        onChange={(value) => change({ find: value.trim() ? value.slice(0, BOARD_FIND_MAX) : undefined })}
      />
      {page.program.archived ? null : <MassSelectButton on={picks.on} onToggle={() => picks.setOn(!picks.on)} />}
      {search.view === "board" ? (
        <IconButton
          label={layout.ideasHidden ? "Show Ideas" : "Hide Ideas"}
          aria-pressed={!layout.ideasHidden}
          onClick={() => layout.setIdeasHidden(!layout.ideasHidden)}
        >
          <LightbulbIcon className={layout.ideasHidden ? "text-muted-foreground" : "fill-amber-300/60 dark:fill-amber-300/40"} />
        </IconButton>
      ) : null}
      <FilterPopover
        count={boardFilterCount(filters)}
        open={filterOpen}
        onOpenChange={setFilterOpen}
        onClear={() => change({ part: undefined, sets: undefined })}
        save={
          boardFilterCount(filters) || filters.find ? (
            <Button
              type="button"
              onClick={() => {
                setFilterOpen(false)
                setSaving(true)
              }}
            >
              Save as view
            </Button>
          ) : null
        }
      >
        <FilterChoice
          id="board-filter-part"
          label="Body part"
          all="Every body part"
          value={filters.part}
          options={BODY_PARTS.filter((part) => onWeek.has(part) || part === filters.part).map((part) => ({ value: part, label: BODY_PART_LABELS[part] }))}
          onPick={(part) => change({ part })}
        />
        <FilterChoice
          id="board-filter-sets"
          label="Sets"
          all="All of them"
          value={filters.sets}
          options={SETS_CHOICES.map((value) => ({ value, label: SETS_LABELS[value] }))}
          onPick={(sets) => change({ sets })}
        />
      </FilterPopover>
      <SavedViewsControls
        here={screen}
        views={views}
        filters={filters}
        saveButton={false}
        buttonVariant="ghost"
        onOpen={openView}
        onClose={() => go(NO_BOARD_FILTERS, { replace: true })}
      />
      <SaveViewDialog open={saving} here={screen} filters={filters} onClose={() => setSaving(false)} />
    </>
  )
}

/** "3 selected": the ticked exercises changed, moved or removed together (Tyler, 1 Jan 2027, pick 42). */
function PickedMenu({ page }: ProgramViewProps) {
  const picks = useRowPicks("exercises")
  const library = useLibrary(page)
  const [act, busy] = useProgramAction()
  const rows = page.week.flatMap((day) => day.exercises).filter((row) => picks.ids.has(row.id))
  const ids = rows.map((row) => row.id)
  const timed = holdsIn(rows.map((row) => library.get(row.exerciseId)))
  const [sets, setSets] = React.useState(3)
  const [reps, setReps] = React.useState(8)
  if (ids.length === 0) return null
  const change = (values: { sets?: number; reps?: number; restSeconds?: number }, close: () => void) => {
    close()
    void act(() => changeBoard({ action: "change", ids, change: values }))
  }
  const words = ids.length === 1 ? "1 exercise" : `${ids.length} exercises`
  const save = (onClick: () => void) => (
    <Button type="button" size="sm" className="justify-self-end" disabled={busy} onClick={onClick}>
      {busy ? <Loader2Icon className="animate-spin" /> : null}
      Change {words}
    </Button>
  )
  return (
    <SelectedMenu
      count={ids.length}
      busy={busy}
      onClear={picks.clear}
      main={({ step }) => (
        <>
          <SelectedMenuRow page="sets" onClick={() => step("sets")}>Sets</SelectedMenuRow>
          <SelectedMenuRow page="reps" onClick={() => step("reps")}>Reps</SelectedMenuRow>
          <SelectedMenuRow page="rest" onClick={() => step("rest")}>Rest</SelectedMenuRow>
          <SelectedMenuRow page="move" onClick={() => step("move")}>Move to a day</SelectedMenuRow>
          <SelectedMenuRow
            onClick={() => void act(() => changeBoard({ action: "toIdeas", ids })).then((done) => done && picks.clear())}
          >
            Move to Ideas
          </SelectedMenuRow>
          <SelectedMenuSeparator />
          <SelectedMenuRow page="remove" className="text-destructive hover:text-destructive" onClick={() => step("remove")}>Remove</SelectedMenuRow>
        </>
      )}
      pages={{
        sets: {
          title: "Sets",
          content: ({ close }) => (
            <div className="grid gap-3 p-2">
              <NumberLine id="picked-sets" label="Sets" value={sets} min={1} max={20} onCommit={setSets} />
              {save(() => change({ sets }, close))}
            </div>
          ),
        },
        reps: {
          title: "Reps",
          content: ({ close }) => (
            <div className="grid gap-3 p-2">
              <NumberLine id="picked-reps" label="Reps" value={reps} min={1} max={100} onCommit={setReps} />
              {timed ? (
                <p className="text-[13px] text-muted-foreground">
                  {timed === ids.length ? "These are" : timed === 1 ? "1 of them is" : `${timed} of them are`} held for seconds, so{" "}
                  {timed === 1 ? "it keeps its" : "they keep their"} own time.
                </p>
              ) : null}
              {save(() => change({ reps }, close))}
            </div>
          ),
        },
        rest: {
          title: "Rest",
          content: ({ close }) =>
            restOptions().map((option) => (
              <SelectedMenuRow key={option.value} onClick={() => change({ restSeconds: Number(option.value) }, close)}>
                {option.label}
              </SelectedMenuRow>
            )),
        },
        move: {
          title: "Move to a day",
          content: ({ close }) =>
            WEEK_MONDAY_FIRST.map((weekday) => (
              <SelectedMenuRow
                key={weekday}
                onClick={() => {
                  close()
                  void act(() => changeBoard({ action: "move", ids, weekday }))
                }}
              >
                {WEEKDAY_NAMES[weekday]}
                <span className="ml-auto truncate text-xs text-muted-foreground">
                  {page.week.find((day) => day.weekday === weekday)?.name ?? "Rest day"}
                </span>
              </SelectedMenuRow>
            )),
        },
        remove: {
          title: `Remove ${words}?`,
          content: ({ close }) => (
            <div className="grid gap-3 p-2">
              <p className="text-sm text-muted-foreground">They come off their days. Sets you already logged stay in History.</p>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="justify-self-end"
                disabled={busy}
                onClick={() => {
                  close()
                  void act(() => changeBoard({ action: "remove", ids })).then((done) => done && picks.clear())
                }}
              >
                Remove {words}
              </Button>
            </div>
          ),
        },
      }}
    />
  )
}

/** The header's ⋮ on the Board and List, where each day has its own: what the whole Board shows. */
export function BoardMenu({ page }: ProgramViewProps) {
  const layout = useBoardLayout(page.program.id)
  const past = WEEK_MONDAY_FIRST.filter((weekday) => dateThisWeek(page.today, weekday) < page.today).length
  const days = `${past} past ${past === 1 ? "day" : "days"}`
  return (
    <ActionsMenu
      label="More for the week"
      actions={
        past
          ? [
              {
                tick: "past",
                label: layout.pastHidden ? `Show ${days}` : `Hide ${days}`,
                icon: layout.pastHidden ? EyeIcon : EyeOffIcon,
                act: () => layout.setPastHidden(!layout.pastHidden),
              },
            ]
          : []
      }
    />
  )
}
