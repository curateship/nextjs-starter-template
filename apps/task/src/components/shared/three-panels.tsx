import * as React from "react"
import {
  PanelLeftCloseIcon,
  PanelLeftDashedIcon,
  PanelRightCloseIcon,
  PanelRightDashedIcon,
  type LucideIcon,
} from "lucide-react"
import type { PanelImperativeHandle } from "react-resizable-panels"

import { dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { Button } from "@/components/ui/button"

import {
  PanelReopenTab,
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
  WorkspacePanel,
} from "@/components/ui/resizable"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useDashboardPlace } from "@/lib/layout/dashboard-place"
import {
  useBlankSpaceDoubleClick,
  usePanelCollapsed,
  usePanelFold,
  usePanelToggle,
} from "@/lib/layout/panel-collapse"
import { sidePanelWidthsKey, useRememberedPanelLayout } from "@/lib/layout/panel-layout"
import { useRightPanelOpens } from "@/lib/layout/right-panel-opens"
import {
  DEFAULT_LEFT_PANEL_WIDTH,
  DEFAULT_RIGHT_PANEL_WIDTH,
  clampSidePanelWidth,
} from "@/lib/layout/styling-values"
import { useOptionalShellRuntime } from "@/components/shell/shell-layout"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { useWideScreen } from "@/lib/layout/wide-screen"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { cn } from "@/lib/utils"

type Side = { label: string; content: React.ReactNode; showLabel: string }

/** The panels that keep their pixels when the left menu folds. */
const SIDE_PANELS = ["left", "right"] as const

/**
 * A side panel's narrowest and widest sizes, as a share of the frame measured
 * when the dashboard opens and again only when the window itself is resized.
 * Folding the left menu widens the frame but leaves these in pixels. As
 * shares of the frame, they grew with it: a panel at its narrowest was pushed
 * wider, from 124 to 136 pixels, and stayed there once the menu came back
 * (Tyler, 16 Nov 2026: "it still does it but less"). Until the frame is
 * measured they stay plain shares.
 */
function useSideSizeBasis(elementRef: React.RefObject<HTMLDivElement | null>, wide: boolean) {
  const [basis, setBasis] = React.useState(0)
  useEffectBeforePaint(() => {
    const element = elementRef.current
    if (!wide || !element) return
    const measure = () => setBasis(element.offsetWidth)
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [elementRef, wide])
  return React.useCallback(
    (percent: number) => (basis > 0 ? `${(basis * percent) / 100}px` : `${percent}%`),
    [basis]
  )
}

/**
 * What a panel's header can reach: the press that shuts or opens each side,
 * and whether each is shut, on a wide screen only.
 */
const SideToggles = React.createContext<{
  left: () => void
  right: () => void
  leftCollapsed: boolean
  rightCollapsed: boolean
} | null>(null)

/**
 * For an app's own three-panel frame, such as Project's, which keeps
 * features this one has not got: it provides the same presses and states, so
 * `PanelReopenButton` and `SidePanelCollapseButton` work in it unchanged.
 */
export const SideTogglesProvider = SideToggles.Provider

/**
 * Brings the left panel into view, wide or narrow: opens it when shut, and on
 * a narrow screen switches to it. A widget's Manage widgets uses it before
 * opening the left panel's ⋮ (Tyler, 10 Nov 2026). Null outside a frame.
 */
const ShowLeftPanel = React.createContext<(() => void) | null>(null)

/** For an app's own frame, such as Trade's dashboard, to provide the same. */
export const ShowLeftPanelProvider = ShowLeftPanel.Provider

export function useShowLeftPanel() {
  return React.useContext(ShowLeftPanel)
}

/**
 * What opens the right panel while a wide screen has it shut, and null
 * otherwise. For a list whose open row goes to a page of its own on a click:
 * while the panel is shut that click shows it instead, and the next one goes
 * in. The frame opens it for a row; a line on a map, which the frame can't
 * hear, calls this. Only something drawn inside the frame can read it, so in
 * the component that draws the frame it is always null.
 */
export function useShutRightPanel(): (() => void) | null {
  const toggles = React.useContext(SideToggles)
  return toggles?.rightCollapsed ? toggles.right : null
}

/**
 * In the middle panel's header, the button that brings a shut side panel
 * back, in place of the knob on the middle's edge (Tyler, 8 Nov 2026: "Put
 * the uncollapse icon here ... and remove this knob", with Lucide's
 * PanelLeftDashed and PanelRightDashed). Nothing while that side is open, or
 * on a narrow screen. The left one goes first in the header, the right one
 * last; the frame takes the knobs away when given `reopenInHeader`.
 */
export function PanelReopenButton({ side, label }: { side: "left" | "right"; label: string }) {
  const toggles = React.useContext(SideToggles)
  if (!toggles || !(side === "left" ? toggles.leftCollapsed : toggles.rightCollapsed)) return null
  const Icon = side === "left" ? PanelLeftDashedIcon : PanelRightDashedIcon
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      className={side === "left" ? "-ml-1 shrink-0 rounded-lg" : "-mr-1 shrink-0 rounded-lg"}
      onClick={toggles[side]}
    >
      <Icon className="size-4" />
    </Button>
  )
}

