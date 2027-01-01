import { DumbbellIcon, LinkIcon, SparklesIcon } from "lucide-react"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { NewProgram } from "@/components/fitness/programs/new-program"
import { ProgramPicture, ProgramRecord } from "@/components/fitness/programs/program-record"
import { useProgramRecordActions } from "@/components/fitness/programs/program-record-actions"
import { programState, StateWords } from "@/components/fitness/state-words"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList, type ListColumn } from "@/components/shared/three-panel/records-list"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { makeSampleProgram, type loadProgramsPage, type ProgramSummary } from "@/lib/api/fitness/programs"
import { formatDay } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { PROGRAM_STATUSES, type ProgramsOrder, type ProgramsSearch } from "@/lib/fitness/programs-search"
import { routineTypeLabel } from "@/lib/fitness/routine-types"
import { NONE } from "@/lib/fitness/words"
import { plural } from "@/lib/format/plural"
import { useListSearchNavigate } from "@/lib/nav/list-search"

export type ProgramsPage = Awaited<ReturnType<typeof loadProgramsPage>>

export type ProgramsSectionProps = {
  page: ProgramsPage
  search: ProgramsSearch
  frame: CrmFrame
  /** The Programs list's tabs, drawn the same in each of them. */
  tabs: React.ReactNode
  /** Reads the dashboard again, and waits for it. */
  onChanged: () => Promise<unknown>
}

/** Active first, then what can be started, then what is stopped. */
const RANK = { active: 0, paused: 1, notActive: 2, sample: 3, archived: 4 } as Record<string, number>
const STATUS_LABELS: Record<(typeof PROGRAM_STATUSES)[number], string> = {
  active: "Active",
  notActive: "Not active",
  paused: "Paused",
  archived: "Archived",
}

/** When each column shows, by how wide the list is, so nothing slides sideways. */
const AT = {
  status: "table-cell",
  next: "hidden md:hidden @xl:table-cell",
  days: "hidden md:hidden @3xl:table-cell",
  type: "hidden md:hidden @4xl:table-cell",
}

const nextWords = (program: ProgramSummary) =>
  program.archived || program.paused || !program.nextWorkout ? NONE : `${program.nextWorkout.dayName}, ${formatDay(program.nextWorkout.day)}`

/**
 * The Programs list (Tyler, 1 Jan 2027, Part 17): every program of the person
 * shown, the active one on top. Archived ones wait behind Filter's Status,
 * and a line says how many. The first click shows a program on the right, a
 * second opens its page.
 */
