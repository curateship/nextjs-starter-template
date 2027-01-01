import * as React from "react"
import { PlayIcon, PlusIcon, SettingsIcon } from "lucide-react"

import { editedWhen } from "@/lib/content-app/edited-when"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { RecordPictureTile } from "@/components/content-app/record-picture"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { Chip } from "@/components/crm/crm-table"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import type { RecordAction } from "@/components/shared/record-footer"
import { useListLayout } from "@/components/shared/three-panel/list-cards"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, duplicateAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { deleteFlow, duplicateFlow, getFlowErrorMessage, startFlowRun, type FlowListItem } from "@/lib/api/video/flow"
import { deleteOneByOne } from "@/lib/content-app/delete-each"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useStartNew } from "@/lib/content-app/start-new"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import type { FlowSearch } from "@/lib/video/flow/flow-search"

import { NewFlowDropdown } from "./flow-dropdowns"
import { FlowPanel } from "./flow-panel"
import { useFlowGo, useFlowPlace } from "./flow-place"

type FlowSort = "name" | "nodes" | "runs" | "updated"
const SORTS: readonly FlowSort[] = ["name", "nodes", "runs", "updated"]
const startsOn = (column: FlowSort) => (column === "name" ? "asc" : "desc")

const NOUN = { one: "flow", many: "flows" }
const nameOf = (flow: FlowListItem) => flow.name
const fixWords = (count: number) => `${count} ${plural(count, "thing")} to fix`

/** Where this browser keeps the Flows table's Grid or List. */
const FLOWS_LAYOUT_KEY = "content-flows-layout"

/**
 * The Flows tab: every flow in the shared list, as rows or cards. One click
 * shows the flow on the right, and a double click opens its canvas in the
 * middle (Tyler, 28 Nov 2026: "clicking on content once opens up the right
 * panel and double click goes to the editor"). A copy button is on every row,
 * so a flow is a template for the next (14 Nov 2026: "For flow table, add a
 * duplicate function").
 */
