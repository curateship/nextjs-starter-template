import * as React from "react"

import { ChartLineWindow } from "@/components/trade/chart-line-window"
import type { ChartSurface } from "@/components/trade/price-chart"
import {
  useChartLineClicks,
  type ChartPoint,
} from "@/components/trade/use-chart-line-clicks"
import { formatPrice } from "@/lib/trade/format"
import type { DrawingShape } from "@/lib/trade/drawings"

/**
 * The past levels of the VWAP indicator, over the candles and under the
 * person's own drawings. A click opens a small window with Keep, which turns
 * the level into a line of your own.
 */

/** One level, or several that line up and are drawn as one. */
export type ShownVwapLevel = {
  id: string
  /** "Yesterday + last week", as its tag says. */
  label: string
  /** "VWAP 24 Dec" for each level in it, newest first. */
  names: string[]
  /** The levels it stands for, which Keep writes on the line it makes. */
  ids: string[]
  price: number
  from: number
  color: string
}

const WIDTH = { one: 1.25, joined: 2.5 }

/** "0.42% above the price", from the price's side. */
function awayWords(level: number, price: number): string {
  const percent = ((level - price) / price) * 100
  const size = Math.abs(percent).toFixed(2)
  if (size === "0.00") return "At the price"
  return `${size}% ${percent > 0 ? "above" : "below"} the price`
}

export const VwapLevelLayer = React.memo(function VwapLevelLayer({
  surface,
  levels,
  drawingsVisible,
  wide,
  priceNow,
  onKeep,
}: {
  surface: ChartSurface
  levels: readonly ShownVwapLevel[]
  drawingsVisible: boolean
  wide: boolean
  priceNow: () => number | null
  onKeep: (shape: DrawingShape) => void
}) {
  const svgRef = React.useRef<SVGSVGElement>(null)
  const [lit, setLit] = React.useState<string | null>(null)
  const [opened, setOpened] = React.useState<{
    id: string
    at: ChartPoint
    price: number | null
    fromKeyboard: boolean
  } | null>(null)

  const shown = React.useMemo(
    () =>
      levels.flatMap((level) => {
        const y = surface.yOf(level.price)
        const x = Math.max(0, surface.xOf(level.from))
        return y === null || x >= surface.width
          ? []
          : [
              {
                ...level,
                points: [
                  { x, y },
                  { x: surface.width, y },
                ],
              },
            ]
      }),
    [levels, surface]
  )

  const open = React.useCallback(
    (id: string, at: ChartPoint, fromKeyboard = false) =>
      setOpened({ id, at, price: priceNow(), fromKeyboard }),
    [priceNow]
  )
  useChartLineClicks({
    svg: svgRef,
    width: surface.width,
    lines: shown,
    onPoint: setLit,
    onPick: open,
  })

  const openLevel = opened && levels.find(({ id }) => id === opened.id)
  // Price touched it, or it was kept: its window goes with it.
  if (opened && !openLevel) setOpened(null)

  const close = () => {
    setOpened(null)
    if (!opened?.fromKeyboard) return
    svgRef.current
      ?.querySelector<SVGElement>(`[data-vwap-level="${opened.id}"]`)
      ?.focus()
  }

  return (
    <>
      <svg
        ref={svgRef}
        width={surface.width}
        height={surface.height}
        className="absolute top-0 left-0"
      >
        {shown.map((level) => {
          const picked = lit === level.id || opened?.id === level.id
          const width = level.ids.length > 1 ? WIDTH.joined : WIDTH.one
          const [from, to] = level.points
          return (
            <line
              key={level.id}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke={level.color}
              strokeWidth={picked ? width + 1 : width}
              strokeDasharray="2 3"
              // What Tab reaches. Clicks are read off the chart instead.
              data-vwap-level={level.id}
              role="button"
              tabIndex={0}
              aria-label={`${level.names.join(" and ")}, ${formatPrice(level.price)}`}
              style={{ outline: "none" }}
              onFocus={() => setLit(level.id)}
              onBlur={() => setLit(null)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return
                event.preventDefault()
                open(level.id, to, true)
              }}
            />
          )
        })}
      </svg>
      {opened && openLevel ? (
        <ChartLineWindow
          title={
            openLevel.names.length === 1
              ? openLevel.names[0]
              : "VWAP levels that line up"
          }
          facts={[
            ...(openLevel.names.length === 1
              ? []
              : openLevel.names.map((name) => ({ label: name, value: "" }))),
            { label: "Price", value: formatPrice(openLevel.price) },
            ...(opened.price
              ? [
                  {
                    label: "Distance",
                    value: awayWords(openLevel.price, opened.price),
                  },
                ]
              : []),
          ]}
          canKeep={drawingsVisible}
          keepHint="Make it your own line"
          svg={svgRef}
          at={opened.at}
          wide={wide}
          autoFocus={opened.fromKeyboard}
          onKeep={() => {
            onKeep({
              kind: "level",
              price: openLevel.price,
              name: openLevel.names.join(" + "),
              vwap: openLevel.ids,
            })
            setOpened(null)
          }}
          onClose={close}
        />
      ) : null}
    </>
  )
})