export function ProgramsListSection({ page, search, frame, tabs, onChanged, mine }: ProgramsSectionProps & { mine: boolean }) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const sort: ProgramsOrder = search.order ?? "status"
  const direction = search.direction ?? "asc"
  const actions = useProgramRecordActions({ today: page.today, mine, isCoach: page.isCoach })

  const hidden = search.status ? 0 : page.programs.filter((program) => program.archived).length
  const value = (program: ProgramSummary): string | number => {
    if (sort === "status") return RANK[programState(program)]
    if (sort === "type") return routineTypeLabel(program.routineType)
    if (sort === "next") return nextWords(program) === NONE ? "9999" : program.nextWorkout!.day
    if (sort === "days") return program.workoutDays
    return program.name.toLowerCase()
  }
  const sign = direction === "asc" ? 1 : -1
  const rows = page.programs
    .filter((program) => words.every((word) => program.name.toLowerCase().includes(word)))
    .filter((program) => (search.status ? programState(program) === search.status : !program.archived))
    .filter((program) => !search.shared || program.shared)
    .sort((a, b) => {
      const left = value(a)
      const right = value(b)
      return (left < right ? -1 : left > right ? 1 : 0) * sign || a.name.localeCompare(b.name)
    })

  const filterKey = [q, search.status, search.shared].join("|")
  const work = useRecordWork({ describeError: getFitnessErrorMessage, refresh: onChanged })
  const list = useRecordsList({
    noun: { one: "program", many: "programs" },
    rows,
    openId: search.open,
    filterKey,
    listKey: `${filterKey}|${sort}|${direction}`,
    work: { ...work, busy: actions.busy },
    describeError: getFitnessErrorMessage,
  })
  const open = page.programs.find((program) => program.id === search.open)
  const ticked = page.programs.filter((program) => list.ticked.includes(program.id))
  const filters = (search.status ? 1 : 0) + (search.shared ? 1 : 0)
  const clear = () => setListSearch({ q: undefined, status: undefined, shared: undefined })

  const columns: ListColumn<ProgramSummary, ProgramsOrder>[] = [
    { key: "status", label: "Status", column: "preview", className: AT.status, cell: (program) => <StateWords state={programState(program)} /> },
    { key: "next", label: "Next workout", column: "preview", className: AT.next, cell: nextWords },
    { key: "days", label: "Workout days", className: AT.days, cellClassName: "tabular-nums", cell: (program) => `${program.workoutDays} of 7` },
    { key: "type", label: "Routine type", className: AT.type, cell: (program) => routineTypeLabel(program.routineType) },
  ]

  const middle = (
    <RecordsList<ProgramSummary, ProgramsOrder>
      name="fitness-programs"
      list={list}
      rows={rows}
      tabs={tabs}
      search={{ value: q, label: "Search programs by name" }}
      filter={
        <FilterPopover count={filters} onClear={() => setListSearch({ status: undefined, shared: undefined })} save={null}>
          <FilterChoice
            id="programs-status"
            label="Status"
            all="Every one but archived"
            value={search.status}
            options={PROGRAM_STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] }))}
            onPick={(status) => setListSearch({ status })}
          />
          <FilterChoice
            id="programs-shared"
            label="Public page"
            all="Any"
            value={search.shared}
            options={[{ value: "yes", label: "Shared" }]}
            onPick={(shared) => setListSearch({ shared })}
          />
        </FilterPopover>
      }
      primary={<NewProgram page={page} mine={mine} />}
      notice={
        hidden && page.programs.length > hidden ? (
          <span className="flex items-center gap-1.5">
            {hidden.toLocaleString()} archived hidden.
            <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setListSearch({ status: "archived" })}>
              Show
            </Button>
          </span>
        ) : undefined
      }
      main={{
        label: "Program",
        key: "name",
        cell: (program) => ({
          name: program.name,
          lead: <ProgramPicture url={program.avatarUrl} />,
          children: program.shared ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span role="img" aria-label="Shared as a public page" className="flex shrink-0 text-muted-foreground">
                  <LinkIcon className="size-3.5" aria-hidden />
                </span>
              </TooltipTrigger>
              <TooltipContent>Shared as a public page</TooltipContent>
            </Tooltip>
          ) : null,
        }),
      }}
      columns={columns}
      sort={sort}
      direction={direction}
      onSort={(order) => setListSearch({ order, direction: order === sort && direction === "asc" ? "desc" : "asc" })}
      usualSort={{ sort: "status", direction: "asc" }}
      onSortReset={() => setListSearch({ order: undefined, direction: undefined })}
      actions={actions.actionsOf}
      rowButtons={false}
      onOpenAgain={(program) => actions.open(program.id)}
      bulk={{ actions: actions.bulk(ticked) }}
      empty={
        words.length || filters ? (
          <NoMatches words={q} noun="programs" onClear={clear} />
        ) : hidden ? (
          <span className="grid justify-items-center gap-2">
            {`${plural(hidden, "program is", "programs are")} archived.`}
            <Button type="button" variant="outline" size="sm" onClick={() => setListSearch({ status: "archived" })}>
              Show archived
            </Button>
          </span>
        ) : (
          <NoPrograms mine={mine} busy={actions.busy} onSample={() => void actions.act(async () => setListSearch({ open: (await makeSampleProgram()).id }))} />
        )
      }
    />
  )
  return frame({
    ids: rows.map((row) => row.id),
    showMiddleFor: filterKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Program",
      showLabel: "Show the program",
      content: open ? (
        <ProgramRecord key={open.id} program={open} today={page.today} actions={actions.actionsOf(open)} act={actions.act} />
      ) : (
        <EmptyRecord
          title="Program"
          icon={<DumbbellIcon aria-hidden />}
          line={page.programs.length && (words.length || filters) ? NO_MATCH_LINE : "No programs yet."}
          hideLabel="Hide the program"
        />
      ),
    },
  })
}

/** An account with no programs: make one, or look round a sample (Tyler, 1 Jan 2027, pick 38). */
function NoPrograms({ mine, busy, onSample }: { mine: boolean; busy: boolean; onSample: () => void }) {
  return (
    <span className="grid justify-items-center gap-2">
      {mine ? "No programs yet. Make one with New program, or look round a sample first." : "No programs yet. Make the first one with New program."}
      {mine ? (
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onSample}>
          <SparklesIcon className="size-4" />
          Sample program
        </Button>
      ) : null}
    </span>
  )
}
