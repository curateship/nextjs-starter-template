import {
  BarChart3Icon,
  CpuIcon,
  FileTextIcon,
  GaugeIcon,
  Globe2Icon,
  HourglassIcon,
  MailIcon,
  MonitorSmartphoneIcon,
  SparklesIcon,
  TimerIcon,
  TrendingUpIcon,
  UsersIcon,
  WorkflowIcon,
  type LucideIcon,
} from "lucide-react"
import { z } from "zod"

import { appAdminWidgets, appCrmWidgets } from "@/lib/app-options"

/**
 * Overview's widgets and where each sits (Tyler, 8 Nov 2026: "I want to make
 * it widget based ... I want ability to customize col. For example I want top
 * row to have 2 col and bottom row to have 3 col (2 row max)").
 *
 * - Two rows at most. The top row has 1 to 4 columns; the bottom row has
 *   none (one row) or 1 to 4.
 * - Each column is a spot holding one widget, or nothing (Empty). A widget
 *   shows once: placing it in a second spot takes it out of the first.
 * - A widget over another can be made taller or shorter, and the one under it
 *   takes the rest (`topShares`). A whole column can be made wider or
 *   narrower, and the one after it takes the rest (`columnShares`).
 * - The layout is the site's, one for every admin, saved in
 *   `admin_widget_layouts`, one per dashboard (`WidgetBoard`).
 *
 * Two dashboards have an Overview of widgets: the Admin dashboard's, with the
 * shell's nine below, and the CRM's, with the shell's four Inbox widgets.
 * An app adds its own through `admin.widgets` and `crm.widgets` in its
 * `src/app/options.ts`, keyed `app:<key>` so they never meet the shell's.
 */

/** The dashboards with an Overview of widgets, each with a layout of its own. */
export const WIDGET_BOARDS = ["admin", "crm"] as const
export type WidgetBoard = (typeof WIDGET_BOARDS)[number]

