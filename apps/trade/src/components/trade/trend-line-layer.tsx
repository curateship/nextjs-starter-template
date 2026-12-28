import * as React from "react"

import { colorOf } from "@/components/trade/indicator-color"
import type { ChartSurface } from "@/components/trade/price-chart"
import { TrendLineWindow } from "@/components/trade/trend-line-window"
import type { CandleBar } from "@/lib/protocols/contracts"
import type { ChartInterval } from "@/lib/trade/chart-interval"
import { zoneCrosshairLabel } from "@/lib/trade/chart-timezone"
import type { Drawing } from "@/lib/trade/drawings"
import type { TrendLineSettings } from "@/lib/trade/indicators/trend-lines"
import {
  leftToThePerson,
  ownSameLine,
  trendLineAwayWords,
  trendLineName,
  trendLineRecordWords,
  type ChartTrendLine,
  type ChartTrendLines,
  type TrendLineRef,
} from "@/lib/trade/trend-line-chart"
import { trendLinesMeetAt } from "@/lib/trade/trend-line-walk"
import {
  trendLineKey,
  trendLinePrice,
  type DrawnTrendLine,
  type TrendLineSide,
} from "@/lib/trade/trend-lines"

/**
 * The lines the Trend lines indicator draws, over the candles and under the
 * person's own drawings.
 *
 * The lines come from the server and are only painted here. Nothing in the
 * layer takes the pointer. It listens to the chart underneath instead, so a
 * press that starts on a line still pans the chart, and only a click that
 * stayed put opens the line's window.
 */

/** Thin, Normal, Thick, and one more step for the bigger-picture lines. */
const WIDTHS = [1, 1.75, 2.5, 3.25]
const BIGGER_OPACITY = 0.5
const TINT_OPACITY = 0.06
const DOT_RADIUS = 2.5
/** How far past the edge a line is still worked out, so its stroke reaches. */
const OFF_SCREEN = 40

/** How close to a line a click has to land. A finger gets more room. */
const REACH = { mouse: 7, touch: 14 }
/** A press that travelled further than this was a pan. */
const CLICK_SLOP = { mouse: 3, touch: 8 }
/** A finger held longer than this opens the chart's order menu instead. */
const TOUCH_HOLD_MS = 500

type Point = { x: number; y: number }
type LineEnds = Pick<DrawnTrendLine, "from" | "to">

const idOf = ({ pair, side }: Pick<ChartTrendLine, "pair" | "side">) =>
  `${pair}-${side}`

/**
 * A line between two times, candle by candle. On a stock that makes it bend
 * over the hours the market was shut, the same way its breaks are judged.
 */
function pathOf(
  line: LineEnds,
  from: number,
  to: number,
  candles: readonly CandleBar[],
  surface: ChartSurface
): Point[] {
  const start = Math.max(from, surface.timeAt(-OFF_SCREEN))
  const end = Math.min(to, surface.timeAt(surface.width + OFF_SCREEN))
  if (end <= start) return []
  const between = candles.filter(
    ({ openTime }) => openTime > start && openTime < end
  )
  return [start, ...between.map(({ openTime }) => openTime), end].flatMap(
    (time) => {
      const y = surface.yOf(trendLinePrice(line, time))
      return y === null ? [] : [{ x: surface.xOf(time), y }]
    }
  )
}

const drawn = (points: readonly Point[]) =>
  points.map(({ x, y }) => `${x},${y}`).join(" ")

/** How far a point is from a drawn line, in pixels. */
function distanceTo(points: readonly Point[], { x, y }: Point): number {
  let nearest = Number.POSITIVE_INFINITY
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1]
    const to = points[index]
    const across = to.x - from.x
    const up = to.y - from.y
    const along = Math.min(
      1,
      Math.max(
        0,
        ((x - from.x) * across + (y - from.y) * up) /
          (across * across + up * up || 1)
      )
    )
    nearest = Math.min(
      nearest,
      Math.hypot(from.x + along * across - x, from.y + along * up - y)
    )
  }
  return nearest
}