export function FlowsTab({ flows, search, heading, frame }: { flows: FlowListItem[]; search: FlowSearch; heading: React.ReactNode; frame: CrmFrame }) {
  const go = useFlowGo()
  const { refresh, projectId } = useFlowPlace()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<FlowSort>("content-flows", SORTS, { sort: "updated", direction: "desc" }, startsOn)
  // List the first time; this browser remembers the pick (Tyler, 3 Dec 2026: "List").
  const [layout, setLayout] = useListLayout(FLOWS_LAYOUT_KEY, "list")
  const [creating, setCreating] = useStartNew("flow")

  const rows = React.useMemo(() => {
    const query = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    return flows
      .filter((flow) => !query || `${flow.name} ${flow.description}`.toLowerCase().includes(query))
      .sort((a, b) => {
        if (sort === "name") return sign * a.name.localeCompare(b.name)
        if (sort === "nodes") return sign * (a.nodeCount - b.nodeCount) || a.name.localeCompare(b.name)
        if (sort === "runs") return sign * (a.runCount - b.runCount) || a.name.localeCompare(b.name)
        return sign * a.updatedAt.localeCompare(b.updatedAt)
      })
  }, [flows, q, sort, direction])
  const openFlow = flows.find((flow) => flow.id === search.open) ?? null

  const work = useRecordWork({ describeError: getFlowErrorMessage, refresh })
  const { list, shown, pager } = useLocalList({
    noun: NOUN,
    rows,
    nameOf,
    search,
    known: openFlow !== null,
    filterKey: `flows|${q}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getFlowErrorMessage,
  })

  const edit = (flowId: string) => go({ edit: flowId })
  // A second click while a run starts is ignored, so it never starts two (Tyler, 14 Nov 2026, took the spinner off it).
  const [start, starting] = useAsyncAction(getFlowErrorMessage)
  const runFlow = (flowId: string) => {
    if (starting) return
    void start(async () => {
      const { runId } = await startFlowRun(flowId, projectId)
      await refresh()
      go({ tab: "runs", run: runId })
    })
  }

  /** Delete, for one flow or the ticked ones. The question counts the runs that stay. */
  const deleteThese = (ids: string[], title: string) => {
    const runs = flows.filter((flow) => ids.includes(flow.id)).reduce((sum, flow) => sum + flow.runCount, 0)
    const gone = ids.length === 1 ? "The flow and its canvas go for good." : `${ids.length} flows and their canvases go for good.`
    const stays = runs ? ` ${runs === 1 ? "The 1 run made from it stays" : `The ${runs} runs made from ${ids.length === 1 ? "it" : "them"} stay`}, and every video they made stays in its project.` : ""
    return deleteAction({
      confirmLabel: ids.length === 1 ? "Delete flow" : "Delete flows",
      title,
      description: list.withElsewhere(gone + stays),
      describeError: getFlowErrorMessage,
      work: () => list.changeMany(ids, () => deleteOneByOne(ids, deleteFlow, getFlowErrorMessage), { leave: true, could: "could not be deleted" }),
    })
  }

  const actionsOf = (flow: FlowListItem): RecordAction[] => [
    { tick: "edit", label: "Edit flow", short: "Edit", icon: SettingsIcon, primary: true, act: () => edit(flow.id) },
    { tick: "run", label: "Run", icon: PlayIcon, act: () => runFlow(flow.id) },
    duplicateAction(() =>
      work.act(flow.id, async () => {
        const made = await duplicateFlow(flow.id)
        setOpen(made.id)
      })
    ),
    deleteThese([flow.id], `Delete ${flow.name}?`),
  ]

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle: (
      <PageList<FlowListItem, FlowSort>
        name="content-flows"
        list={list}
        rows={shown}
        tabs={heading}
        search={{ value: q, label: "Search flows" }}
        primary={
          <NewFlowDropdown
            open={creating}
            onOpenChange={setCreating}
            onCreated={async (flowId) => {
              await refresh()
              edit(flowId)
            }}
            trigger={
              <DashboardToolbarButton type="button" aria-label="New flow">
                <PlusIcon className="size-4" />
                <span className="@max-3xl:sr-only">New flow</span>
              </DashboardToolbarButton>
            }
          />
        }
        main={{
          key: "name",
          label: "Flow",
          cell: (flow) => ({
            name: flow.name,
            lead: <RecordPictureTile name={flow.name} picture={flow.picture} size="sm" />,
            children: flow.problemCount ? <Chip className="hidden shrink-0 text-destructive @2xl:inline-flex">{fixWords(flow.problemCount)}</Chip> : null,
            narrow: `Last edited ${editedWhen(flow.updatedAt)}`,
          }),
        }}
        columns={[
          { key: "nodes", label: "Nodes", className: "hidden md:hidden @xl:table-cell", cellClassName: "tabular-nums", cell: (flow) => flow.nodeCount },
          { key: "runs", label: "Runs", className: "hidden md:hidden @2xl:table-cell", cellClassName: "tabular-nums", cell: (flow) => flow.runCount },
          { key: "updated", label: "Last edited", className: "hidden md:hidden @md:table-cell", cell: (flow) => <When at={flow.updatedAt} /> },
        ]}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        usualSort={usualSort}
        onSortReset={resetSort}
        actions={actionsOf}
        bulk={{ actions: [deleteThese(list.ticked, `Delete ${list.these}?`)] }}
        onEnter={edit}
        grid={{
          layout,
          onLayout: setLayout,
          card: (flow) => (
            <>
              <RecordPictureTile name={flow.name} picture={flow.picture} size="card" />
              <span className="line-clamp-2 min-w-0 text-sm font-medium wrap-anywhere">{flow.name}</span>
              <span className="grid gap-0.5 text-xs text-muted-foreground">
                {flow.description.trim() ? <span className="truncate">{flow.description.trim().split("\n")[0]}</span> : null}
                <span>
                  {flow.runCount} {plural(flow.runCount, "run")} · {flow.lastRunAt ? `Last run ${editedWhen(flow.lastRunAt)}` : "Never run"}
                </span>
                {flow.problemCount ? <span className="text-destructive">{fixWords(flow.problemCount)}</span> : null}
              </span>
            </>
          ),
        }}
        empty={
          q.trim() ? (
            <NoMatches words={q} noun="flows" onClear={() => setListSearch({ q: undefined, page: undefined })} />
          ) : (
            <InView>
              <EmptyLine line="No flows yet. A flow is the steps that make one kind of video." action={<EmptyLineButton label="New flow" onClick={() => setCreating(true)} />} />
            </InView>
          )
        }
        pager={pager}
      />
    ),
    right: {
      label: "Flow",
      showLabel: "Show the flow",
      content: <FlowPanel key={openFlow?.id ?? "none"} flow={openFlow} searching={Boolean(q.trim())} actions={openFlow ? actionsOf(openFlow) : []} />,
    },
  })
}
