import * as React from "react"

import { AdditionBoundary } from "@/components/shared/widgets/addition-boundary"
import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetHeightHandle } from "@/components/shared/widgets/widget-height-handle"
import { EmptySpot, WidgetMenu, type Spot } from "@/components/shared/widgets/widget-menus"
import { ScrollArea } from "@/components/ui/scroll-area"
import { pageGutter } from "@/lib/layout/shell-gutter"
import type { AdminAddition, AdminAdditionProps } from "@/lib/admin-dashboard/admin-additions"
import {
  appWidgetId,
  gridColumns,
  offeredWidgets,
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
  const columns = gridColumns(layout)
  const shares = topShares(layout)
  const shareStyle = Object.fromEntries(shares.map((share, index) => [topShareVariable(index), share / 100]))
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
        style={
          { gap: pageGutter, "--widget-gap": pageGutter, "--widget-columns": columns, ...shareStyle } as React.CSSProperties
        }
        className={cn(
          // The site's gutter between the cards, from Settings → Styling, the
          // same gap the panels keep between themselves (Tyler, 8 Nov 2026:
          // "the widgets doesnt follow the gutter settings"), and none round
          // them: the cards' own edges line up with the left panel's.
          "grid grid-cols-[minmax(0,1fr)] @3xl:h-full @3xl:grid-rows-[minmax(0,1fr)] @3xl:[grid-template-columns:repeat(var(--widget-columns),minmax(0,1fr))]",
          twoRows && "@3xl:min-h-[calc(22rem+var(--widget-gap))]"
        )}
      >
        {rows.map((row) => (
          // Wide, a row is not a box: every widget sits straight in the grid's
          // one row, a top one hanging from its top and a bottom one standing
          // on its foot, so each can have a height of its own and neither row
          // covers the other.
          <div key={row.name} className="grid grid-cols-[minmax(0,1fr)] @3xl:contents" style={{ gap: pageGutter }}>
            {row.spots.map((id, index) => {
              const menu: WidgetMenuProps = { ...source, layout, spot: { row: row.name, index }, onChange }
              const share = shareIndex(layout, index)
              const top = row.name === "top"
              const span = columns / row.columns
              return (
                <div
                  key={id ?? `empty-${index}`}
                  style={
                    {
                      gridColumn: `${index * span + 1} / span ${span}`,
                      "--widget-share": top
                        ? `var(${topShareVariable(share)})`
                        : `(1 - var(${topShareVariable(share)}))`,
                    } as React.CSSProperties
                  }
                  className={cn(
                    // Not there at all when stacked, so a widget is its own height.
                    "contents @3xl:relative @3xl:row-start-1 @3xl:grid @3xl:min-w-0 @3xl:grid-cols-[minmax(0,1fr)] @3xl:grid-rows-[minmax(0,1fr)]",
                    twoRows
                      ? "@3xl:h-[calc((100%-var(--widget-gap))*var(--widget-share))] @3xl:max-h-[calc(100%-var(--widget-gap)-11rem)] @3xl:min-h-44"
                      : "@3xl:h-full",
                    !top && "@3xl:self-end"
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
