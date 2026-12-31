import * as React from "react"
import {
  AlertCircleIcon,
  Loader2Icon,
  PlusIcon,
  StarIcon,
  Trash2Icon,
  WorkflowIcon,
} from "lucide-react"

import { InspectorNote } from "@/components/automations/inspector-card"
import { AutomationNodeIcon } from "@/components/automations/automation-node-icon"
import { RecordCollapseAll, RecordCollapseAllButton } from "@/components/shared/collapse-all"
import { DashboardCardTitleHeader } from "@/components/shared/dashboard-card-header"
import { RightPanelCover, useRightCover } from "@/components/shared/notes/page-cover"
import { Button } from "@/components/ui/button"
import { InlineError } from "@/components/ui/inline-error"
import { ScrollArea } from "@/components/ui/scroll-area"
import type {
  AutomationGraph,
  AutomationNode,
  AutomationValidationError,
} from "@/lib/automations/graph"
import {
  automationNodeFields,
  automationNodeIcon,
  automationNodeName,
  isSupportedNode,
} from "@/lib/automations/node-registry"
import { SidePanelCollapseButton } from "@/components/shared/three-panels"
import { cn } from "@/lib/utils"

export function AutomationInspector({
  className,
  automationId,
  selectedNode,
  graph,
  errors,
  favorite,
  savingFavorite,
  onNodeChange,
  onOpenNodeEditor,
  onToggleFavorite,
  onAddNode,
  onDeleteNode,
}: {
  /** Drawn as the Automations dashboard's right panel, with its cover and collapse button. */
  className?: string
  automationId?: string
  selectedNode: AutomationNode | null
  graph: AutomationGraph
  errors: AutomationValidationError[]
  favorite?: boolean
  savingFavorite?: boolean
  onNodeChange: (node: AutomationNode) => void
  onOpenNodeEditor?: (nodeId: string) => void
  onToggleFavorite?: () => void
  onAddNode?: (node: AutomationNode) => void
  onDeleteNode: (nodeId: string) => void
}) {
  const nodeErrors = selectedNode
    ? errors.filter((error) => error.nodeId === selectedNode.id)
    : errors
  // The panel is showing a node picked in the palette that has not been put on
  // the canvas yet — the only state where "Add node" is on offer.
  const previewing = Boolean(onAddNode)
  const { scrollRef, fades } = useScrollFades()
  const cover = useRightCover()

  return (
    <RecordCollapseAll>
    <div
      className={cn(
        "relative isolate flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-card",
        className
      )}
    >
      {/* The left page's cover carries on behind the header, as on every
          right panel in the design. */}
      <RightPanelCover />
      <div>
      <DashboardCardTitleHeader
        className={cover ? "border-b-transparent" : undefined}
        icon={
          selectedNode ? (
            <AutomationNodeIcon
              icon={automationNodeIcon(selectedNode)}
              className="size-4"
            />
          ) : (
            <WorkflowIcon className="size-4" />
          )
        }
        title={selectedNode ? automationNodeName(selectedNode) : "Automation"}
        meta={previewing ? "Not added yet" : undefined}
        action={
          <span className="ml-auto flex items-center gap-1">
          {selectedNode && onToggleFavorite ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`${favorite ? "Remove" : "Add"} ${automationNodeName(selectedNode)} ${favorite ? "from" : "to"} favorites`}
              aria-pressed={favorite}
              disabled={savingFavorite}
              onClick={onToggleFavorite}
              className={cn(favorite && "text-amber-500 dark:text-amber-400")}
            >
              {savingFavorite ? (
                <Loader2Icon className="size-4 animate-spin" />
              ) : (
                <StarIcon
                  className={cn("size-4", favorite && "fill-current")}
                />
              )}
            </Button>
          ) : null}
          <RecordCollapseAllButton />
          <SidePanelCollapseButton side="right" label="Hide the step" />
          </span>
        }
      />
      </div>
      <div ref={scrollRef} className="relative min-h-0 flex-1">
        <ScrollArea className="h-full">
          {/* One column the panel's own width, so a narrow right panel wraps
              the settings rather than running them past its edge. Its 16px is
              the panel gutter, so a card set to edge to edge reaches the side. */}
          <div data-side-panel-body="" className="grid grid-cols-[minmax(0,1fr)] gap-0 px-4 pt-0 pb-4 [--panel-gutter:1rem] [&_[data-slot=select-trigger]]:min-w-0 [&_[data-slot=select-trigger]]:max-w-full">
            {/* No line describing the step under its name: its settings say
                it (Tyler, 10 Nov 2026: "all these tooltips are not
                nesessary"). With no step picked, the panel says what to do. */}
            {selectedNode ? null : (
              <p className="text-xs text-muted-foreground">
                Select a node to view and edit its settings.
              </p>
            )}

            {nodeErrors.length > 0 ? (
              <InlineError className="mb-4 grid gap-1">
                <div className="mb-1 flex items-center gap-1.5 font-medium">
                  <AlertCircleIcon className="size-3.5" />
                  {selectedNode
                    ? "Fix this node"
                    : "Automation needs attention"}
                </div>
                <ul className="grid gap-1">
                  {nodeErrors.map((error, index) => (
                    <li
                      key={`${error.code}-${error.nodeId ?? error.edgeId ?? index}`}
                    >
                      {error.message}
                    </li>
                  ))}
                </ul>
              </InlineError>
            ) : null}

            {selectedNode ? (
              <NodeFields
                node={selectedNode}
                graph={graph}
                automationId={automationId}
                onChange={onNodeChange}
                onOpenEditor={
                  onOpenNodeEditor
                    ? () => onOpenNodeEditor(selectedNode.id)
                    : undefined
                }
              />
            ) : null}

            {selectedNode ? (
              <div className="grid grid-cols-2 gap-2">
                {onAddNode ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onAddNode(selectedNode)}
                  >
                    <PlusIcon className="size-4" />
                    Add node
                  </Button>
                ) : null}
                {/* A previewed node is not on the canvas, so there is nothing to
                    destroy — backing out only drops the preview. Both call the
                    same thing; only the word and the colour change, because a red
                    "Delete node" beside "Add node" reads as a threat it cannot
                    carry out. */}
                <Button
                  type="button"
                  variant={previewing ? "outline" : "destructive"}
                  size="sm"
                  className={cn(!previewing && "col-span-2")}
                  onClick={() => onDeleteNode(selectedNode.id)}
                >
                  {previewing ? null : <Trash2Icon className="size-4" />}
                  {previewing ? "Cancel" : "Delete node"}
                </Button>
              </div>
            ) : null}
          </div>
        </ScrollArea>
        {/* The panel is taller than most nodes' settings, so the fades only
            appear on the edge that actually has more content past it —
            a permanent fade over the first line reads as a rendering fault. */}
        <ScrollFade edge="top" show={fades.top} />
        <ScrollFade edge="bottom" show={fades.bottom} />
      </div>
    </div>
    </RecordCollapseAll>
  )
}

