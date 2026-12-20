import type * as React from "react"
import { Loader2Icon, type LucideIcon } from "lucide-react"

import { InspectorCard } from "@/components/shared/inspector-card"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useRunningFor } from "@/components/video-assets/use-time-so-far"
import { EditorPanelHeader } from "@/components/video-editor/editor-panel-header"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { formatClock } from "@/lib/video/timeline-utils"

/**
 * One tool in the Tools panel, every tool drawn the same way (Tyler, 8 Dec
 * 2026: "All of the tools have different Ui. We need to make it look
 * consistent"; tools-panel.md). The heading is the arrow back to the list and
 * the tool's name, and at most one thing at its right end that fits at the
 * panel's narrowest: Trim clips' count and Clip preview's Play (Tyler, 19 Dec
 * 2026, from his pictures of the two). A tool's main step is a `ToolRunButton` at the foot
 * of its card, never a footer (Tyler, 8 Dec 2026: "There's still footer
 * buttons that should be icons in the panel headers instead", then "the
 * icons in header need text too. also if it doesnt belong in the header then
 * put them in the card"). The body is a column of `ToolCard`s, and nothing
 * sits loose outside one.
 */
export function ToolPanelFrame({
  title,
  back,
  count,
  action,
  children,
}: {
  title: React.ReactNode
  back: { label: string; onClick: () => void }
  /** A count in a pill at the heading's right end, left out while there is no room for it. */
  count?: React.ReactNode
  /** One button at the heading's right end. It shows its icon alone until `@[17rem]/tool-heading`. */
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <>
      <div className="@container/tool-heading shrink-0">
        <EditorPanelHeader
          back={back}
          title={title}
          meta={count}
          metaPill
          action={action}
          // Closer together in a narrow panel, so "Clip preview" reads whole beside Play at the narrowest.
          className="@max-[17rem]/tool-heading:gap-1 @max-[17rem]/tool-heading:pl-2"
        />
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {/* Its cards sit as the rest of the editor's do: under the heading, one on the next, out to the panel's
            edges (Tyler, 9 Dec 2026: "left panels too", with a picture of Captions). */}
        <div data-side-panel-body="" className={"grid grid-cols-[minmax(0,1fr)] " + PANEL_GUTTER}>
          {children}
        </div>
      </ScrollArea>
    </>
  )
}

/**
 * A group inside a tool: the grey card that folds, as the editor's right panel
 * draws its groups (the UI standard; Tyler, 17 Oct 2026: "The card Ui should
 * be the same as the cards on the right panel (collapsible, gray bg etcc..)").
 * Its column never grows to its widest child, so a row of tabs or a long word
 * wraps in the panel instead of running past its edge.
 */
export function ToolCard({
  id,
  title,
  icon,
  description,
  solo = false,
  children,
}: {
  /** Names the card in the remembered open or shut state: `tools-<tool>-<group>`. */
  id: string
  title: string
  /** Before the title, as every card in the editor has one (Tyler, 9 Dec 2026: "left panel cards is missing icons"). */
  icon: React.ReactNode
  description?: React.ReactNode
  /**
   * The panel's only section just now: no grey box and no heading, its words
   * straight on the panel (Tyler, 17 Dec 2026, of the Subtitles panel's Lines
   * card: "subtitle tool panel dont need card", then "basically any panels
   * that only has one section").
   */
  solo?: boolean
  children?: React.ReactNode
}) {
  if (solo) {
    return (
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 pt-3.75">
        {description ? <p className="text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
        {children}
      </div>
    )
  }
  // The shell's card cuts its heading with "…"; a tool card's heading wraps to a second line instead, so "Add
  // from playhead" reads whole in the panel at its narrowest (Polish/15 Part 5).
  return (
    <div className="contents [&_[data-panel-card-heading]_.truncate]:whitespace-normal">
      <InspectorCard storageId={id} title={title} icon={icon} description={description}>
        {children ? <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">{children}</div> : null}
      </InspectorCard>
    </div>
  )
}

/**
 * A tool's main step, with its words, at the foot of the card whose settings
 * it uses, as Clip preview's Add sits in its card (Tyler, 8 Dec 2026: "the
 * icons in header need text too. also if it doesnt belong in the header then
 * put them in the card like some of the tools"). The words carry the price
 * where it costs. While it runs it turns and counts the time so far, as the
 * tool's tile in the list does. Never greyed while idle: a press that cannot
 * go ahead says why in a toast.
 */
export function ToolRunButton({
  label,
  Icon,
  running,
  runningLabel,
  onPress,
}: {
  /** What a press does, for example "Write them · about 3¢". */
  label: string
  Icon: LucideIcon
  running: boolean
  /** What it is doing, for example "Listening…". */
  runningLabel: string
  onPress: () => void
}) {
  const ms = useRunningFor(running)
  return (
    <Button type="button" className="w-full" disabled={running} onClick={onPress}>
      {running ? <Loader2Icon className="animate-spin" /> : <Icon />}
      <span className="min-w-0 truncate">{running ? `${runningLabel} ${formatClock(ms ?? 0)}` : label}</span>
    </Button>
  )
}
