import type * as React from "react"
import { Loader2Icon, type LucideIcon } from "lucide-react"

import { InspectorCard } from "@/components/shared/inspector-card"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { useRunningFor } from "@/components/video-assets/use-time-so-far"
import { EditorPanelHeader } from "@/components/video-editor/editor-panel-header"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { cn } from "@/lib/utils"
import { formatClock } from "@/lib/video/timeline-utils"

/**
 * One tool in the Tools panel, every tool drawn the same way (Tyler, 8 Dec
 * 2026: "All of the tools have different Ui. We need to make it look
 * consistent"; tools-panel.md). The heading is the arrow back to the list and
 * the tool's name, and at most one thing at its right end that fits at the
 * panel's narrowest: Trim clips' count and Clip preview's Play (Tyler, 19 Dec
 * 2026, from his pictures of the two). Subtitles and Description have icons there instead, each named on hover. The
 * main step of Captions, Tighten, Ads, Languages, End screen and Description is in the heading too, with its words
 * (`mainAction`; Tyler, 20 Dec 2026, from his pictures of them, End screen's on 26 Dec); Description's is under its icons. Any other
 * tool's main step is a `ToolRunButton` at the foot of its card, never a footer (Tyler, 8 Dec 2026: "There's still footer
 * buttons that should be icons in the panel headers instead", then "the
 * icons in header need text too. also if it doesnt belong in the header then
 * put them in the card"). The body is a column of `ToolCard`s, or of
 * `OutlinedCard`s in a `ToolBody` for the tools Tyler drew himself.
 */