/** One edge's fade, painted over the scrolling content in the panel's colour. */
function ScrollFade({ edge, show }: { edge: "top" | "bottom"; show: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-x-0 h-8 transition-opacity duration-200",
        edge === "top"
          ? "top-0 bg-linear-to-b from-card to-transparent"
          : "bottom-0 bg-linear-to-t from-card to-transparent",
        show ? "opacity-100" : "opacity-0"
      )}
    />
  )
}

/**
 * Which edges of the panel have content hidden past them. The scrolling element
 * is Radix's viewport inside `ScrollArea`, which takes no ref of its own, so it
 * is found by its slot under the wrapper this returns a ref for.
 */
function useScrollFades() {
  const ref = React.useRef<HTMLDivElement>(null)
  const [fades, setFades] = React.useState({ top: false, bottom: false })

  React.useEffect(() => {
    const viewport = ref.current?.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]'
    )
    if (!viewport) return

    const update = () => {
      const { scrollTop, scrollHeight, clientHeight } = viewport
      setFades({
        top: scrollTop > 1,
        // A rounded-off pixel of overflow is not worth a fade.
        bottom: scrollTop + clientHeight < scrollHeight - 1,
      })
    }
    update()

    viewport.addEventListener("scroll", update, { passive: true })
    // The content grows and shrinks without a scroll — a card folding away, a
    // different node picked, the panel resized — so watch both boxes.
    const resize = new ResizeObserver(update)
    resize.observe(viewport)
    if (viewport.firstElementChild) resize.observe(viewport.firstElementChild)

    return () => {
      viewport.removeEventListener("scroll", update)
      resize.disconnect()
    }
  }, [])

  return { scrollRef: ref, fades }
}

/**
 * A node's settings panel comes from the node itself.
 *
 * Every node points at its own panel file — the shell's four and any an app
 * adds alike. There is no list here to keep in step, which is the point: this
 * is a shell file, and an app could never have added itself to such a list.
 */
function NodeFields({
  node,
  graph,
  automationId,
  onChange,
  onOpenEditor,
}: {
  node: AutomationNode
  graph: AutomationGraph
  automationId?: string
  onChange: (node: AutomationNode) => void
  onOpenEditor?: () => void
}) {
  if (!isSupportedNode(node)) {
    return (
      <InspectorNote>
        This step isn't available in this app, so it has no settings here. You
        can delete it; the rest of the flow is unaffected.
      </InspectorNote>
    )
  }
  const fields = automationNodeFields(node)
  if (!fields) return null
  // The panel is in its own file and arrives a moment later, so it needs
  // somewhere to wait. Nothing is drawn meanwhile: it is a local file on an
  // already-loaded page, so a spinner would flash and go rather than tell
  // anyone anything.
  //
  // `createElement` rather than `<Fields …>` because the registry hands the
  // component back rather than building it here, and the lint rule that catches
  // components made during a render cannot tell those two apart.
  return (
    <React.Suspense fallback={null}>
      {React.createElement(fields, {
        key: node.id,
        node,
        graph,
        automationId,
        onChange,
        onOpenEditor,
      })}
    </React.Suspense>
  )
}