/**
 * The start of a middle panel's header on a dashboard of sections (the Admin
 * dashboard's and the CRM's): the button that reopens a shut left panel, then
 * the section's icon and name (Tyler, 8 Nov 2026: "Every panel needs an
 * icon"). A header holding tabs draws those instead and has no icon
 * ("dashboards with middle header tabs does not [need] icon").
 */
export function MiddleHeading({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <span className="flex min-w-0 shrink items-center gap-2">
      <PanelReopenButton side="left" label="Show the menu" />
      <span aria-hidden className="ml-1 flex shrink-0 text-muted-foreground [&_svg]:size-4">
        <Icon />
      </span>
      <h2 className={cn("min-w-0 shrink truncate", dashboardCardHeadingClassName)}>{label}</h2>
    </span>
  )
}

/**
 * 24px at a middle panel's left and right (Tyler, 8 Nov 2026: "Add more
 * padding on left and right side for middle panel"): its header (20px, its
 * first icon or tab 4px in) and a table's first and last columns, so they
 * line up. Set on the box round the middle's content.
 *
 * A price chart is left out. The chart library lays its drawing out as a
 * table, so the padding pushed its candles 24px right of everything drawn
 * over them, and a trade's arrows sat beside their candle instead of on it
 * (Tyler, 11 Nov 2026: "the arrow is floating outside of its trade candle").
 */
export const middleGutterClassName = [
  "[&_[data-slot=dashboard-card-header]]:px-5",
  "[&_td:first-child:not(.tv-lightweight-charts_td)]:!pl-6 [&_th:first-child]:!pl-6",
  "[&_td:last-child:not(.tv-lightweight-charts_td)]:!pr-5 [&_th:last-child]:!pr-5",
].join(" ")

/**
 * The collapse button at a side panel header's outer edge (the Admin 3 panel
 * design, Tyler, 7 Nov 2026: "add a collasible icon here to collapse the left
 * panel", then the same for the right). It shuts the panel as a double-click
 * on its blank space does. The left one goes first in its header with
 * `-ml-1`, the right one last with `-mr-1`, so the drawn icon sits 16px from
 * the panel's edge. A narrow screen shows one panel at a time and draws none.
 */
export function SidePanelCollapseButton({ side, label }: { side: "left" | "right"; label: string }) {
  const toggles = React.useContext(SideToggles)
  if (!toggles) return null
  const Icon = side === "left" ? PanelLeftCloseIcon : PanelRightCloseIcon
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      className={side === "left" ? "-ml-1 shrink-0 rounded-lg" : "-mr-1 shrink-0 rounded-lg"}
      onClick={toggles[side]}
    >
      <Icon className="size-4" />
    </Button>
  )
}

/** A middle with no card: its content sits straight on the page. */
function BareMiddle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="bare-middle" className={cn("h-full min-h-0", className)} {...props} />
}

