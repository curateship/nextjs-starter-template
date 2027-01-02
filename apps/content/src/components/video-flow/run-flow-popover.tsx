import * as React from "react"
import { Link } from "@tanstack/react-router"
import { PlayIcon, WorkflowIcon } from "lucide-react"

import { textLinkClassName } from "@/components/content-app/text-link"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { getFlowErrorMessage, listFlows, startFlowRun } from "@/lib/api/video/flow"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { plural } from "@/lib/format/plural"

/**
 * Run a flow inside a project: a popover under its button listing the flows,
 * as Create carousel's is under Add (Tyler, 28 Nov 2026: "Run a flow from
 * Add", and of where it opens, "In the project's Flow tab"). Pressing a flow
 * starts its run at once, remembering the project, so the run lists on the
 * project's Flow tab and Save picks the project first. Saving is still the
 * run's last step.
 *
 * `children` is what the popover sits under: Add's menu on Content, or the
 * Flow tab's own Run a flow button.
 */
export function RunFlowPopover({
  projectId,
  open,
  onOpenChange,
  onStarted,
  children,
}: {
  projectId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onStarted: (runId: string) => Promise<void> | void
  children: React.ReactNode
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {/* A box of its own to sit under, since a menu's button may draw no element it can measure. */}
      <PopoverAnchor className="inline-flex">{children}</PopoverAnchor>
      {/* As wide as Create video's and Create carousel's popovers. */}
      <PopoverContent side="bottom" align="end" className="grid w-80 max-w-[calc(100vw-1rem)] gap-3">
        {/* Mounted only while open, so each opening reads the flows afresh. */}
        {open ? <FlowChoices projectId={projectId} onStarted={onStarted} onClose={() => onOpenChange(false)} /> : null}
      </PopoverContent>
    </Popover>
  )
}

function FlowChoices({
  projectId,
  onStarted,
  onClose,
}: {
  projectId: string
  onStarted: (runId: string) => Promise<void> | void
  onClose: () => void
}) {
  const read = useLoad(listFlows, getFlowErrorMessage)
  const [run, busy] = useAsyncAction(getFlowErrorMessage)
  // No spinner while the run starts, as on Run (Tyler, 14 Nov 2026: "remove the loading indicator in the run
  // button"); a second press meanwhile is ignored, so it never starts two.
  const start = (flowId: string) => {
    if (busy) return
    void run(async () => {
      const { runId } = await startFlowRun(flowId, projectId)
      onClose()
      await onStarted(runId)
    })
  }
  const flows = read.data?.flows ?? null
  return (
    <>
      <div className="grid gap-0.5">
        <h3 className="text-sm font-medium">Run a flow</h3>
        <p className="text-xs text-muted-foreground">The run starts at once. Saving into this project is its last step.</p>
      </div>
      {flows === null ? (
        read.error ? (
          <ErrorRow message={read.error} onRetry={read.retry} />
        ) : (
          <LoadingRow label="Reading your flows" />
        )
      ) : flows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No flows yet. Build one on the{" "}
          <Link to="/admin/projects" search={{ section: "flow" }} className={textLinkClassName}>
            Flow
          </Link>{" "}
          row of the Projects dashboard.
        </p>
      ) : (
        <ScrollArea className="-mx-1" viewportClassName="max-h-72">
        <ul className="grid gap-0.5 px-1" aria-label="Your flows">
          {flows.map((flow) => (
            <li key={flow.id}>
              <Button
                type="button"
                variant="ghost"
                className="h-auto w-full justify-start gap-2 py-2 text-left font-normal"
                aria-label={`Run ${flow.name}`}
                onClick={() => start(flow.id)}
              >
                <WorkflowIcon className="text-muted-foreground" />
                <span className="grid min-w-0 flex-1">
                  <span className="truncate text-sm">{flow.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {flow.problemCount
                      ? `${flow.problemCount} ${plural(flow.problemCount, "thing", "things")} to fix first`
                      : `${flow.nodeCount} ${plural(flow.nodeCount, "step", "steps")}, run ${flow.runCount} ${plural(flow.runCount, "time", "times")}`}
                  </span>
                </span>
                <PlayIcon className="text-muted-foreground" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
        </ScrollArea>
      )}
    </>
  )
}
