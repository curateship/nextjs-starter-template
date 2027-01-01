import * as React from "react"
import { LayoutTemplateIcon } from "lucide-react"

import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import { EmptyRecord } from "@/components/crm/record-frame"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import type { ViralLoaded } from "@/components/viral/dashboard/load-section"
import type { SectionProps } from "@/components/viral/dashboard/section-parts"
import { LibraryFormatPanel } from "@/components/viral/library-format-panel"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { deleteFormatFn, type ViralFormat } from "@/lib/api/viral/viral-library"
import { askedName } from "@/lib/content-app/asked-name"
import { deleteOneByOne } from "@/lib/content-app/delete-each"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { formatSeconds, secondsWords } from "@/lib/viral/formats"
import { segmentRoleLabels } from "@/lib/viral/viral-breakdown"

type Data = Extract<ViralLoaded, { section: "formats" }>
type FormatColumn = "format" | "length" | "saved"
const FORMAT_COLUMNS: readonly FormatColumn[] = ["format", "length", "saved"]
/** A name sorts A to Z first; length and the day saved, longest and newest first. */
const formatStartsOn = (column: FormatColumn) => (column === "format" ? ("asc" as const) : ("desc" as const))

/**
 * The Formats row (task features/03), which was Library → Formats
 * (`workspace/docs/library.md`): every format saved from an analysis's
 * script. Formats belong to the person, not to a project. The open format
 * is on the right, with its own project picker
 * for Write a script; a saved view holding a project picks it first, and
 * otherwise the person's first project does.
 */
export function FormatsSection({ data, search, frame, onChanged, tabs }: SectionProps<Data>) {
  const setSearch = useListSearchNavigate()
  const { projects } = data
  const { scriptPrice } = data.library

  // A format renamed on the right shows in the list at once.
  const [edits, setEdits] = React.useState<Record<string, ViralFormat>>({})
  const [loadedFrom, setLoadedFrom] = React.useState(data.library.formats)
  if (loadedFrom !== data.library.formats) {
    setLoadedFrom(data.library.formats)
    setEdits({})
  }
  const formats = React.useMemo(() => data.library.formats.map((format) => edits[format.id] ?? format), [edits, data.library.formats])
  const words = search.q?.toLowerCase() ?? ""
  // Every heading sorts, kept in this browser (Tyler, 1 Dec 2026: "Every table header should be sortable").
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<FormatColumn>("content-formats-list", FORMAT_COLUMNS, { sort: "format", direction: "asc" }, formatStartsOn)
  const shown = sortRows(
    words
      ? formats.filter((format) =>
          [format.name, format.sourceTitle ?? "", ...format.parts.map((part) => part.summary)].some((text) =>
            text.toLowerCase().includes(words)
          )
        )
      : formats,
    { sort, direction },
    { format: (format) => format.name.toLowerCase(), length: formatSeconds, saved: (format) => format.createdAt }
  )
  const openFormat = search.open ? (formats.find((format) => format.id === search.open) ?? null) : null

  const project = search.project ? (projects.find((one) => one.id === search.project) ?? null) : null
  const ownProjects = projects.filter((one) => !one.sample)
  const writeFor = project && !project.sample ? project : (ownProjects[0] ?? null)

  const work = useRecordWork({ describeError: getViralErrorMessage, refresh: onChanged })
  const { list, shown: onPage, pager } = useLocalList({
    noun: { one: "format", many: "formats" },
    rows: shown,
    nameOf: (format) => format.name,
    search,
    known: openFormat !== null,
    filterKey: words,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getViralErrorMessage,
  })
  const deleteThese = (ids: string[], title: string, description: string) =>
    deleteAction({
      confirmLabel: ids.length === 1 ? "Delete format" : "Delete formats",
      title,
      description: list.withElsewhere(description),
      describeError: getViralErrorMessage,
      work: () => list.changeMany(ids, () => deleteOneByOne(ids, deleteFormatFn, getViralErrorMessage), { leave: true, could: "could not be deleted" }),
    })
  const actionsOf = (format: ViralFormat) => [deleteThese([format.id], `Delete ${askedName(format.name, "this format")}?`, "It goes with every script written from it.")]

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <PageList<ViralFormat, FormatColumn>
        name="content-formats"
        list={list}
        rows={onPage}
        tabs={tabs}
        search={{ value: search.q ?? "", label: "Search formats" }}
        main={{
          key: "format",
          label: "Format",
          cell: (format) => ({
            name: format.name,
            lead: (
              <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted">
                <LayoutTemplateIcon className="size-3.5 text-muted-foreground" aria-hidden />
              </span>
            ),
            line: format.parts.map((part) => segmentRoleLabels[part.role]).join(" · "),
          }),
        }}
        columns={[
          {
            key: "length",
            label: "Length",
            className: "hidden md:hidden @lg:table-cell",
            cellClassName: "tabular-nums whitespace-nowrap",
            cell: (format) => `About ${secondsWords(formatSeconds(format))}`,
          },
          { key: "saved", label: "Saved", className: "hidden md:hidden @xl:table-cell", cell: (format) => <When at={format.createdAt} /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        bulk={{ actions: [deleteThese(list.ticked, `Delete ${list.these}?`, "Each one goes with every script written from it.")] }}
        empty={
          !formats.length ? (
            "No formats yet. Click Save format under an analysis's script, and it lands here."
          ) : (
            <NoMatches words={search.q ?? ""} noun="formats" onClear={() => setSearch({ q: undefined, page: undefined })} />
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Format",
      showLabel: "Show the format",
      content: openFormat ? (
        <LibraryFormatPanel
          key={openFormat.id}
          format={openFormat}
          projects={ownProjects}
          writeForId={writeFor?.id ?? null}
          price={scriptPrice}
          actions={actionsOf(openFormat)}
          onChanged={(format) => setEdits((was) => ({ ...was, [format.id]: format }))}
        />
      ) : (
        <EmptyRecord
          title="Format"
          icon={<LayoutTemplateIcon aria-hidden />}
          line={formats.length ? NO_MATCH_LINE : "Click Save format under an analysis's script, and it opens here."}
          loading={shown.length > 0}
          hideLabel="Hide the format"
        />
      ),
    },
  })
}
