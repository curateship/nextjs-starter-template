import * as React from "react"
import { LayoutTemplateIcon } from "lucide-react"

import { ListHeader } from "@/components/content-app/list-header"
import { NoMatches } from "@/components/content-app/no-matches"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { TableCell } from "@/components/ui/table"
import type { ViralLoaded } from "@/components/viral/dashboard/load-section"
import { useOpenFirstRow, type SectionProps } from "@/components/viral/dashboard/section-parts"
import { LibraryFormatPanel } from "@/components/viral/library-format-panel"
import type { ViralFormat } from "@/lib/api/viral/viral-library"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { segmentRoleLabels } from "@/lib/viral/viral-breakdown"
import { formatShortDay } from "@/lib/viral/viral-view"

type Data = Extract<ViralLoaded, { section: "formats" }>
type FormatColumn = "format" | "length" | "saved"
const FORMAT_COLUMNS: readonly FormatColumn[] = ["format", "length", "saved"]
/** A name sorts A to Z first; length and the day saved, longest and newest first. */
const formatStartsOn = (column: FormatColumn) => (column === "format" ? ("asc" as const) : ("desc" as const))
const formatSeconds = (format: ViralFormat) => format.parts.reduce((sum, part) => sum + part.seconds, 0)

/**
 * The Formats row (task features/03), which was Library → Formats
 * (`workspace/docs/library.md`): every format saved from an analysis's
 * script. Formats belong to the person, not to a project. The open format
 * is on the right in the shell's record frame, with its own project picker
 * for Write a script; a saved view holding a project picks it first, and
 * otherwise the person's first project does. The Projects block that picked
 * it went on 27 Nov 2026.
 */
export function FormatsSection({ data, search, frame, tabs }: SectionProps<Data>) {
  const setSearch = useListSearchNavigate()
  const { projects } = data
  const { scriptPrice } = data.library

  // A format renamed or deleted on the right shows in the list at once.
  const [edits, setEdits] = React.useState<Record<string, ViralFormat | null>>({})
  const [loadedFrom, setLoadedFrom] = React.useState(data.library.formats)
  if (loadedFrom !== data.library.formats) {
    setLoadedFrom(data.library.formats)
    setEdits({})
  }
  const formats = React.useMemo(
    () =>
      data.library.formats.flatMap((format) => {
        const edit = edits[format.id]
        return edit === null ? [] : [edit ?? format]
      }),
    [edits, data.library.formats]
  )
  const words = search.q?.toLowerCase() ?? ""
  // Every heading sorts, kept in this browser (Tyler, 1 Dec 2026: "Every table header should be sortable").
  const { sort, direction, toggleSort } = useRememberedTableSort<FormatColumn>("content-formats-list", FORMAT_COLUMNS, { sort: "format", direction: "asc" }, formatStartsOn)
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
  const ids = shown.map((format) => format.id)
  useOpenFirstRow(ids, search.open)
  const openFormat = search.open ? (formats.find((format) => format.id === search.open) ?? null) : null

  const project = search.project ? (projects.find((one) => one.id === search.project) ?? null) : null
  const ownProjects = projects.filter((one) => !one.sample)
  const writeFor = project && !project.sample ? project : (ownProjects[0] ?? null)

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <ListHeader
        tabs={tabs}
        end={<PanelReopenButton side="right" label="Show the format" />}
        menuLabel="More for formats"
        search={{
          name: "formats-search",
          label: "Search the formats",
          placeholder: "Search formats",
          value: search.q ?? "",
          onChange: (text) => setSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={null}
      />
      <CrmTable<FormatColumn>
        columns={[
          { key: "format", label: "Format", column: "main", className: "min-w-40" },
          { key: "length", label: "Length", column: "meta", className: "hidden md:hidden @lg:table-cell" },
          { key: "saved", label: "Saved", column: "meta", className: "hidden md:hidden @xl:table-cell" },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        actions={false}
        empty={
          shown.length ? null : !formats.length ? (
            "Click Save format under an analysis's script, and the format lands here."
          ) : (
            <NoMatches words={search.q ?? ""} noun="formats" onClear={() => setSearch({ q: undefined })} />
          )
        }
      >
        {shown.map((format) => (
          <CrmTableRow key={format.id} open={format.id === openFormat?.id} label={format.name} onOpen={() => setSearch({ open: format.id })}>
            <MainCell
              lead={
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-muted">
                  <LayoutTemplateIcon className="size-3.5 text-muted-foreground" aria-hidden />
                </span>
              }
              name={format.name}
              line={format.parts.map((part) => segmentRoleLabels[part.role]).join(" · ")}
            />
            <TableCell column="mutedMeta" className="hidden tabular-nums md:hidden @lg:table-cell">
              {formatSeconds(format)}s
            </TableCell>
            <TableCell column="mutedMeta" className="hidden whitespace-nowrap md:hidden @xl:table-cell">
              {formatShortDay(format.createdAt)}
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
    </div>
  )

  return frame({
    ids,
    showMiddleFor: search.q ?? "",
    showRightFor: search.open,
    middle,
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
          onChanged={(format) => setEdits((was) => ({ ...was, [format.id]: format }))}
          onDeleted={(format) => {
            setEdits((was) => ({ ...was, [format.id]: null }))
            setSearch({ open: undefined })
          }}
        />
      ) : (
        <EmptyRecord
          title="Format"
          icon={<LayoutTemplateIcon aria-hidden />}
          line="Click Save format under an analysis's script, and it opens here."
          hideLabel="Hide the format"
        />
      ),
    },
  })
}