export const TrendLineLayer = React.memo(function TrendLineLayer({
  surface,
  candles,
  lines,
  settings,
  drawings,
  drawingsVisible,
  interval,
  zone,
  symbol,
  wide,
  priceNow,
  onKeep,
  onSwap,
}: {
  surface: ChartSurface
  candles: readonly CandleBar[]
  lines: ChartTrendLines
  settings: TrendLineSettings
  /** The person's own, which the code's lines make way for. */
  drawings: readonly Drawing[]
  drawingsVisible: boolean
  interval: ChartInterval
  zone: string
  /** The coin's name, for the track record. */
  symbol: string
  wide: boolean
  priceNow: () => number | null
  onKeep: (line: TrendLineRef) => Promise<void>
  onSwap: (line: TrendLineRef) => Promise<void>
}) {
  const svgRef = React.useRef<SVGSVGElement>(null)
  /** The line under the pointer or the keyboard, drawn thicker. */
  const [lit, setLit] = React.useState<string | null>(null)
  const [opened, setOpened] = React.useState<{
    id: string
    at: Point
    /** The price and the time when it opened, for how far away the line is. */
    price: number | null
    now: number
    fromKeyboard: boolean
  } | null>(null)

  const shown = React.useMemo(() => {
    const { through } = lines
    return (
      lines.lines
        .filter(
          (one) => !leftToThePerson(one, drawings, lines, settings.skipMine)
        )
        // The bigger picture first, so the recent pair is drawn over it.
        .sort((one, two) => Number(two.pair === "bigger") - Number(one.pair === "bigger"))
        .map((one) => ({
          ...one,
          id: idOf(one),
          points: pathOf(one.line, one.line.from.time, through, candles, surface),
          dashes: pathOf(one.line, through, Infinity, candles, surface),
        }))
    )
  }, [lines, drawings, settings.skipMine, candles, surface])

  const tint = React.useMemo(() => {
    if (!settings.shade) return []
    const sideOf = (side: TrendLineSide) => {
      const one = lines.lines.find(
        (line) =>
          line.pair === "recent" && line.side === side && line.brokenAt === null
      )
      // A side the person drew or kept still counts while it is in place.
      const there =
        one &&
        (shown.some(({ id }) => id === idOf(one)) ||
          ownSameLine(one.line, drawings, lines))
      return there ? one.line : null
    }
    const top = sideOf("top")
    const bottom = sideOf("bottom")
    if (!top || !bottom) return []
    const from = Math.max(top.from.time, bottom.from.time)
    const to = trendLinesMeetAt(top, bottom, lines.through) ?? Infinity
    return [
      ...pathOf(top, from, to, candles, surface),
      ...pathOf(bottom, from, to, candles, surface).reverse(),
    ]
  }, [lines, shown, drawings, settings.shade, candles, surface])

  const open = React.useCallback(
    (id: string, at: Point, fromKeyboard: boolean) =>
      setOpened({ id, at, price: priceNow(), now: Date.now(), fromKeyboard }),
    [priceNow]
  )

  React.useEffect(() => {
    const svg = svgRef.current
    const plot = svg?.closest('[data-slot="chart-ready"]')
    if (!svg || !plot) return
    let press: (Point & { id: string; time: number }) | null = null
    let pointed: HTMLElement | null = null

    const read = (event: PointerEvent) => {
      const box = svg.getBoundingClientRect()
      return { x: event.clientX - box.left, y: event.clientY - box.top }
    }
    const lineUnder = (event: PointerEvent): string | null => {
      // Only the bare chart. An order, a button or the person's own drawing
      // over a line takes the press.
      if (!(event.target instanceof HTMLCanvasElement)) return null
      const at = read(event)
      if (at.x > surface.width) return null
      const reach = event.pointerType === "touch" ? REACH.touch : REACH.mouse
      const nearest = shown
        .map(({ id, points }) => ({ id, away: distanceTo(points, at) }))
        .sort((one, two) => one.away - two.away)[0]
      return nearest && nearest.away <= reach ? nearest.id : null
    }
    const point = (event: Event) => {
      const pointer = event as PointerEvent
      if (pointer.pointerType === "touch" || pointer.buttons !== 0) return
      const id = lineUnder(pointer)
      setLit(id)
      pointed?.style.removeProperty("cursor")
      pointed = id ? (pointer.target as HTMLElement) : null
      pointed?.style.setProperty("cursor", "pointer")
    }
    const down = (event: Event) => {
      const pointer = event as PointerEvent
      const id =
        pointer.button === 0 && pointer.isPrimary ? lineUnder(pointer) : null
      press = id ? { ...read(pointer), id, time: pointer.timeStamp } : null
    }
    const up = (event: Event) => {
      const pointer = event as PointerEvent
      const from = press
      press = null
      if (!from) return
      const at = read(pointer)
      const touch = pointer.pointerType === "touch"
      const slop = touch ? CLICK_SLOP.touch : CLICK_SLOP.mouse
      if (Math.hypot(at.x - from.x, at.y - from.y) > slop) return
      if (touch && pointer.timeStamp - from.time >= TOUCH_HOLD_MS) return
      open(from.id, from, false)
    }
    const leave = () => setLit(null)

    plot.addEventListener("pointermove", point)
    plot.addEventListener("pointerdown", down)
    plot.addEventListener("pointerup", up)
    plot.addEventListener("pointerleave", leave)
    return () => {
      pointed?.style.removeProperty("cursor")
      plot.removeEventListener("pointermove", point)
      plot.removeEventListener("pointerdown", down)
      plot.removeEventListener("pointerup", up)
      plot.removeEventListener("pointerleave", leave)
    }
  }, [shown, surface, open])

  const openLine = opened && shown.find(({ id }) => id === opened.id)
  // The line was replaced, was kept or was left out by a setting: its window
  // goes with it, in the same render.
  if (opened && !openLine) setOpened(null)

  const refOf = ({ pair, side, line }: ChartTrendLine): TrendLineRef => ({
    pair,
    side,
    key: trendLineKey(side, line),
  })
  const close = () => {
    setOpened(null)
    if (!opened?.fromKeyboard) return
    svgRef.current
      ?.querySelector<SVGElement>(`[data-trend-line="${opened.id}"]`)
      ?.focus()
  }
  /** The chart's own red and teal, unless a color was picked. */
  const colored = (side: TrendLineSide) => ({
    className: colorOf(side === "top" ? "down" : "up"),
    style: { color: settings.colors[side] ?? undefined },
  })
  const widthOf = (pair: ChartTrendLine["pair"]) =>
    WIDTHS[settings.thickness + (pair === "bigger" ? 1 : 0)]
  const dash = settings.dashed ? "6 4" : undefined

  return (
    <>
      <svg
        ref={svgRef}
        width={surface.width}
        height={surface.height}
        className="absolute top-0 left-0"
      >
        {tint.length > 2 ? (
          <polygon
            data-trend-tint
            points={drawn(tint)}
            className="text-foreground"
            fill="currentColor"
            fillOpacity={TINT_OPACITY}
          />
        ) : null}
        {shown.map((one) => {
          if (one.points.length < 2 && one.dashes.length < 2) return null
          const picked = lit === one.id || opened?.id === one.id
          const width = widthOf(one.pair)
          return (
            <g
              key={one.id}
              {...colored(one.side)}
              opacity={one.pair === "bigger" && !picked ? BIGGER_OPACITY : 1}
              fill="none"
              stroke="currentColor"
            >
              <polyline
                points={drawn(one.points)}
                strokeWidth={picked ? width + 1 : width}
                strokeDasharray={dash}
                // What Tab reaches. Clicks are read off the chart instead.
                data-trend-line={one.id}
                role="button"
                tabIndex={0}
                aria-label={trendLineName(one, interval)}
                style={{ outline: "none" }}
                onFocus={() => setLit(one.id)}
                onBlur={() => setLit(null)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return
                  event.preventDefault()
                  const end = one.points.at(-1) ?? { x: 0, y: 0 }
                  open(
                    one.id,
                    {
                      x: Math.min(Math.max(end.x, 0), surface.width),
                      y: Math.min(Math.max(end.y, 0), surface.height),
                    },
                    true
                  )
                }}
              />
              <polyline
                points={drawn(one.dashes)}
                strokeWidth={width}
                strokeDasharray="4 4"
              />
              {settings.dots
                ? one.line.touches.map((touch) => {
                    const y = surface.yOf(touch.price)
                    return y === null ? null : (
                      <circle
                        key={touch.time}
                        cx={surface.xOf(touch.time)}
                        cy={y}
                        r={DOT_RADIUS}
                        fill="currentColor"
                        stroke="none"
                      />
                    )
                  })
                : null}
            </g>
          )
        })}
      </svg>
      {opened && openLine ? (
        <TrendLineWindow
          title={trendLineName(openLine, interval)}
          facts={[
            { label: "Touches", value: String(openLine.line.touches.length) },
            {
              label: "Starts",
              value: zoneCrosshairLabel(zone, openLine.line.from.time),
            },
            ...(openLine.brokenAt === null
              ? []
              : [
                  {
                    label: "Broke",
                    value: zoneCrosshairLabel(zone, openLine.brokenAt),
                  },
                ]),
            ...(opened.price
              ? [
                  {
                    label: "Distance",
                    value: trendLineAwayWords(
                      openLine.line,
                      opened.price,
                      opened.now
                    ),
                  },
                ]
              : []),
          ]}
          record={trendLineRecordWords(lines.record, `${symbol} ${interval}`)}
          canSwap={openLine.canSwap}
          canKeep={drawingsVisible}
          svg={svgRef}
          at={opened.at}
          wide={wide}
          autoFocus={opened.fromKeyboard}
          onKeep={() => onKeep(refOf(openLine))}
          onSwap={() => onSwap(refOf(openLine))}
          onClose={close}
        />
      ) : null}
    </>
  )
})
