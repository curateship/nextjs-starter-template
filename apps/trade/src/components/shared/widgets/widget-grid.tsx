import * as React from "react"

import { AdditionBoundary } from "@/components/shared/widgets/addition-boundary"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetColumnHandle, WidgetHeightHandle } from "@/components/shared/widgets/widget-edge-handle"
import { EmptySpot, WidgetMenu, type Spot } from "@/components/shared/widgets/widget-menus"
import { ScrollArea } from "@/components/ui/scroll-area"
import { pageGutter } from "@/lib/layout/shell-gutter"
import type { AdminAddition, AdminAdditionProps } from "@/lib/admin-dashboard/admin-additions"
import {
  appWidgetId,
  columnShares,
  columnsLineUp,
  columnTracks,
  columnVariable,
  offeredWidgets,
  setColumnShares,
  setTopShare,
  shareIndex,
  SHELL_WIDGET_IDS,
  topShares,
  topShareVariable,
  type WidgetBoard,
  type WidgetLayout,
  type WidgetRowName,
  type WidgetSource,
} from "@/lib/admin-dashboard/overview-widgets"
import type { AnalyticsRange } from "@/lib/analytics/range"
import { appAdminWidgets, appCrmWidgets } from "@/lib/app-options"
import { cn } from "@/lib/utils"

/** The columns' own widths, from `columnTracks`. */
const TRACKS = "@3xl:[grid-template-columns:var(--widget-tracks)]"

/** A share of the height, with at least 11rem left for itself and for the one it shares with. */
const OWN_HEIGHT =
  "@3xl:h-[calc((100%-var(--widget-gap))*var(--widget-share))] @3xl:max-h-[calc(100%-var(--widget-gap)-11rem)] @3xl:min-h-44"

/**
 * An Overview of widgets in up to two rows (Tyler, 8 Nov 2026: "I want top
 * row to have 2 col and bottom row to have 3 col (2 row max)"), straight on
 * the dashboard beside the left panel, with no panel or header of its own.
 * The Admin dashboard's Overview and the CRM's both draw this; each says
 * which it is (`board`), for its own layout and its own widgets. An app's own
 * dashboard passes `offer` instead, its own list of widgets, and draws every
 * one of them with `drawWidget`: it has no app widgets loaded by key.
 *
 * - **Wide:** the rows share the height, so the whole of Overview fits with
 *   no page scroll, and a long list scrolls inside its own card ("Fill the
 *   panel"). Dragging a top widget's bottom edge makes that widget taller and
 *   the one under it shorter (Tyler, 26 Dec 2026: "I want to be able to drag
 *   vertically ... to change the height of the widget", "just that widget").
 *   With different numbers of columns in the two rows, the whole row moves.
 *   Dragging the gap between two columns moves the whole column, top and
 *   bottom (same day: "just make it drag whole col"). With different numbers
 *   no column runs through both rows, so each row's columns move on their own.
 * - **Narrow, or a phone:** one widget under another at its own height, and
 *   Overview scrolls. There is nothing to drag.
 *
 * A spot holding a widget draws `drawWidget`'s card, or the app's widget of
 * that id; an empty one is pressed to add a widget there.
 */
