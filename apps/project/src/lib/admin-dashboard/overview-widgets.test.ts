import { SparklesIcon } from "lucide-react"
import { describe, expect, it } from "vitest"

import {
  appWidgetId,
  cleanWidgetLayout,
  columnShares,
  moveEdge,
  noWidgetsText,
  offeredWidgets,
  DEFAULT_CRM_WIDGET_LAYOUT,
  DEFAULT_WIDGET_LAYOUT,
  placeWidget,
  setColumnShares,
  setRowColumns,
  setTopShare,
  shareIndex,
  SHELL_WIDGET_IDS,
  topShares,
  widgetsShown,
  widgetChoices,
} from "@/lib/admin-dashboard/overview-widgets"

const known = SHELL_WIDGET_IDS

/** Overview's widget layout: up to two rows, each with its own columns. */
describe("Overview's widget layout", () => {
  // An app's own come after the shell's, keyed `app:`, and are the app's to test.
  const shellChoices = (board: "admin" | "crm") => {
    const all = widgetChoices(board)
    const firstOfApp = all.findIndex((choice) => choice.id.startsWith("app:"))
    return firstOfApp === -1 ? all : all.slice(0, firstOfApp)
  }

  it("offers the shell's nine widgets first", () => {
    expect(shellChoices("admin").map((choice) => choice.id)).toEqual([
      "views",
      "ai-spend",
      "by-person",
      "top-pages",
      "devices",
      "referrers",
      "ai-features",
      "ai-models",
      "meters",
    ])
  })

  it("offers the CRM the shell's four Inbox widgets first", () => {
    expect(shellChoices("crm").map((widget) => widget.id)).toEqual([
      "unread",
      "waiting",
      "mail-per-day",
      "first-answer",
    ])
  })

  it("starts the CRM with the Inbox widgets, two on top and two under them", () => {
    const crmKnown = widgetChoices("crm").map((widget) => widget.id)
    expect(cleanWidgetLayout(undefined, crmKnown, DEFAULT_CRM_WIDGET_LAYOUT)).toEqual({
      top: { columns: 2, spots: ["unread", "waiting"] },
      bottom: { columns: 2, spots: ["mail-per-day", "first-answer"] },
      // The top two hold one number each, so they start short.
      topShares: [25, 25],
    })
  })

  it("keeps a CRM layout saved with empty spots as it was", () => {
    const crmKnown = widgetChoices("crm").map((widget) => widget.id)
    const saved = { top: { columns: 2, spots: [null, null] }, bottom: { columns: 0, spots: [] } }
    expect(cleanWidgetLayout(saved, crmKnown, DEFAULT_CRM_WIDGET_LAYOUT)).toEqual(saved)
  })

  it("starts with two charts on top and three lists under them", () => {
    expect(cleanWidgetLayout(undefined, known)).toEqual(DEFAULT_WIDGET_LAYOUT)
    expect(DEFAULT_WIDGET_LAYOUT).toEqual({
      top: { columns: 2, spots: ["views", "ai-spend"] },
      bottom: { columns: 3, spots: ["top-pages", "ai-features", "by-person"] },
    })
  })

  it("keeps one spot per column, empties unknown widgets, and shows a widget once", () => {
    const cleaned = cleanWidgetLayout(
      {
        top: { columns: 3, spots: ["views", "views", "gone-widget", "devices"] },
        bottom: { columns: 1, spots: [] },
      },
      known
    )
    expect(cleaned).toEqual({
      top: { columns: 3, spots: ["views", null, null] },
      bottom: { columns: 1, spots: [null] },
    })
  })

  it("lets only the bottom row be None, and keeps columns between 1 and 4", () => {
    expect(cleanWidgetLayout({ top: { columns: 0, spots: [] }, bottom: { columns: 0, spots: [] } }, known)).toEqual({
      top: { columns: 2, spots: [null, null] },
      bottom: { columns: 0, spots: [] },
    })
    expect(cleanWidgetLayout({ top: { columns: 5, spots: [] }, bottom: { columns: 4, spots: [] } }, known).top.columns).toBe(2)
  })

  it("keeps an app's widget only while the app still offers it", () => {
    const layout = { top: { columns: 1, spots: [appWidgetId("bookings")] }, bottom: { columns: 0, spots: [] } }
    expect(cleanWidgetLayout(layout, [...known, appWidgetId("bookings")]).top.spots).toEqual(["app:bookings"])
    expect(cleanWidgetLayout(layout, known).top.spots).toEqual([null])
  })

  it("keeps the spots that stay when a row's columns change, and adds new ones empty", () => {
    expect(setRowColumns(DEFAULT_WIDGET_LAYOUT, "bottom", 2).bottom).toEqual({
      columns: 2,
      spots: ["top-pages", "ai-features"],
    })
    expect(setRowColumns(DEFAULT_WIDGET_LAYOUT, "top", 4).top).toEqual({
      columns: 4,
      spots: ["views", "ai-spend", null, null],
    })
  })

  it("moves a widget out of its old spot when it is placed in another", () => {
    const moved = placeWidget(DEFAULT_WIDGET_LAYOUT, "top", 0, "by-person")
    expect(moved.top.spots).toEqual(["by-person", "ai-spend"])
    expect(moved.bottom.spots).toEqual(["top-pages", "ai-features", null])
    expect(placeWidget(DEFAULT_WIDGET_LAYOUT, "top", 1, null).top.spots).toEqual(["views", null])
  })

  it("counts the widgets shown, leaving out empty spots and a bottom row set to None", () => {
    expect(widgetsShown(DEFAULT_WIDGET_LAYOUT)).toBe(5)
    expect(widgetsShown(placeWidget(DEFAULT_WIDGET_LAYOUT, "top", 0, null))).toBe(4)
    expect(widgetsShown(setRowColumns(DEFAULT_WIDGET_LAYOUT, "bottom", 0))).toBe(2)
  })

  describe("a widget's own height", () => {
    const even = setRowColumns(DEFAULT_WIDGET_LAYOUT, "bottom", 2)

    it("moves one widget and the one under it, and leaves the others at half", () => {
      const taller = setTopShare(even, 1, 70)
      expect(topShares(taller)).toEqual([50, 70])
      expect([shareIndex(taller, 0), shareIndex(taller, 1)]).toEqual([0, 1])
      expect(taller.top).toEqual(even.top)
    })

    it("has one height for the whole row when a widget sits over parts of two others", () => {
      const taller = setTopShare(DEFAULT_WIDGET_LAYOUT, 0, 70)
      expect(taller.topShares).toEqual([70])
      expect([0, 1, 2].map((spot) => shareIndex(taller, spot))).toEqual([0, 0, 0])
    })

    it("has none with one row", () => {
      expect(topShares(setRowColumns(even, "bottom", 0))).toEqual([])
    })

    it("stays between a tenth and nine tenths, and is left out again back at half", () => {
      expect(setTopShare(even, 0, 99).topShares).toEqual([90, 50])
      expect(setTopShare(even, 0, 1).topShares).toEqual([10, 50])
      expect(setTopShare(setTopShare(even, 0, 70), 0, 50)).toEqual({ top: even.top, bottom: even.bottom })
    })

    it("stays when a widget is placed or removed, and starts over when a row's columns change", () => {
      const taller = setTopShare(even, 1, 70)
      expect(placeWidget(taller, "top", 0, "devices").topShares).toEqual([50, 70])
      expect(placeWidget(taller, "bottom", 1, null).topShares).toEqual([50, 70])
      expect(setRowColumns(taller, "top", 2).topShares).toEqual([50, 70])
      expect(setRowColumns(taller, "top", 3).topShares).toBeUndefined()
    })

    it("is read back as saved, and dropped when it does not fit the columns", () => {
      const taller = setTopShare(even, 1, 70)
      expect(cleanWidgetLayout(taller, known)).toEqual(taller)
      expect(cleanWidgetLayout({ ...even, topShares: [70] }, known)).toEqual(even)
      expect(cleanWidgetLayout({ ...even, topShares: "tall" }, known)).toEqual(even)
      expect(cleanWidgetLayout({ ...even, topShares: ["70", 400] }, known).topShares).toEqual([50, 90])
    })
  })

  describe("a column's own width", () => {
    const even = setRowColumns(DEFAULT_WIDGET_LAYOUT, "bottom", 2)

    it("belongs to both rows when they have the same number of columns", () => {
      const wider = setColumnShares(even, "bottom", [70, 30])
      expect(wider.columnShares).toEqual([[70, 30]])
      expect([columnShares(wider, "top"), columnShares(wider, "bottom")]).toEqual([[70, 30], [70, 30]])
    })

    it("belongs to its own row when no column runs through both", () => {
      const wider = setColumnShares(DEFAULT_WIDGET_LAYOUT, "bottom", [50, 30, 20])
      expect(columnShares(wider, "top")).toEqual([50, 50])
      expect(columnShares(wider, "bottom")).toEqual([50, 30, 20])
    })

    it("works with one row", () => {
      const one = setRowColumns(even, "bottom", 0)
      expect(setColumnShares(one, "top", [70, 30]).columnShares).toEqual([[70, 30]])
    })

    it("moves the two columns beside the edge, and stops at the least for either", () => {
      expect(moveEdge([40, 30, 30], 1, 45, 10)).toEqual([40, 45, 15])
      expect(moveEdge([40, 30, 30], 1, 90, 10)).toEqual([40, 50, 10])
      expect(moveEdge([40, 30, 30], 0, 1, 10)).toEqual([10, 60, 30])
    })

    it("is left out again once every column is even, thirds too", () => {
      expect(setColumnShares(setColumnShares(even, "top", [70, 30]), "top", [50, 50])).toEqual(even)
      const thirds = setRowColumns(even, "bottom", 3)
      expect(setColumnShares(thirds, "bottom", [33.3, 33.4, 33.3])).toEqual(thirds)
    })

    it("and the heights each stay when the other is dragged", () => {
      const both = setColumnShares(setTopShare(even, 1, 70), "top", [60, 40])
      expect(both).toMatchObject({ topShares: [50, 70], columnShares: [[60, 40]] })
      expect(setTopShare(both, 0, 30)).toMatchObject({ topShares: [30, 70], columnShares: [[60, 40]] })
      expect(setTopShare(setTopShare(both, 0, 50), 1, 50)).toEqual({ ...even, columnShares: [[60, 40]] })
    })

    it("stays when a widget is placed or removed, and starts over when a row's columns change", () => {
      const wider = setColumnShares(even, "top", [60, 40])
      expect(placeWidget(wider, "top", 0, "devices").columnShares).toEqual([[60, 40]])
      expect(setRowColumns(wider, "top", 3).columnShares).toBeUndefined()
      expect(setRowColumns(wider, "bottom", 0).columnShares).toBeUndefined()
    })

    it("is read back as saved, with or without heights", () => {
      const wider = setColumnShares(even, "top", [60, 40])
      expect(cleanWidgetLayout(wider, known)).toEqual(wider)
      expect(cleanWidgetLayout(setTopShare(wider, 0, 70), known)).toEqual(setTopShare(wider, 0, 70))
    })

    it.each([
      ["another number of columns", [[60, 20, 20]]],
      ["a list too many", [[60, 40], [60, 40]]],
      ["a width that is no number", [["60", 40]]],
      ["a column squeezed to nothing", [[99, 1]]],
      ["widths that do not fill the row", [[60, 20]]],
      ["no lists at all", "wide"],
    ])("reads as even with %s", (_what, stored) => {
      expect(cleanWidgetLayout({ ...even, columnShares: stored }, known)).toEqual(even)
    })
  })

  it("offers an app's own list in place of a board's, with its own empty words", () => {
    const own = [{ id: "pnl", label: "PnL Graph", icon: SparklesIcon }]
    expect(offeredWidgets({ offer: { choices: own } })).toBe(own)
    expect(offeredWidgets({ board: "crm" }).map((widget) => widget.id)).toContain("unread")
    expect(noWidgetsText({ offer: { choices: [], none: "No trading widgets." } })).toBe("No trading widgets.")
    expect(noWidgetsText({ offer: { choices: [] } })).toBe("No widgets yet.")
    expect(noWidgetsText({ board: "crm" })).toBe("No widgets yet.")
  })
})
