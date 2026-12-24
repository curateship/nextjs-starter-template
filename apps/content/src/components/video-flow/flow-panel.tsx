import * as React from "react"
import { CopyIcon, HistoryIcon, SettingsIcon, Trash2Icon, WorkflowIcon } from "lucide-react"

import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { PickGroup, PickRow } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { getFlowErrorMessage, saveFlowPicture, updateFlowDetails, type FlowListItem } from "@/lib/api/video/flow"
import { RecordPictureEditor } from "@/components/content-app/record-picture"
import { formatInboxTime } from "@/lib/crm/inbox-time"
import { FLOW_NAME_MAX } from "@/lib/video/flow/flows"
import { showErrorToast } from "@/lib/toast/error-toast"

import { useFlowPlace } from "./flow-place"
import { MenuAction } from "@/components/shared/folding-menu"
import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"

const HIDE_LABEL = "Hide the flow"
const SAVE_AFTER_MS = 700

/**
 * The Flows tab's right panel: the flow picked in the table, as a page
 * is on Admin → Pages (`page-panel.tsx`).
 *
 * - **Header:** the flow's name and how many nodes it has, then its ⋮, the
 *   tabbed menu a page's is: General with the flow's nodes, runs and last
 *   run, then Duplicate and Delete flow.
 * - **Body:** the name and the description, each saved 700ms after the last
 *   letter, and what it has run.
 * - **Footer:** Run, which asks for the project, and Edit flow, which opens
 *   the builder in the middle.
 */
export function FlowPanel({
  flow,
  runButton,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  /** Null when there are no flows at all. */
  flow: FlowListItem | null
  runButton: React.ReactNode
  onEdit: (flowId: string) => void
  onDuplicate: (flowId: string) => void
  onDelete: (flow: FlowListItem) => void
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const { refresh } = useFlowPlace()
  if (!flow) {
    return <EmptyRecord title="Flow" icon={<WorkflowIcon />} line="No flows yet. New flow makes the first one." hideLabel={HIDE_LABEL} />
  }
  return (
    <RecordFrame
      avatar={<FlowPicture flow={flow} />}
      title={flow.name}
      // A click on the name renames the flow (Tyler, 3 Dec 2026: "i should be able to cliuck on the name on the
      // right panel and rename the project or flow").
      onRename={async (name) => {
        try {
          await updateFlowDetails(flow.id, { name })
        } catch (error) {
          showErrorToast(getFlowErrorMessage(error))
          throw error
        }
        await refresh()
      }}
      // No node count under the name (Tyler, 3 Dec 2026: "Remove this nodes count"); the Flows table keeps its Nodes column.
      hideLabel={HIDE_LABEL}
      actions={
        <TabbedMenu
          label="Flow menu"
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
                  <PickGroup title="Flow">
                    <PickRow label="Nodes" value={String(flow.nodeCount)} disabled>
                      {null}
                    </PickRow>
                    <PickRow label="Runs" value={String(flow.runCount)} disabled>
                      {null}
                    </PickRow>
                    <PickRow label="Last run" value={flow.lastRunAt ? formatInboxTime(flow.lastRunAt) : "Never run"} disabled>
                      {null}
                    </PickRow>
                  </PickGroup>
                  <RecordMenuActions>
                    <MenuAction
                      icon={<CopyIcon />}
                      onClick={() => {
                        setMenuOpen(false)
                        onDuplicate(flow.id)
                      }}
                    >
                      Duplicate
                    </MenuAction>
                    <MenuAction
                      icon={<Trash2Icon />}
                      destructive
                      onClick={() => {
                        setMenuOpen(false)
                        onDelete(flow)
                      }}
                    >
                      Delete flow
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
          <PanelCard storageId="video-flow-details" icon={<WorkflowIcon />} title="The flow">
            <FlowDetailsFields flow={flow} />
          </PanelCard>
          {/* Rows like every other right panel's, with the count in the heading: it said Runs three times
              (polish batch 12). */}
          <PanelCard storageId="video-flow-facts" icon={<HistoryIcon />} title="Runs" meta={flow.runCount}>
            <div className="grid gap-2">
              <DetailRows>
                <DetailRow label="Last run" value={flow.lastRunAt ? formatInboxTime(flow.lastRunAt) : "Never run"} />
              </DetailRows>
              {flow.problemCount ? (
                <p className="text-sm text-destructive">
                  Before it can run: {flow.problemCount === 1 ? "1 thing to fix" : `${flow.problemCount} things to fix`}. Edit flow marks them in red.
                </p>
              ) : null}
            </div>
          </PanelCard>
        </>
      }
      footer={
        // Side by side once the panel has room for both words, stacked
        // full width before that, as a page's Open and Edit page are.
        <div className="@container w-full">
          <div className="grid gap-2 @[15rem]:grid-cols-2 [&>*]:w-full">
            {runButton}
            <Button type="button" onClick={() => onEdit(flow.id)}>
              <SettingsIcon />
              Edit flow
            </Button>
          </div>
        </div>
      }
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
 * The flow's name and description, saved as they are typed. Shared with the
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
