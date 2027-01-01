import * as React from "react"
import type { PanelImperativeHandle } from "react-resizable-panels"

import {
  PanelReopenTab,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  WorkspacePanel,
} from "@/components/ui/resizable"
import { middleGutterClassName, ShowLeftPanelProvider, SideTogglesProvider } from "@/components/shared/three-panels"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  useBlankSpaceDoubleClick,
  usePanelCollapsed,
  usePanelFold,
  usePanelToggle,
} from "@/lib/layout/panel-collapse"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { sidePanelWidthsKey, useRememberedPanelLayout } from "@/lib/layout/panel-layout"
import { useRightPanelOpens } from "@/lib/layout/right-panel-opens"
import {
  DEFAULT_LEFT_PANEL_WIDTH,
  DEFAULT_RIGHT_PANEL_WIDTH,
  clampSidePanelWidth,
} from "@/lib/layout/styling-values"
import { useOptionalShellRuntime } from "@/components/shell/shell-layout"
import { useWideScreen } from "@/lib/layout/wide-screen"
import { PANEL_LAYOUT_KEY } from "@/lib/project/panel-keys"
import { cn } from "@/lib/utils"

type Side = { label: string; content: React.ReactNode; showLabel: string }

/**
 * Each side panel opens at the width Settings → Styling → Side panels sets,
 * 10% left and 12% right unless changed, and neither drags narrower than
 * that default, as on the shell's dashboards (`shared/three-panels.tsx`). The
 * middle takes the rest. A width dragged in this browser still wins, kept
 * under one key for every dashboard with the two widths added
 * (`sidePanelWidthsKey`), so a panel dragged or shut on one is the same on all
 * of them, a changed setting reaches every browser and Reset panels forgets them.
 */

/**
 * Project's three-panel screen: the four-panel dashboard without its bottom
 * panel, as Tyler asked for the project page, and used by My dashboard and
 * the Team dashboard too. The layout is the CRM screen's
 * (`crm-workspace.tsx`). The side panels collapse by being dragged shut or by
 * a double-click on blank space.
 * The page fills the screen and each panel scrolls on its own. From 1000 to
 * 1280px the list and the open record stand side by side, with the left panel
 * behind its own tab, and below that one panel shows at a time. All three stay
 * mounted, so switching tabs keeps each panel's own tab, scroll and loaded
 * lists instead of starting it over. A screen may add one
 * more tab there, after the left panel's, for a card that gets a tab of its
 * own on a phone, such as the site admin's Projects.
 */