export function ToolPanelFrame({
  title,
  back,
  count,
  action,
  mainAction,
  mainNote,
  longName = false,
  mainBelow = false,
  foot,
  children,
}: {
  title: React.ReactNode
  back: { label: string; onClick: () => void }
  /** A count in a pill at the heading's right end, left out while there is no room for it. */
  count?: React.ReactNode
  /** One button at the heading's right end, its icon alone until `@[17rem]/tool-heading`, or a few icons. */
  action?: React.ReactNode
  /**
   * The tool's main step with its words, at the heading's right end. While the panel is too narrow for both it and
   * the name, it has a row of its own under the heading. It is drawn once and moved by CSS, so a button that opens
   * a menu can be one.
   */
  mainAction?: React.ReactNode
  /** The main step's price on a line under it, until the heading has room for a `ToolRunButton` to carry it. */
  mainNote?: React.ReactNode
  /**
   * The name and the main step are too long to share the heading as early as the others do: the step goes up from
   * 20rem instead of 18rem, and its note keeps its own line at every width.
   */
  longName?: boolean
  /** The heading's right end holds icons (`action`), so the main step has its own row under it at every width. */
  mainBelow?: boolean
  /** One muted line that stays at the bottom of the panel while the body scrolls. */
  foot?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <>
      <div className="@container/tool-heading relative shrink-0">
        <EditorPanelHeader
          back={back}
          title={title}
          meta={count}
          metaPill="end"
          action={action}
          // Closer together in a narrow panel, so "Clip preview" reads whole beside Play at the narrowest.
          className="@max-[17rem]/tool-heading:gap-1 @max-[17rem]/tool-heading:pl-2"
        />
        {mainAction ? (
          <div
            // Over the heading's right end: 12px in from its edges, as the heading's own buttons are.
            className={cn(
              "px-3.75 pt-3.75",
              !mainBelow &&
                (longName
                  ? "@[20rem]/tool-heading:absolute @[20rem]/tool-heading:top-3 @[20rem]/tool-heading:right-3 @[20rem]/tool-heading:p-0"
                  : "@[18rem]/tool-heading:absolute @[18rem]/tool-heading:top-3 @[18rem]/tool-heading:right-3 @[18rem]/tool-heading:p-0")
            )}
          >
            {mainAction}
          </div>
        ) : null}
        {mainNote ? (
          <p
            className={cn(
              "px-3.75 pt-1.5 text-center text-xs text-muted-foreground",
              !mainBelow &&
                (longName
                  ? "@[20rem]/tool-heading:text-right"
                  : "@[18rem]/tool-heading:text-right @[21rem]/tool-heading:hidden")
            )}
          >
            {mainNote}
          </p>
        ) : null}
      </div>
      <ScrollArea className="min-h-0 flex-1">
        {/* Its cards sit as the rest of the editor's do: under the heading, one on the next, out to the panel's
            edges (Tyler, 9 Dec 2026: "left panels too", with a picture of Captions). */}
        <div data-side-panel-body="" className={"grid grid-cols-[minmax(0,1fr)] " + PANEL_GUTTER}>
          {children}
        </div>
      </ScrollArea>
      {foot ? <p className="shrink-0 border-t px-3.75 py-3 text-sm leading-relaxed text-muted-foreground">{foot}</p> : null}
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

/** The column an `OutlinedCard` tool's body is, a little wider than the gutter while the panel is narrow. */
export function ToolBody({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container/tool-body">
      <div className="-mx-1 grid grid-cols-[minmax(0,1fr)] gap-3.75 pt-3.75 @[16rem]/tool-body:mx-0">{children}</div>
    </div>
  )
}

/** The space at an `OutlinedCard`'s sides, for what goes inside it. Read inside a `@container/tool-body`. */
export const OUTLINED_CARD_X = "px-3 @[16rem]/tool-body:px-4"

/**
 * A white card with an outline: its name with something at its right end, and
 * a line under them. Drawn from Tyler's pictures of Clip preview (19 Dec 2026),
 * Captions, Ads and Tighten (20 Dec 2026; Languages follows them), so it has no icon and doesn't fold
 * as a `ToolCard` does. The outline is the shared Card's, so Settings → Styling →
 * Spacing & borders sets it. Its contents bring their own space at the sides
 * (`OUTLINED_CARD_X`).
 */
export function OutlinedCard({
  title,
  count,
  description,
  side,
  foot,
  children,
}: {
  title: string
  /** How many things are in it, in a grey pill after the name. */
  count?: number
  description?: string
  side?: React.ReactNode
  /** One muted line on a grey band at the card's foot. */
  foot?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Card className="min-w-0 gap-0 py-0">
      <div className={cn("flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b py-3", OUTLINED_CARD_X)}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-semibold">{title}</h2>
            {count === undefined ? null : (
              <span className="rounded-full bg-muted px-2 text-xs leading-5 font-medium tabular-nums">{count}</span>
            )}
          </div>
          {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        </div>
        {side}
      </div>
      {children}
      {foot ? <p className={cn("bg-muted/50 py-2.5 text-xs text-muted-foreground", OUTLINED_CARD_X)}>{foot}</p> : null}
    </Card>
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
  price,
  Icon,
  running,
  runningLabel,
  timeAlone = false,
  onPress,
}: {
  /** What a press does, for example "Make them · about 3¢". */
  label: string
  /**
   * The price in quieter letters after the label, for example "about 3¢", when the label doesn't carry it. For a
   * frame's `mainAction`: under 21rem it gives way to the frame's `mainNote`.
   */
  price?: string | null
  Icon?: LucideIcon
  running: boolean
  /** What it is doing, for example "Listening…". */
  runningLabel: string
  /** While it runs, only the time is drawn and the words are read out, for a frame whose `mainNote` says them. */
  timeAlone?: boolean
  onPress: () => void
}) {
  const ms = useRunningFor(running)
  return (
    <Button type="button" className="w-full" disabled={running} onClick={onPress}>
      {running ? <Loader2Icon className="animate-spin" /> : Icon ? <Icon /> : null}
      <span className="min-w-0 truncate tabular-nums">
        {running && timeAlone ? <span className="sr-only">{runningLabel} </span> : null}
        {running ? (timeAlone ? formatClock(ms ?? 0) : `${runningLabel} ${formatClock(ms ?? 0)}`) : label}
        {!running && price ? <span className="hidden font-normal opacity-70 @[21rem]/tool-heading:inline">{` · ${price}`}</span> : null}
      </span>
    </Button>
  )
}