export const SHELL_WIDGETS = [
  { id: "views", label: "Views per day", icon: TrendingUpIcon },
  { id: "ai-spend", label: "Daily AI spend", icon: SparklesIcon },
  { id: "by-person", label: "By person", icon: UsersIcon },
  { id: "top-pages", label: "Top pages", icon: FileTextIcon },
  { id: "devices", label: "Devices", icon: MonitorSmartphoneIcon },
  { id: "referrers", label: "Top referrers", icon: Globe2Icon },
  { id: "ai-features", label: "By feature", icon: WorkflowIcon },
  { id: "ai-models", label: "By model", icon: CpuIcon },
  { id: "meters", label: "By meter", icon: GaugeIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type ShellWidgetId = (typeof SHELL_WIDGETS)[number]["id"]

export const SHELL_WIDGET_IDS: readonly string[] = SHELL_WIDGETS.map((widget) => widget.id)

/**
 * The shell's own widgets on the CRM's Overview, all about the Inbox (CRM
 * task 38, part 2; Tyler picked "Inbox widgets on Overview" on 25 Nov 2026).
 * Their ids are the CRM board's alone, so they never meet Admin's.
 */
export const CRM_SHELL_WIDGETS = [
  { id: "unread", label: "Unread", icon: MailIcon },
  { id: "waiting", label: "Waiting on you", icon: HourglassIcon },
  { id: "mail-per-day", label: "Mail per day", icon: BarChart3Icon },
  { id: "first-answer", label: "Time to first answer", icon: TimerIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type CrmShellWidgetId = (typeof CRM_SHELL_WIDGETS)[number]["id"]

/** Whether a CRM Overview spot holds one of the shell's own widgets rather than the app's. */
export function isCrmShellWidgetId(id: string): id is CrmShellWidgetId {
  return CRM_SHELL_WIDGETS.some((widget) => widget.id === id)
}

/** An app's widget as the layout stores it. */
export function appWidgetId(key: string) {
  return `app:${key}`
}

/** One widget the Widgets tab offers. `tip` is behind an "i" in its card's heading, on a three-panel dashboard's Overview. */
export type WidgetChoice = { id: string; label: string; icon: LucideIcon; tip?: string }

/**
 * Every widget a dashboard offers: the shell's own first (Admin's nine, the
 * CRM's four Inbox widgets), then the app's.
 */
export function widgetChoices(board: WidgetBoard): WidgetChoice[] {
  const shell: readonly WidgetChoice[] = board === "admin" ? SHELL_WIDGETS : CRM_SHELL_WIDGETS
  const app = board === "admin" ? appAdminWidgets(SHELL_WIDGET_IDS) : appCrmWidgets()
  return [
    ...shell,
    ...app.map((widget) => ({ id: appWidgetId(widget.key), label: widget.label, icon: widget.icon })),
  ]
}

/**
 * An app's own grid of widgets, on a dashboard that is neither Admin's nor
 * the CRM's: the widgets it offers, and what an empty list says. Trade's
 * dashboard is one (8 Nov 2026), with its six trading widgets and a layout
 * saved per account (`WidgetStore` in `use-widget-layout.ts`).
 */
export type WidgetOffer = { choices: readonly WidgetChoice[]; none?: string }

/**
 * Where a grid's widgets come from: a board, whose list the shell builds, or
 * an app's own offer. Exactly one is given.
 */
export type WidgetSource = { board: WidgetBoard; offer?: undefined } | { board?: undefined; offer: WidgetOffer }

/** The widgets a grid offers, from its board or its own offer. */
export function offeredWidgets(source: WidgetSource): readonly WidgetChoice[] {
  return source.offer ? source.offer.choices : widgetChoices(source.board)
}

/**
 * What a grid with nothing to offer says. Both boards have the shell's own
 * widgets, so only an app's own offer can be empty, and it may say so in its
 * own words.
 */
export function noWidgetsText(source: WidgetSource): string {
  return source.offer?.none ?? "No widgets yet."
}

export const TOP_ROW_COLUMNS = [1, 2, 3, 4] as const
/** 0 is None: one row only. */
export const BOTTOM_ROW_COLUMNS = [0, 1, 2, 3, 4] as const

export type WidgetRow = { columns: number; spots: (string | null)[] }
export type WidgetLayout = {
  top: WidgetRow
  bottom: WidgetRow
  /**
   * How much of the height each top widget takes, out of 100; the widget
   * under it takes the rest. One number per column when both rows have the
   * same number of columns, so each widget has a height of its own (Tyler, 26
   * Dec 2026: "just that widget"). With different numbers a widget sits over
   * parts of two others, so there is one number and the whole row moves.
   * Left out while every widget is at half.
   */
  topShares?: number[]
  /**
   * How wide each column is, out of 100 (Tyler, 26 Dec 2026: "just make it
   * drag whole col"). One list when both rows have the same number of columns
   * or there is one row, so a column moves top and bottom together. With
   * different numbers no column runs through both rows, so there are two
   * lists, the top row's and the bottom row's. Left out while every column is
   * even.
   */
  columnShares?: number[][]
}
export type WidgetRowName = "top" | "bottom"

/**
 * The dragged sizes as a save sends them, to spread beside `top` and `bottom`
 * in the shell's own save and in each app's grid of its own. A save that
 * leaves them out of its fields loses what was dragged.
 */
export const widgetSizeFields = {
  topShares: z.array(z.number()).max(4).optional(),
  columnShares: z.array(z.array(z.number()).max(4)).max(2).optional(),
}

type Rows = Pick<WidgetLayout, "top" | "bottom">

/** Whether the columns run through the whole grid: the same number in both rows, or one row. */
export function columnsLineUp({ top, bottom }: Rows) {
  return bottom.columns === 0 || top.columns === bottom.columns
}

/** To a tenth, which is about a pixel, so what is drawn is what is saved. */
export function toTenth(share: number) {
  return Math.round(share * 10) / 10
}

/** Half each, what a widget has until its edge is dragged. */
export const EVEN_SHARE = 50
/** The least and most of the height a top widget can take, out of 100. */
export const MIN_TOP_SHARE = 10
export const MAX_TOP_SHARE = 90

/** How many heights a layout has: one per column, one for the whole row, or none with one row. */
function shareCount(layout: Rows) {
  if (layout.bottom.columns === 0) return 0
  return columnsLineUp(layout) ? layout.top.columns : 1
}

/**
 * The height a dashboard's starting layout gives a top widget that holds one
 * number, out of 100, so the lists under it get the room. A layout a site
 * saved keeps its own heights.
 */
export const NUMBER_SHARE = 25

/** Which of `topShares` a spot goes by: its own column's, or the row's one. */
export function shareIndex(layout: WidgetLayout, spot: number) {
  return shareCount(layout) === 1 ? 0 : spot
}

function clampTopShare(share: number) {
  return toTenth(Math.min(MAX_TOP_SHARE, Math.max(MIN_TOP_SHARE, share)))
}

/** Every top height a layout draws with, half where none was dragged. */
export function topShares(layout: WidgetLayout): number[] {
  return Array.from({ length: shareCount(layout) }, (_, index) => layout.topShares?.[index] ?? EVEN_SHARE)
}

/** The CSS variable the grid keeps one of those heights in, from 0 to 1. */
export function topShareVariable(index: number) {
  return `--widget-top-${index}`
}

/** The least a column can be saved at, out of 100. What it is drawn at is `COLUMN_LEAST`. */
export const MIN_COLUMN_SHARE = 5

/**
 * The narrowest a column is drawn: 20rem, about a phone, which every widget
 * already has to fit. Where even columns are not much wider than that, it is
 * three quarters of an even one, so there is still something to drag.
 */
export const COLUMN_LEAST = { rem: 20, ofEven: 0.75 }

/** How many columns each list of widths is for. */
function columnCounts(layout: Rows) {
  return columnsLineUp(layout) ? [layout.top.columns] : [layout.top.columns, layout.bottom.columns]
}

/** Which list of widths a row goes by: the one both share, or its own. */
function columnListIndex(layout: Rows, name: WidgetRowName) {
  return name === "top" || columnsLineUp(layout) ? 0 : 1
}

function allColumnShares(layout: WidgetLayout): number[][] {
  return columnCounts(layout).map(
    (count, index) => layout.columnShares?.[index] ?? Array.from({ length: count }, () => 100 / count)
  )
}

/** Every column's width in a row, even where none was dragged. */
export function columnShares(layout: WidgetLayout, name: WidgetRowName): number[] {
  return allColumnShares(layout)[columnListIndex(layout, name)]
}

/** The CSS variable a column's width is kept in, as `45fr`. */
export function columnVariable(index: number) {
  return `--widget-column-${index}`
}

/**
 * The grid's columns in CSS, from those variables, each held at its least. The
 * least is the grid's own work and not only the drag's, so a column dragged
 * narrow on a big screen is not squeezed further on a small one.
 */
export function columnTracks(count: number) {
  const even = `(100% - var(--widget-gap) * ${count - 1}) / ${count}`
  const least = `min(${COLUMN_LEAST.rem}rem, ${even} * ${COLUMN_LEAST.ofEven})`
  return Array.from({ length: count }, (_, index) => `minmax(${least}, var(${columnVariable(index)}))`).join(" ")
}

/** An edge moved: the share before it is set, the one after it takes the rest, and the others stay. */
export function moveEdge(shares: number[], edge: number, share: number, least: number): number[] {
  const both = shares[edge] + shares[edge + 1]
  const before = toTenth(Math.max(least, Math.min(both - least, share)))
  return shares.map((was, at) => (at === edge ? before : at === edge + 1 ? toTenth(both - before) : was))
}

/** Thirds do not round to a whole 100, so even is within a tenth. */
function isEven(shares: number[]) {
  return Math.max(...shares) - Math.min(...shares) < 0.15
}

/** Sets what was dragged, and leaves out whichever of the two is back to even. */
function withSizes({ top, bottom }: Rows, heights: number[], widths: number[][]): WidgetLayout {
  return {
    top,
    bottom,
    ...(heights.some((share) => share !== EVEN_SHARE) ? { topShares: heights } : {}),
    ...(widths.every(isEven) ? {} : { columnShares: widths.map((shares) => shares.map(toTenth)) }),
  }
}

/** One top widget made taller or shorter; the one under it takes the rest. */
export function setTopShare(layout: WidgetLayout, index: number, share: number): WidgetLayout {
  const heights = topShares(layout).map((was, at) => (at === index ? clampTopShare(share) : was))
  return withSizes(layout, heights, allColumnShares(layout))
}

/** A row's columns made wider or narrower, which is both rows' where they line up. */
export function setColumnShares(layout: WidgetLayout, name: WidgetRowName, shares: number[]): WidgetLayout {
  const index = columnListIndex(layout, name)
  return withSizes(
    layout,
    topShares(layout),
    allColumnShares(layout).map((was, at) => (at === index ? shares : was))
  )
}

/** What a site's Admin Overview starts with: two charts on top, three lists under them. */
export const DEFAULT_WIDGET_LAYOUT: WidgetLayout = {
  top: { columns: 2, spots: ["views", "ai-spend"] },
  bottom: { columns: 3, spots: ["top-pages", "ai-features", "by-person"] },
}

/**
 * What the CRM's Overview starts with: Unread and Waiting on you on top, Mail
 * per day and Time to first answer under them. A site that saved a layout
 * keeps it; the new widgets are offered there, never pushed in. The top two
 * hold one number each, so they start short.
 */
export const DEFAULT_CRM_WIDGET_LAYOUT: WidgetLayout = {
  top: { columns: 2, spots: ["unread", "waiting"] },
  bottom: { columns: 2, spots: ["mail-per-day", "first-answer"] },
  topShares: [NUMBER_SHARE, NUMBER_SHARE],
}

export function defaultWidgetLayout(board: WidgetBoard): WidgetLayout {
  return board === "admin" ? DEFAULT_WIDGET_LAYOUT : DEFAULT_CRM_WIDGET_LAYOUT
}

function readColumns(value: unknown, allowed: readonly number[], fallback: number) {
  return typeof value === "number" && allowed.includes(value) ? value : fallback
}

/**
 * A stored or sent layout made safe: columns within their range, exactly one
 * spot per column, widgets nobody knows (an app's that was taken away)
 * emptied, and a widget shown twice kept only in its first spot. Heights are
 * kept within their range, and heights and widths only when there is one for
 * every column they belong to.
 * `known` is every widget id there is; the server passes the same list.
 * `defaults` is the dashboard's starting layout, heights included, which a
 * site that saved none reads as. A saved layout with a row missing reads that
 * row from it.
 */
export function cleanWidgetLayout(
  value: unknown,
  known: readonly string[],
  defaults: WidgetLayout = DEFAULT_WIDGET_LAYOUT
): WidgetLayout {
  const raw = (typeof value === "object" && value !== null ? value : defaults) as Record<string, unknown>
  const seen = new Set<string>()
  const row = (name: WidgetRowName, allowed: readonly number[]): WidgetRow => {
    // A row never saved reads as the default row, widgets and all.
    const stored = (typeof raw[name] === "object" && raw[name] !== null ? raw[name] : defaults[name]) as Record<
      string,
      unknown
    >
    const columns = readColumns(stored.columns, allowed, defaults[name].columns)
    const given = Array.isArray(stored.spots) ? stored.spots : []
    const spots = Array.from({ length: columns }, (_, index) => {
      const id = given[index]
      if (typeof id !== "string" || !known.includes(id) || seen.has(id)) return null
      seen.add(id)
      return id
    })
    return { columns, spots }
  }
  const layout = { top: row("top", TOP_ROW_COLUMNS), bottom: row("bottom", BOTTOM_ROW_COLUMNS) }
  return withSizes(layout, readTopShares(raw.topShares, layout), readColumnShares(raw.columnShares, layout))
}

function readTopShares(value: unknown, layout: Rows): number[] {
  const stored = Array.isArray(value) && value.length === shareCount(layout) ? value : null
  return topShares(layout).map((even, index) => {
    const share: unknown = stored?.[index]
    return typeof share === "number" && Number.isFinite(share) ? clampTopShare(share) : even
  })
}

/** A list that does not fill the width, or squeezes a column to nothing, reads as even columns. */
function readColumnShares(value: unknown, layout: Rows): number[][] {
  const even = allColumnShares(layout)
  if (!Array.isArray(value) || value.length !== even.length) return even
  return even.map((fallback, index) => {
    const list: unknown = value[index]
    if (!Array.isArray(list) || list.length !== fallback.length) return fallback
    if (!list.every((share): share is number => typeof share === "number" && share >= MIN_COLUMN_SHARE)) return fallback
    return Math.abs(list.reduce((sum, share) => sum + share, 0) - 100) < 1 ? list : fallback
  })
}

/**
 * A row given a new number of columns. Spots that stay keep their widget;
 * new ones start Empty, and the ones taken away go with their widgets. Every
 * height goes back to half and every column to even, since a new number of
 * columns puts other widgets over each other.
 */
export function setRowColumns(layout: WidgetLayout, name: WidgetRowName, columns: number): WidgetLayout {
  const current = layout[name]
  if (columns === current.columns) return layout
  const spots = Array.from({ length: columns }, (_, index) => current.spots[index] ?? null)
  return { top: layout.top, bottom: layout.bottom, [name]: { columns, spots } }
}

/**
 * A widget (or Empty, null) put in one spot. The widget leaves any other
 * spot it was in, so it still shows once. Heights and widths belong to the
 * spots, so they stay as they are.
 */
export function placeWidget(
  layout: WidgetLayout,
  name: WidgetRowName,
  index: number,
  id: string | null
): WidgetLayout {
  const clear = (row: WidgetRow): WidgetRow => ({
    ...row,
    spots: row.spots.map((spot) => (id !== null && spot === id ? null : spot)),
  })
  const next = { ...layout, top: clear(layout.top), bottom: clear(layout.bottom) }
  next[name] = { ...next[name], spots: next[name].spots.map((spot, at) => (at === index ? id : spot)) }
  return next
}

/**
 * How many widgets Overview shows: the filled spots in the rows that show.
 * The Dashboards block's count beside Overview (Tyler, 8 Nov 2026: "the
 * overview should have a number too (number of widgets)").
 */
export function widgetsShown(layout: WidgetLayout): number {
  const rows = layout.bottom.columns > 0 ? [layout.top, layout.bottom] : [layout.top]
  return rows.reduce((total, row) => total + row.spots.filter((id) => id !== null).length, 0)
}
