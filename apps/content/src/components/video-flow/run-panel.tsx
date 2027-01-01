import { ClockIcon, FolderOpenIcon, HistoryIcon, ListChecksIcon, SaveIcon, WalletIcon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import { NO_MATCH_LINE } from "@/components/shared/three-panel/list-parts"
import { getFlowErrorMessage, renameFlowRun, type FlowRunListItem } from "@/lib/api/video/flow"
import { showErrorToast } from "@/lib/toast/error-toast"
import { FLOW_RUN_STATUS_LABELS } from "@/lib/video/flow/run-shape"
import { RUN_TONES } from "@/lib/video/flow/run-view"
import { formatCents } from "@/lib/video/project-spend"

import { useFlowPlace } from "./flow-place"

const HIDE_LABEL = "Hide the run"

/** Whether nothing more will be made or paid for, so a run that cost nothing says $0 (Polish/22 Part 19). */
const ended = (run: FlowRunListItem) => run.status === "done" || run.status === "failed" || run.status === "stopped"

/**
 * The Runs tab's right panel: the run picked in the list. A click on its name
 * renames it (Tyler, 14 Nov 2026: "need ability to edit the run like title"),
 * and its bell, its files and the video it saves are named after it. Open the
 * run and Delete are in the footer.
 */
export function RunPanel({
  run,
  searching,
  actions,
}: {
  /** Null when the list has none. */
  run: FlowRunListItem | null
  searching: boolean
  actions: RecordAction[]
}) {
  const { refresh } = useFlowPlace()
  if (!run) {
    return <EmptyRecord title="Run" icon={<HistoryIcon />} line={searching ? NO_MATCH_LINE : "Run a flow to see its run here."} hideLabel={HIDE_LABEL} />
  }
  const project = run.saved ? (run.projectName ?? "Its project was deleted") : run.startedProjectName
  return (
    <RecordFrame
      avatar={<HistoryIcon aria-hidden />}
      title={run.flowName}
      onRename={async (name) => {
        try {
          await renameFlowRun(run.id, name)
        } catch (error) {
          showErrorToast(getFlowErrorMessage(error))
          throw error
        }
        await refresh()
      }}
      status={{ label: FLOW_RUN_STATUS_LABELS[run.status], dot: STATUS_DOT[RUN_TONES[run.status]] }}
      hideLabel={HIDE_LABEL}
      body={
        <>
          {run.status === "waiting" ? <RecordNotice>A step is waiting on you. Open the run to answer it.</RecordNotice> : null}
          {run.status === "failed" ? <RecordNotice>A step failed. Open the run to see why, and to make it again.</RecordNotice> : null}
          <RecordDetails storageId="video-flow-run-facts">
            <PropertyRows>
              <PropertyFact icon={<ListChecksIcon />} label="Steps" value={`${run.stepsDone} of ${run.stepCount} done`} />
              <PropertyFact icon={<FolderOpenIcon />} label="Project" value={project ?? "None"} tone={project ? "plain" : "empty"} />
              <PropertyFact icon={<SaveIcon />} label="Saved to it" value={run.saved ? "Yes" : "Not yet"} />
              <PropertyFact icon={<WalletIcon />} label="Spent" value={run.spentCents ? formatCents(run.spentCents) : ended(run) ? "$0" : "Nothing yet"} />
              <PropertyFact icon={<ClockIcon />} label="Started" value={<PropertyDate value={run.createdAt} time />} />
            </PropertyRows>
          </RecordDetails>
        </>
      }
      footer={<RecordFooter kind="content-flow-run" defaults={["open"]} label="More for this run" actions={actions} />}
    />
  )
}