export function ThreePanels({
  left,
  middle,
  right,
  showMiddleFor,
  showRightFor,
  keptRight,
  narrowTab,
  narrowStart = "middle",
  reopenInHeader = false,
  children,
}: {
  left: Side
  middle: { label: string; content: React.ReactNode }
  right: Side
  /**
   * On a narrow screen, each new value here switches to the middle panel's
   * tab: a task opened from the inbox or a notice shows at once.
   */
  showMiddleFor?: string
  /**
   * The same for the right panel: each new value switches to its tab, and
   * going back to nothing returns to the middle panel's tab, as closing the
   * project page's task does. On a wide screen each new value opens the right
   * panel when it is shut, and so does a click on the task already open.
   */
  showRightFor?: string
  /**
   * The task the address keeps while the page shows its notes or milestones.
   * Coming back to it leaves a shut right panel shut, and a narrow screen on
   * the list, since nobody clicked it.
   */
  keptRight?: string
  /** A fourth tab below 1280px, after the left panel's; the screen draws its content in no panel when wide. */
  narrowTab?: { label: string; content: React.ReactNode }
  /** The tab a narrow screen opens on; the site admin's My dashboard opens on its Daily card. */
  narrowStart?: "left" | "middle"
  /**
   * The middle's header draws the shell's `PanelReopenButton`s, so a shut
   * side panel comes back from there rather than from a knob on the middle's
   * edge (the shell's look since 8 Nov 2026). The side headers' own
   * `SidePanelCollapseButton`s work in this frame as in the shell's.
   */
  reopenInHeader?: boolean
  /** Windows that open over the screen. */
  children?: React.ReactNode
}) {
  const wide = useWideScreen()
  const [narrowView, setNarrowView] = React.useState<"left" | "middle" | "right" | "extra">(narrowStart)
  const [shownFor, setShownFor] = React.useState(showMiddleFor)
  if (showMiddleFor !== shownFor) {
    setShownFor(showMiddleFor)
    if (showMiddleFor) setNarrowView("middle")
  }
  const [kept, setKept] = React.useState(keptRight)
  const [rightFor, setRightFor] = React.useState(showRightFor)
  if (showRightFor !== rightFor) {
    setRightFor(showRightFor)
    if (showRightFor && showRightFor !== kept) setNarrowView("right")
    else if (narrowView === "right") setNarrowView("middle")
  }
  if (keptRight !== kept) setKept(keptRight)
  const leftRef = React.useRef<PanelImperativeHandle | null>(null)
  const rightRef = React.useRef<PanelImperativeHandle | null>(null)
  const styling = useOptionalShellRuntime()?.config.styling
  const leftWidth = clampSidePanelWidth(styling?.leftPanelWidth, DEFAULT_LEFT_PANEL_WIDTH)
  const rightWidth = clampSidePanelWidth(styling?.rightPanelWidth, DEFAULT_RIGHT_PANEL_WIDTH)
  const middleWidth = 100 - leftWidth - rightWidth
  const defaultLayout = React.useMemo(
    () => ({ left: leftWidth, middle: middleWidth, right: rightWidth }),
    [leftWidth, middleWidth, rightWidth]
  )
  const layout = useRememberedPanelLayout(sidePanelWidthsKey(PANEL_LAYOUT_KEY, leftWidth, rightWidth), defaultLayout)
  const leftState = usePanelCollapsed(leftRef)
  const rightState = usePanelCollapsed(rightRef)
  // Every fold and open slides over 240ms rather than snapping, as on the
  // shell's dashboards (`usePanelFold`).
  const { fold, className: foldingClassName } = usePanelFold()
  const snapLeft = usePanelToggle(leftRef)
  const snapRight = usePanelToggle(rightRef)
  const toggleLeft = React.useCallback(() => fold(snapLeft), [fold, snapLeft])
  const toggleRight = React.useCallback(() => fold(snapRight), [fold, snapRight])
  const leftDoubleClick = useBlankSpaceDoubleClick(toggleLeft)
  const rightDoubleClick = useBlankSpaceDoubleClick(toggleRight)
  // A task clicked always shows, as a record does on the shell's dashboards.
  const onMiddleClick = useRightPanelOpens({
    panelRef: rightRef,
    fold,
    wide,
    showNarrow: () => setNarrowView("right"),
    recordId: showRightFor,
    // A task just clicked is new to the address too, so it differs from the one kept there.
    quiet: Boolean(showRightFor) && showRightFor === kept,
  })
  const toggles = React.useMemo(
    () => ({
      left: toggleLeft,
      right: toggleRight,
      leftCollapsed: leftState.collapsed,
      rightCollapsed: rightState.collapsed,
    }),
    [toggleLeft, toggleRight, leftState.collapsed, rightState.collapsed]
  )

  const showLeft = React.useCallback(() => {
    if (!wide) {
      setNarrowView("left")
      return
    }
    const panel = leftRef.current
    if (panel?.isCollapsed()) fold(() => panel.expand())
  }, [wide, fold])

  if (!wide) {
    // From 1000px the list and its record are one view, with the others behind their own pills.
    const beside = narrowView === "middle" || narrowView === "right"
    const pills = (withRight: boolean, value: string, className: string) => (
      <Tabs value={value} onValueChange={(next) => setNarrowView(next as typeof narrowView)} className={className}>
        <TabsList>
          <TabsTrigger value="middle">{middle.label}</TabsTrigger>
          <TabsTrigger value="left">{left.label}</TabsTrigger>
          {narrowTab ? <TabsTrigger value="extra">{narrowTab.label}</TabsTrigger> : null}
          {withRight ? <TabsTrigger value="right">{right.label}</TabsTrigger> : null}
        </TabsList>
      </Tabs>
    )
    return (
      <ShowLeftPanelProvider value={showLeft}>
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          {pills(true, narrowView, "min-[1000px]:hidden")}
          {pills(false, beside ? "middle" : narrowView, "hidden min-[1000px]:flex")}
          <div className="flex min-h-0 flex-1" style={{ gap: pageGutter }}>
            {[
              { side: "middle", content: middle.content },
              { side: "left", content: left.content },
              ...(narrowTab ? [{ side: "extra", content: narrowTab.content }] : []),
              { side: "right", content: right.content },
            ].map(({ side, content }) => (
              <React.Fragment key={side}>
                {/* Flat mode takes the panels' own borders, so a line parts them. */}
                {side === "right" && beside ? (
                  <div aria-hidden className="hidden w-px bg-border min-[1000px]:in-data-[flat=true]:block" />
                ) : null}
                <WorkspacePanel
                  className={cn(
                    "min-w-0 flex-1 flex-col",
                    // A hidden panel is out of reach of the keyboard too.
                    narrowView === side ? "flex" : "hidden",
                    beside && (side === "middle" || side === "right") && "min-[1000px]:flex",
                    side === "right" && "min-[1000px]:w-80 min-[1000px]:flex-none",
                    side === "middle" && middleGutterClassName
                  )}
                  onClickCapture={side === "middle" ? onMiddleClick : undefined}
                >
                  {content}
                </WorkspacePanel>
              </React.Fragment>
            ))}
          </div>
          {children}
        </div>
      </ShowLeftPanelProvider>
    )
  }

  return (
    <ShowLeftPanelProvider value={showLeft}>
    <SideTogglesProvider value={toggles}>
    <div className="flex min-h-0 flex-1 flex-col">
      <ResizablePanelGroup
        groupRef={layout.groupRef}
        orientation="horizontal"
        className={cn("min-h-0 flex-1", foldingClassName)}
        onLayoutChanged={layout.onLayoutChanged}
      >
        <ResizablePanel
          id="left"
          panelRef={leftRef}
          collapsible
          collapsedSize="0%"
          defaultSize={`${leftWidth}%`}
          minSize={`${DEFAULT_LEFT_PANEL_WIDTH}%`}
          maxSize="36%"
          onResize={leftState.onResize}
        >
          <WorkspacePanel
            collapsed={leftState.collapsed}
            onDoubleClick={leftDoubleClick}
            className="flex flex-col"
          >
            {left.content}
          </WorkspacePanel>
        </ResizablePanel>
        <ResizableHandle gap collapsed={leftState.collapsed} />
        <ResizablePanel id="middle" defaultSize={`${middleWidth}%`} minSize="28%">
          {/* 24px at the middle's sides, its header and a table's first and last
              columns lining up (the shell's look since 8 Nov 2026). */}
          <WorkspacePanel className={cn("relative flex flex-col", middleGutterClassName)} onClickCapture={onMiddleClick}>
            {middle.content}
            {leftState.collapsed && !reopenInHeader ? (
              <PanelReopenTab side="left" label={left.showLabel} onClick={toggleLeft} />
            ) : null}
            {rightState.collapsed && !reopenInHeader ? (
              <PanelReopenTab side="right" label={right.showLabel} onClick={toggleRight} />
            ) : null}
          </WorkspacePanel>
        </ResizablePanel>
        <ResizableHandle gap collapsed={rightState.collapsed} />
        <ResizablePanel
          id="right"
          panelRef={rightRef}
          collapsible
          collapsedSize="0%"
          defaultSize={`${rightWidth}%`}
          minSize={`${DEFAULT_RIGHT_PANEL_WIDTH}%`}
          maxSize="36%"
          onResize={rightState.onResize}
        >
          <WorkspacePanel
            collapsed={rightState.collapsed}
            onDoubleClick={rightDoubleClick}
            className="flex flex-col"
          >
            {right.content}
          </WorkspacePanel>
        </ResizablePanel>
      </ResizablePanelGroup>
      {children}
    </div>
    </SideTogglesProvider>
    </ShowLeftPanelProvider>
  )
}