export function WidgetGrid({
  layout,
  days,
  onChange,
  drawWidget,
  ...source
}: WidgetSource & {
  layout: WidgetLayout
  /** The range handed to the app's widgets; not used with `offer`. */
  days?: AnalyticsRange
  onChange: (layout: WidgetLayout) => void
  /** The dashboard's own widgets; null for an id that is not one, which is then the app's. */
  drawWidget?: (id: string, menu: WidgetMenuProps) => React.ReactNode | null
}) {
  const names: WidgetRowName[] = layout.bottom.columns > 0 ? ["top", "bottom"] : ["top"]
  const rows = names.map((name) => ({ name, ...layout[name] }))
  const twoRows = rows.length === 2
  // One set of columns for the whole grid, or one for each row.
  const oneSet = columnsLineUp(layout)
  const shares = topShares(layout)
  const shareStyle = Object.fromEntries(shares.map((share, index) => [topShareVariable(index), share / 100]))
  const columnStyle = (name: WidgetRowName) => {
    const widths = columnShares(layout, name)
    return {
      "--widget-tracks": columnTracks(widths.length),
      ...Object.fromEntries(widths.map((share, index) => [columnVariable(index), `${share}fr`])),
    }
  }
  const heightStyle = (name: WidgetRowName, index: number) => {
    const share = `var(${topShareVariable(shareIndex(layout, index))})`
    return { "--widget-share": name === "top" ? share : `(1 - ${share})` }
  }
  const nameOf = (id: string | null, index: number) =>
    offeredWidgets(source).find((choice) => choice.id === id)?.label ?? `top spot ${index + 1}`
  return (
    // Stacked on a narrow dashboard, the cards scroll in the shared scroll
    // area. Wide, the grid is exactly the box's height, so nothing scrolls:
    // the viewport's inner box is given the height for `h-full` to read. Only
    // a window too short for two 11rem widgets scrolls. 11rem is a card's
    // heading and the biggest figures any widget puts under it.
    <ScrollArea className="@container min-h-0 flex-1" viewportClassName="@3xl:[&>div]:h-full">
      <div
        data-widget-grid=""
        data-widget-columns={oneSet ? "" : undefined}
        style={
          {
            gap: pageGutter,
            "--widget-gap": pageGutter,
            ...shareStyle,
            ...(oneSet ? columnStyle("top") : {}),
          } as React.CSSProperties
        }
        className={cn(
          // The site's gutter between the cards, from Settings → Styling, the
          // same gap the panels keep between themselves (Tyler, 8 Nov 2026:
          // "the widgets doesnt follow the gutter settings"), and none round
          // them: the cards' own edges line up with the left panel's.
          "grid grid-cols-[minmax(0,1fr)] @3xl:h-full @3xl:grid-rows-[minmax(0,1fr)]",
          oneSet && TRACKS,
          twoRows && "@3xl:min-h-[calc(22rem+var(--widget-gap))]"
        )}
      >
        {rows.map((row) => (
          // Wide, with the columns lined up, a row is not a box: every widget
          // sits straight in the grid's one row, a top one hanging from its
          // top and a bottom one standing on its foot, so each can have a
          // height of its own and neither row covers the other. With different
          // numbers of columns the row is the box that hangs or stands, with
          // columns of its own.
          <div
            key={row.name}
            data-widget-columns={oneSet ? undefined : ""}
            style={
              {
                gap: pageGutter,
                ...(oneSet ? {} : { ...columnStyle(row.name), ...heightStyle(row.name, 0) }),
              } as React.CSSProperties
            }
            className={cn(
              "grid grid-cols-[minmax(0,1fr)]",
              oneSet
                ? "@3xl:contents"
                : cn("@3xl:col-start-1 @3xl:row-start-1 @3xl:grid-rows-[minmax(0,1fr)]", TRACKS, OWN_HEIGHT),
              !oneSet && row.name === "bottom" && "@3xl:self-end"
            )}
          >
            {row.spots.map((id, index) => {
              const menu: WidgetMenuProps = { ...source, layout, spot: { row: row.name, index }, onChange }
              const share = shareIndex(layout, index)
              const top = row.name === "top"
              return (
                <div
                  key={id ?? `empty-${index}`}
                  style={{ gridColumn: index + 1, ...heightStyle(row.name, index) } as React.CSSProperties}
                  className={cn(
                    // Not there at all when stacked, so a widget is its own height.
                    "contents @3xl:relative @3xl:row-start-1 @3xl:grid @3xl:min-w-0 @3xl:grid-cols-[minmax(0,1fr)] @3xl:grid-rows-[minmax(0,1fr)]",
                    twoRows && oneSet ? OWN_HEIGHT : "@3xl:h-full",
                    // The height's handle reads the least from here.
                    twoRows && "@3xl:min-h-44",
                    oneSet && !top && "@3xl:self-end"
                  )}
                >
                  {(id ? drawWidget?.(id, menu) : null) ??
                    (id && source.board && days ? (
                      <AppWidget id={id} board={source.board} days={days} menu={menu} />
                    ) : (
                      <EmptySpot {...menu} />
                    ))}
                  {twoRows && top ? (
                    <WidgetHeightHandle
                      label={nameOf(id, index)}
                      index={share}
                      share={shares[share]}
                      onChange={(next) => onChange(setTopShare(layout, share, next))}
                    />
                  ) : null}
                </div>
              )
            })}
            {/* One for each gap between columns. Lined up, the top row's run the whole height. */}
            {row.name === "top" || !oneSet
              ? row.spots.slice(1).map((_, column) => (
                  <WidgetColumnHandle
                    key={`column-${column}`}
                    label={`column ${column + 1}${oneSet ? "" : ` in the ${row.name} row`}`}
                    column={column}
                    shares={columnShares(layout, row.name)}
                    onChange={(next) => onChange(setColumnShares(layout, row.name, next))}
                  />
                ))
              : null}
          </div>
        ))}
      </div>
    </ScrollArea>
  )
}

/** What a widget's ⋮ needs: where its widgets come from, the layout, its spot, and the change. */
export type WidgetMenuProps = WidgetSource & {
  layout: WidgetLayout
  spot: Spot
  onChange: (layout: WidgetLayout) => void
}

type MadeWidget = {
  label: string
  icon: React.ReactNode
  Lazy: React.LazyExoticComponent<React.ComponentType<AdminAdditionProps>>
}

const appWidgetsMade: Partial<Record<WidgetBoard, Map<string, MadeWidget>>> = {}

function appAdditions(board: WidgetBoard): readonly AdminAddition[] {
  return board === "admin" ? appAdminWidgets(SHELL_WIDGET_IDS) : appCrmWidgets()
}

/**
 * The app's widgets on a dashboard (`admin.widgets` or `crm.widgets` in its
 * `src/app/options.ts`), each loaded the first time it shows. A widget the
 * app took away is never in a layout: `cleanWidgetLayout` empties its spot.
 */
function appWidget(board: WidgetBoard, id: string) {
  let made = appWidgetsMade[board]
  if (!made) {
    made = new Map()
    for (const widget of appAdditions(board)) {
      const Icon = widget.icon
      made.set(appWidgetId(widget.key), { label: widget.label, icon: <Icon />, Lazy: React.lazy(widget.load) })
    }
    appWidgetsMade[board] = made
  }
  return made.get(id)
}

function AppWidget({
  id,
  board,
  days,
  menu,
}: {
  id: string
  board: WidgetBoard
  days: AnalyticsRange
  menu: WidgetMenuProps
}) {
  const made = appWidget(board, id)
  if (!made) return <EmptySpot {...menu} />
  const { Lazy } = made
  return (
    <WidgetCard title={made.label} icon={made.icon} menu={<WidgetMenu title={made.label} />}>
      <AdditionBoundary kind="widget">
        <React.Suspense fallback={<p className="p-3 text-sm text-muted-foreground">Reading…</p>}>
          <ScrollArea className="min-h-0 flex-1">
            <Lazy days={days} />
          </ScrollArea>
        </React.Suspense>
      </AdditionBoundary>
    </WidgetCard>
  )
}
