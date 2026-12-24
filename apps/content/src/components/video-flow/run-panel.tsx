import * as React from "react"
import { HistoryIcon, ListChecksIcon, PlayIcon, Trash2Icon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { getFlowErrorMessage, renameFlowRun, type FlowRunListItem } from "@/lib/api/video/flow"
import { formatDateTime, formatRelativeTime } from "@/lib/format/format-time"
import { showErrorToast } from "@/lib/toast/error-toast"
import { FLOW_NAME_MAX } from "@/lib/video/flow/flows"
import { FLOW_RUN_STATUS_LABELS } from "@/lib/video/flow/run-shape"
import { formatCents } from "@/lib/video/project-spend"

import { useFlowPlace } from "./flow-place"
import { MenuAction } from "@/components/shared/folding-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"

const HIDE_LABEL = "Hide the run"
const SAVE_AFTER_MS = 700

/**
 * The Runs tab's right panel: the run whose cog was pressed, as a flow's
 * is on the Flows tab (`flow-panel.tsx`).
 *
 * - **Header:** the run's name and its state, then its ⋮ with Delete run.
 * - **Body:** the name, saved 700ms after the last letter (Tyler, 14 Nov
 *   2026: "need ability to edit the run like title"), then what it is.
 * - **Footer:** Open the run, its steps page in the middle.
 */
export function RunPanel({
  run,
  onOpen,
  onDelete,
}: {
  /** Null when there are no runs at all. */
  run: FlowRunListItem | null
  onOpen: (runId: string) => void
  onDelete: (run: FlowRunListItem) => void
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  if (!run) {
    return <EmptyRecord title="Run" icon={<HistoryIcon />} line="No runs yet. Run a flow to make the first one." hideLabel={HIDE_LABEL} />
  }
  return (
    <RecordFrame
      avatar={<HistoryIcon aria-hidden />}
      title={run.flowName}
      hideLabel={HIDE_LABEL}
      actions={
        <TabbedMenu
          label="Run menu"
          align="end"
          width="20.4rem"
          open={menuOpen}
          onOpenChange={setMenuOpen}
          tabs={[
            {
              value: "general",
              label: "General",
              content: (
                <RecordMenuBody>
                  <RecordMenuActions>
                    <MenuAction
                      icon={<Trash2Icon />}
                      destructive
                      onClick={() => {
                        setMenuOpen(false)
                        onDelete(run)
                      }}
                    >
                      Delete run
                    </MenuAction>
                  </RecordMenuActions>
                </RecordMenuBody>
              ),
            },
          ]}
        />
      }
      body={
        <>
          <PanelCard storageId="video-flow-run-details" icon={<HistoryIcon />} title="The run">
            <RunNameField run={run} />
          </PanelCard>
          {/* Rows like every other right panel's. The project and whether the run saved to it are two rows: one line,
              "Sample: desk workouts, not saved yet", was hard to read (polish batch 13). */}
          <PanelCard storageId="video-flow-run-facts" icon={<ListChecksIcon />} title="Where it is">
            <DetailRows>
              {/* First here rather than under the name, where it was cut to "Waiting on ..." (Tyler, 19 Dec 2026). */}
              <DetailRow label="State" value={FLOW_RUN_STATUS_LABELS[run.status]} />
              <DetailRow label="Steps" value={`${run.stepsDone} of ${run.stepCount} done`} />
              <DetailRow label="Project" value={run.saved ? (run.projectName ?? "Its project was deleted") : (run.startedProjectName ?? "None")} />
              <DetailRow label="Saved to it" value={run.saved ? "Yes" : "Not yet"} />
              <DetailRow label="Spent" value={run.spentCents ? formatCents(run.spentCents) : "Nothing yet"} />
              {/* In words here, "1 hour ago", then the date and time after a day; the list keeps its short "1h". */}
              <DetailRow label="Started" value={formatRelativeTime(run.createdAt, formatDateTime)} />
            </DetailRows>
          </PanelCard>
        </>
      }
      footer={
        <Button type="button" className="w-full" onClick={() => onOpen(run.id)}>
          <PlayIcon />
          Open the run
        </Button>
      }
    />
  )
}

/** The run's name, saved as it is typed; a blank one keeps the name it had. */
function RunNameField({ run }: { run: Pick<FlowRunListItem, "id" | "flowName"> }) {
  const { refresh } = useFlowPlace()
  const [name, setName] = React.useState(run.flowName)
  const timer = React.useRef(0)
  const pending = React.useRef<string | null>(null)
  /** The last name sent from here, which the run may not carry yet. */
  const sentName = React.useRef<string | null>(null)

  const flush = React.useCallback(() => {
    window.clearTimeout(timer.current)
    const next = pending.current
    pending.current = null
    if (next === null || !next.trim()) return
    sentName.current = next
    renameFlowRun(run.id, next)
      .then(() => refresh())
      .catch((error: unknown) => showErrorToast(getFlowErrorMessage(error)))
  }, [run.id, refresh])
  React.useEffect(() => () => flush(), [flush])

  return (
    <div className="grid gap-2">
      <FieldLabel htmlFor={`run-name-${run.id}`} hint="Its bell, its files and the video it saves are named after it.">
        Name
      </FieldLabel>
      <Input
        id={`run-name-${run.id}`}
        value={name}
        maxLength={FLOW_NAME_MAX}
        aria-invalid={!name.trim() || undefined}
        onChange={(event) => {
          setName(event.target.value)
          pending.current = event.target.value
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(flush, SAVE_AFTER_MS)
        }}
        onBlur={() => {
          flush()
          if (!name.trim()) setName(sentName.current ?? run.flowName)
        }}
      />
      {name.trim() ? null : <p className="text-xs text-destructive">A run needs a name.</p>}
    </div>
  )
}