/**
 * The three-column dashboard every app shares (UI standard, "Three-column
 * dashboards"): the left opens at 10% and the right at 12%, the middle
 * taking the other 78% (Tyler, 9 Nov 2026: "default 14% on left and 16% on
 * right", then "Set left side panel narrowest default to 10%"; 10 Nov 2026:
 * "the right panel width 16px is default. Make default 12px"), unless Settings → Styling → Side panels sets wider ones. Neither
 * side drags narrower than its default ("cannot go lower than that"), nor
 * wider than 36%. It started as Project's
 * project page and moved here for Contacts on 19 Oct 2026. The side panels
 * collapse by being dragged shut or by a double-click on blank space, come
 * back from a tab on the middle panel's edge, and their widths are remembered
 * in this browser under `layoutKey`, one of `panelLayoutKey`. The page fills
 * the screen and each panel scrolls on its own. Under 1280px the left panel
 * goes behind a pill, and the list and its record stay side by side down to
 * 1000px, a tablet on its side (Tyler's polish pick, 31 Dec 2026). Under that
 * one panel shows at a time, with a pill for each. All three stay mounted, so
 * switching keeps each panel's own tab and loaded lists instead of starting it
 * over.
 *
 * `place` is not optional: every three-column dashboard goes back to where it
 * was and opens its first row on arrival (`useDashboardPlace`).
 */
