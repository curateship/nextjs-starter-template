import * as React from "react"
import { ClockIcon, FileTextIcon, HistoryIcon, TypeIcon, WorkflowIcon } from "lucide-react"

import { RecordPictureEditor } from "@/components/content-app/record-picture"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PropertyDate, PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { type RecordAction, RecordFooter } from "@/components/shared/record-footer"
import { RecordNotice } from "@/components/shared/record-status"
import { STATUS_DOT } from "@/components/shared/status-label"
import { NO_MATCH_LINE } from "@/components/shared/three-panel/list-parts"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { getFlowErrorMessage, saveFlowPicture, updateFlowDetails, type FlowListItem } from "@/lib/api/video/flow"
import { plural } from "@/lib/format/plural"
import { showErrorToast } from "@/lib/toast/error-toast"
import { FLOW_NAME_MAX } from "@/lib/video/flow/flows"

import { useFlowPlace } from "./flow-place"

const HIDE_LABEL = "Hide the flow"
const SAVE_AFTER_MS = 700

/**
 * The Flows tab's right panel: the flow picked in the list. Its name is
 * changed by a click on it, its description in Details beside what it has run,
 * and a flow that can't run yet turns the dot after its name orange. Edit flow,
 * Run, Duplicate and Delete are in the footer.
 */
export function FlowPanel({
  flow,
  searching,
  actions,
}: {
  /** Null when the list has none. */
  flow: FlowListItem | null
  searching: boolean
  actions: RecordAction[]
}) {
  const { refresh } = useFlowPlace()
  if (!flow) {
    return <EmptyRecord title="Flow" icon={<WorkflowIcon />} line={searching ? NO_MATCH_LINE : "Make a flow with New flow to see it here."} hideLabel={HIDE_LABEL} />
  }
  /** Saves one change, and says why when it is refused. */
  const save = async (change: { name?: string; description?: string }) => {
    try {
      await updateFlowDetails(flow.id, change)
    } catch (error) {
      showErrorToast(getFlowErrorMessage(error))
      throw error
    }
    await refresh()
  }
  return (
    <RecordFrame
      avatar={<FlowPicture flow={flow} />}
      title={flow.name}
      // A click on the name renames the flow (Tyler, 3 Dec 2026: "i should be able to cliuck on the name on the
      // right panel and rename the project or flow").
      onRename={(name) => save({ name })}
      status={flow.problemCount ? { label: "Can't run yet", dot: STATUS_DOT.waiting } : { label: "Ready to run", dot: STATUS_DOT.live }}
      hideLabel={HIDE_LABEL}
      body={
        <>
          {flow.problemCount ? (
            <RecordNotice>
              Before it can run: {flow.problemCount} {plural(flow.problemCount, "thing")} to fix. Edit flow marks {flow.problemCount === 1 ? "it" : "them"} in red.
            </RecordNotice>
          ) : null}
          <RecordDetails storageId="video-flow-details">
            <PropertyRows>
              <PropertyTextRow
                icon={<TypeIcon />}
                label="Name"
                value={flow.name}
                maxLength={FLOW_NAME_MAX}
                onCommit={(name) => {
                  if (!name) return false
                  void save({ name }).catch(() => undefined)
                }}
              />
              <PropertyTextRow
                icon={<FileTextIcon />}
                label="Description"
                value={flow.description}
                multiline
                maxLength={2000}
                tip="What the flow is for. Only you read it; the AI is never sent it."
                onCommit={(description) => void save({ description }).catch(() => undefined)}
              />
              <PropertyFact icon={<WorkflowIcon />} label="Nodes" value={String(flow.nodeCount)} />
              <PropertyFact icon={<HistoryIcon />} label="Runs" value={String(flow.runCount)} />
              <PropertyFact icon={<ClockIcon />} label="Last run" value={flow.lastRunAt ? <PropertyDate value={flow.lastRunAt} time /> : "Never"} tone={flow.lastRunAt ? "plain" : "empty"} />
              <PropertyFact icon={<HistoryIcon />} label="Last edited" value={<PropertyDate value={flow.updatedAt} time />} />
            </PropertyRows>
          </RecordDetails>
        </>
      }
      footer={<RecordFooter kind="content-flow" defaults={["edit", "run"]} label="More for this flow" actions={actions} />}
    />
  )
}

/** The flow's picture in its right panel's header, in place of an icon, saved as soon as it is picked and cropped. */
function FlowPicture({ flow }: { flow: FlowListItem }) {
  const { refresh } = useFlowPlace()
  return (
    <RecordPictureEditor
      name={flow.name}
      picture={flow.picture}
      onSave={async (picture) => {
        try {
          await saveFlowPicture(flow.id, picture)
        } catch (error) {
          showErrorToast(getFlowErrorMessage(error))
          throw error
        }
        await refresh()
      }}
    />
  )
}

/**
 * The flow's name and description, saved as they are typed. Drawn in the
 * builder's right panel when no node is picked.
 */
export function FlowDetailsFields({ flow }: { flow: Pick<FlowListItem, "id" | "name" | "description"> }) {
  const { refresh } = useFlowPlace()
  const [name, setName] = React.useState(flow.name)
  // A rename from elsewhere, such as a click on the header's name, shows here
  // unless this box was typed in since.
  const [shownName, setShownName] = React.useState(flow.name)
  if (flow.name !== shownName) {
    setShownName(flow.name)
    if (name === shownName) setName(flow.name)
  }
  const [description, setDescription] = React.useState(flow.description)
  const timer = React.useRef(0)
  const pending = React.useRef<{ name?: string; description?: string }>({})
  /** The last name sent from here, which the flow may not carry yet. */
  const sentName = React.useRef<string | null>(null)

  const flush = React.useCallback(() => {
    window.clearTimeout(timer.current)
    const change = pending.current
    pending.current = {}
    if (change.name !== undefined && !change.name.trim()) delete change.name
    if (change.name === undefined && change.description === undefined) return
    if (change.name !== undefined) sentName.current = change.name
    updateFlowDetails(flow.id, change)
      .then(() => refresh())
      .catch((error: unknown) => showErrorToast(getFlowErrorMessage(error)))
  }, [flow.id, refresh])
  React.useEffect(() => () => flush(), [flush])

  const queue = (change: { name?: string; description?: string }) => {
    pending.current = { ...pending.current, ...change }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, SAVE_AFTER_MS)
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <FieldLabel htmlFor={`flow-name-${flow.id}`}>Name</FieldLabel>
        <Input
          id={`flow-name-${flow.id}`}
          value={name}
          maxLength={FLOW_NAME_MAX}
          aria-invalid={!name.trim() || undefined}
          onChange={(event) => {
            setName(event.target.value)
            queue({ name: event.target.value })
          }}
          onBlur={() => {
            flush()
            if (!name.trim()) setName(sentName.current ?? flow.name)
          }}
        />
        {name.trim() ? null : <p className="text-xs text-destructive">A flow needs a name.</p>}
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`flow-description-${flow.id}`} hint="What the flow is for. Only you read it; the AI is never sent it.">
          Description
        </FieldLabel>
        <Textarea
          id={`flow-description-${flow.id}`}
          rows={1}
          value={description}
          maxLength={2000}
          onChange={(event) => {
            setDescription(event.target.value)
            queue({ description: event.target.value })
          }}
          onBlur={flush}
        />
      </div>
    </div>
  )
}
