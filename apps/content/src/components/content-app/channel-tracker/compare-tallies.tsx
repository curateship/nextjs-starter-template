import type * as React from "react"

import { BackToList } from "@/components/content-app/channel-tracker/project-heading"
import { useLocalList } from "@/components/content-app/local-list"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { NoneCell } from "@/components/shared/table-cells"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { ViewMenu } from "@/components/shared/view-menu"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { tallyProject } from "@/lib/content-app/channel-tracker/project-sums"
import { TALLY_WINDOW_LABELS, TALLY_WINDOWS, type TallyWindow } from "@/lib/content-app/channel-tracker/tally"
import { followedWords, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { focusRing } from "@/lib/layout/focus-ring"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { cn } from "@/lib/utils"

export type CompareLine<Column> = { label: string; value: (column: Column) => string }

/**
 * Compare (Part 24): two to four saved tallies side by side, one column each,
 * ticked on the saved list with Select. The time dropdown narrows every
 * column alike. A name opens its channel or account on the right. It is a
 * table of figures, so it draws its own in place of the shared list's rows.
 */
export function CompareTallies<Tally extends { id: string; projectId: string | null; projectName: string | null }, Column>({
  count,
  tallies,
  error,
  onRetry,
  search,
  frame,
  nameOf,
  columnOf,
  lines,
  note,
  describeError,
  renderRecord,
}: {
  /** How many are compared, known before they are read. */
  count: number
  tallies: Tally[] | null
  error: string | null
  onRetry: () => void
  search: ToolSearch
  frame: CrmFrame
  nameOf: (tally: Tally) => string
  columnOf: (tally: Tally, since: TallyWindow | null) => Column
  lines: CompareLine<Column>[]
  note: string
  describeError: (error: unknown) => string
  renderRecord: (tally: Tally) => React.ReactNode
}) {
  const setListSearch = useListSearchNavigate()
  const noun = followedWords(search.tool)
  const since = search.since ?? null
  const rows = tallies ?? []
  const openTally = rows.find((tally) => tally.id === search.open) ?? null
  const work = useRecordWork({ describeError, refresh: async () => undefined })
  const { list } = useLocalList({ noun, rows, nameOf, search, known: openTally !== null, filterKey: "compare", sortKey: "", work, describeError })
  // Back to the project when all of them are filed under it, else to the Projects table.
  const projects = [...new Map(rows.map((tally) => tallyProject(tally)).map((project) => [project.id, project])).values()]
  const title = noun.one[0].toUpperCase() + noun.one.slice(1)

  return frame({
    ids: list.ids,
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<Tally, "name">
        name="content-tally-compare"
        list={list}
        rows={rows}
        tabs={<BackToList search={search} title={`Compare ${count} ${noun.many}`} project={projects.length === 1 ? projects[0] : undefined} />}
        search={null}
        view={
          <ViewMenu
            label="Which time"
            value={since ?? "all"}
            choices={[{ value: "all", label: TALLY_WINDOW_LABELS.all }, ...TALLY_WINDOWS.map((each) => ({ value: each, label: TALLY_WINDOW_LABELS[each] }))]}
            onValueChange={(next) => setListSearch({ since: next === "all" ? undefined : next })}
          />
        }
        main={{ key: "name", label: title, cell: (tally) => ({ name: nameOf(tally) }) }}
        columns={[]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        empty={null}
        instead={
          error ? (
            <ErrorRow message={error} onRetry={onRetry} className="p-4" />
          ) : !tallies ? (
            <LoadingRow label="Reading the tallies" />
          ) : (
            <ScrollArea className="min-h-0 flex-1">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead column="main" className="w-28 min-w-28 @xl:w-48" />
                    {rows.map((tally) => (
                      <TableHead key={tally.id} column="meta" className="max-w-48">
                        {/* The one open reads in full weight. */}
                        <button
                          type="button"
                          aria-pressed={tally.id === search.open}
                          className={cn("block max-w-full truncate text-left hover:underline", focusRing, tally.id === search.open && "font-medium text-foreground")}
                          onClick={() => list.open(tally.id)}
                        >
                          {nameOf(tally)}
                        </button>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <CompareLines columns={rows.map((tally) => ({ id: tally.id, column: columnOf(tally, since) }))} lines={lines} />
                </TableBody>
              </Table>
              <p className="px-6 py-3 text-xs text-muted-foreground">{note}</p>
            </ScrollArea>
          )
        }
      />
    ),
    right: {
      label: title,
      showLabel: `Show the ${noun.one}`,
      content: openTally ? renderRecord(openTally) : <EmptyRecord title={title} icon={null} line="" loading hideLabel={`Hide the ${noun.one}`} />,
    },
  })
}

function CompareLines<Column>({ columns, lines }: { columns: { id: string; column: Column }[]; lines: CompareLine<Column>[] }) {
  return lines.map((line) => (
    <TableRow key={line.label}>
      <TableCell column="main" className="min-w-28 whitespace-normal @xl:min-w-80">{line.label}</TableCell>
      {columns.map(({ id, column }) => {
        const value = line.value(column)
        return (
          <TableCell key={id} column="mutedMeta" className="tabular-nums">
            {value === "-" || value === "None" ? <NoneCell /> : value}
          </TableCell>
        )
      })}
    </TableRow>
  ))
}