export function ThreePanels({
  layoutKey,
  place,
  left,
  middle,
  right,
  showMiddleFor,
  showRightFor,
  reopenInHeader = false,
  children,
}: {
  layoutKey: string
  /**
   * Where the dashboard was, kept under `key`, one of `panelLayoutKey`'s
   * `…Place` keys: the route's own search, and the ids of the list's rows as
   * shown, first row first. The open record must be `?open=` and
   * `showRightFor` its id. `ready` is false while the rows shown are still
   * the ones from before the address changed, for a list the screen loads
   * itself rather than through the route's loader.
   */
  place: {
    key: string
    search: Record<string, unknown>
    ids: string[]
    ready?: boolean
    /** On a dashboard of sections in one frame, the one showing: a new one opens its first row. */
    section?: string
  }
  left: Side
  /**
   * `bare` draws the middle with no card of its own, its content straight on
   * the page, as the Admin dashboard's Overview widgets are.
   */
  middle: { label: string; content: React.ReactNode; bare?: boolean }
  /**
   * Left out, the dashboard has two panels: the left one and the middle,
   * which takes the right one's room (Tyler, 8 Nov 2026, of Admin's
   * Overview: "Remove the right panel for overview dashboard").
   */
  right?: Side
  /**
   * On a narrow screen, each new value here switches to the middle panel's
   * pill: a list picked in the left panel shows at once.
   */
  showMiddleFor?: string
  /**
   * The same for the right panel: each new value switches to its pill, and
   * going back to nothing returns to the middle one, as closing the open
   * record does. On a wide screen each new value opens the right panel when
   * it is shut, and so does a click on the open row (`useRightPanelOpens`).
   */
  showRightFor?: string
  /**
   * The middle's header draws `PanelReopenButton`s, so a shut side panel
   * comes back from there rather than from a knob on the middle's edge. Off,
   * the knobs stay, as on a middle with no header of its own.
   */
  reopenInHeader?: boolean
  /** Windows that open over the screen. */
  children?: React.ReactNode
}) {
  const wide = useWideScreen()
  const [narrowView, setNarrowView] = React.useState<"left" | "middle" | "right">("middle")
  const [shownFor, setShownFor] = React.useState(showMiddleFor)
  if (showMiddleFor !== shownFor) {
    setShownFor(showMiddleFor)
    if (showMiddleFor) setNarrowView("middle")
  }
  const [rightFor, setRightFor] = React.useState(showRightFor)
  // A record the dashboard opened by itself on arrival. Nobody pressed it, so
  // a narrow screen stays on the list rather than jumping to it.
  const [quietRight, setQuietRight] = React.useState<string>()
  const openedQuietly = Boolean(showRightFor) && showRightFor === quietRight
  if (showRightFor !== rightFor) {
    setRightFor(showRightFor)
    if (openedQuietly) setQuietRight(undefined)
    else if (showRightFor && right) setNarrowView("right")
    else if (narrowView === "right") setNarrowView("middle")
  }
  useDashboardPlace({
    placeKey: place.key,
    search: place.search,
    ids: place.ids,
    ready: place.ready,
    section: place.section,
    onQuietOpen: setQuietRight,
  })
  const leftRef = React.useRef<PanelImperativeHandle | null>(null)
  const rightRef = React.useRef<PanelImperativeHandle | null>(null)
  // The side panels' opening widths from Settings → Styling → Side panels
  // (Tyler, 9 Nov 2026): 10% left and 12% right unless changed, and
  // neither drags narrower than that.
  const styling = useOptionalShellRuntime()?.config.styling
  const leftWidth = clampSidePanelWidth(styling?.leftPanelWidth, DEFAULT_LEFT_PANEL_WIDTH)
  const rightWidth = clampSidePanelWidth(styling?.rightPanelWidth, DEFAULT_RIGHT_PANEL_WIDTH)
  const middleWidth = 100 - leftWidth - (right ? rightWidth : 0)
  // A width a browser remembers outranks the default, so every pair of
  // widths gets a key of its own, as `panelLayoutKey` bumps its number when
  // a default moves. Widths dragged under the old 16% default, kept under
  // the plain key, are left behind with it (9 Nov 2026).
  const widthsKey = sidePanelWidthsKey(layoutKey, leftWidth, right ? rightWidth : 0)
  const defaultLayout = React.useMemo(
    () => ({ left: leftWidth, middle: middleWidth, ...(right ? { right: rightWidth } : {}) }),
    [leftWidth, middleWidth, rightWidth, right]
  )
  const layout = useRememberedPanelLayout(widthsKey, defaultLayout, { keepPixels: SIDE_PANELS })
  const sideSize = useSideSizeBasis(layout.elementRef, wide)
  const leftState = usePanelCollapsed(leftRef)
  const rightState = usePanelCollapsed(rightRef)
  // Every fold and open slides rather than snapping (`usePanelFold`).
  const { fold, className: foldingClassName } = usePanelFold()
  const snapLeft = usePanelToggle(leftRef)
  const snapRight = usePanelToggle(rightRef)
  const toggleLeft = React.useCallback(() => fold(snapLeft), [fold, snapLeft])
  const toggleRight = React.useCallback(() => fold(snapRight), [fold, snapRight])
  const leftDoubleClick = useBlankSpaceDoubleClick(toggleLeft)
  const rightDoubleClick = useBlankSpaceDoubleClick(toggleRight)
  const hasRight = Boolean(right)
  const toggles = React.useMemo(
    () => ({
      left: toggleLeft,
      right: toggleRight,
      leftCollapsed: leftState.collapsed,
      rightCollapsed: hasRight && rightState.collapsed,
    }),
    [toggleLeft, toggleRight, leftState.collapsed, rightState.collapsed, hasRight]
  )
  // A record clicked always shows: a shut right panel opens for it.
  const onMiddleClick = useRightPanelOpens({
    panelRef: rightRef,
    fold,
    wide,
    showNarrow: hasRight ? () => setNarrowView("right") : undefined,
    recordId: showRightFor,
    quiet: openedQuietly,
    ready: place.ready,
  })

  const showLeft = React.useCallback(() => {
    if (!wide) {
      setNarrowView("left")
      return
    }
    const panel = leftRef.current
    if (panel?.isCollapsed()) fold(() => panel.expand())
  }, [wide, fold])

  if (!wide) {
    const views = [
      { key: "middle", label: middle.label },
      { key: "left", label: left.label },
      ...(right ? [{ key: "right", label: right.label }] : []),
    ]
    // From 1000px the list and its record are one view, with the left panel behind the other pill.
    const beside = Boolean(right) && narrowView !== "left"
    const pills = (shown: typeof views, value: string, className?: string) => (
      <Tabs value={value} onValueChange={(next) => setNarrowView(next as typeof narrowView)} className={className}>
        <TabsList>
          {shown.map((view) => (
            <TabsTrigger key={view.key} value={view.key}>
              {view.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    )
    return (
      <ShowLeftPanel.Provider value={showLeft}>
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          {pills(views, narrowView, right && "min-[1000px]:hidden")}
          {right ? pills(views.slice(0, 2), beside ? "middle" : "left", "hidden min-[1000px]:flex") : null}
          <div className="flex min-h-0 flex-1" style={{ gap: pageGutter }}>
            {(["middle", "left", "right"] as const).map((side) => {
              if (side === "right" && !right) return null
              const Box = side === "middle" && middle.bare ? BareMiddle : WorkspacePanel
              return (
                <React.Fragment key={side}>
                  {/* Flat mode takes the panels' own borders, so a line parts them. */}
                  {side === "right" && beside ? <div aria-hidden className="hidden w-px bg-border min-[1000px]:in-data-[flat=true]:block" /> : null}
                  <Box
                    className={cn(
                      "min-w-0 flex-1 flex-col",
                      // A hidden panel is out of reach of the keyboard too.
                      narrowView === side ? "flex" : "hidden",
                      beside && side !== "left" && "min-[1000px]:flex",
                      side === "right" && "min-[1000px]:w-80 min-[1000px]:flex-none"
                    )}
                    onClickCapture={side === "middle" ? onMiddleClick : undefined}
                  >
                    {side === "middle" ? middle.content : side === "left" ? left.content : right?.content}
                  </Box>
                </React.Fragment>
              )
            })}
          </div>
          {children}
        </div>
      </ShowLeftPanel.Provider>
    )
  }

  return (
    <ShowLeftPanel.Provider value={showLeft}>
    <SideToggles.Provider value={toggles}>
    <div className="flex min-h-0 flex-1 flex-col">
      <ResizablePanelGroup
        groupRef={layout.groupRef}
        elementRef={layout.elementRef}
        orientation="horizontal"
        className={cn("min-h-0 flex-1", foldingClassName)}
        onLayoutChanged={layout.onLayoutChanged}
      >
        <ResizablePanel
          id="left"
          panelRef={leftRef}
          collapsible
          collapsedSize="0%"
          // Folding the left menu, or any change in the window's width, goes
          // to the middle. The side panels keep the widths set for them
          // (Tyler, 16 Nov 2026: "when i collapse the sidebar. The left panel
          // changes the width I set it as, it expands about 10%").
          groupResizeBehavior="preserve-pixel-size"
          defaultSize={`${leftWidth}%`}
          minSize={sideSize(DEFAULT_LEFT_PANEL_WIDTH)}
          maxSize={sideSize(36)}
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
          {React.createElement(
            middle.bare ? BareMiddle : WorkspacePanel,
            { className: "relative flex flex-col", onClickCapture: onMiddleClick },
            middle.content,
            leftState.collapsed && !reopenInHeader ? (
              <PanelReopenTab key="reopen-left" side="left" label={left.showLabel} onClick={toggleLeft} />
            ) : null,
            right && rightState.collapsed && !reopenInHeader ? (
              <PanelReopenTab key="reopen-right" side="right" label={right.showLabel} onClick={toggleRight} />
            ) : null
          )}
        </ResizablePanel>
        {right ? (
          <>
            <ResizableHandle gap collapsed={rightState.collapsed} />
            <ResizablePanel
              id="right"
              panelRef={rightRef}
              collapsible
              collapsedSize="0%"
              groupResizeBehavior="preserve-pixel-size"
              defaultSize={`${rightWidth}%`}
              minSize={sideSize(DEFAULT_RIGHT_PANEL_WIDTH)}
              maxSize={sideSize(36)}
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
          </>
        ) : null}
      </ResizablePanelGroup>
      {children}
    </div>
    </SideToggles.Provider>
    </ShowLeftPanel.Provider>
  )
}
