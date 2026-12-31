// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"

// A server function only runs inside the real server, so here it calls its
// handler straight through its input check.
vi.mock("@tanstack/react-start", async (importOriginal) => {
  type Handler = (ctx: { data: unknown; context: unknown }) => unknown
  const builder = (parse: (value: unknown) => unknown = (value) => value) => ({
    inputValidator: (schema: { parse: (value: unknown) => unknown }) => builder((value) => schema.parse(value)),
    middleware: () => builder(parse),
    handler:
      (fn: Handler) =>
      (ctx: { data?: unknown } = {}) =>
        fn({ data: parse(ctx.data), context: { user: { id: "me" } } }),
  })
  return {
    ...(await importOriginal<typeof import("@tanstack/react-start")>()),
    createServerFn: () => builder(),
    createServerOnlyFn: (fn: unknown) => fn,
  }
})
const row = vi.hoisted(() => ({ read: vi.fn() }))
vi.mock("@/server/travel/trips-dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/travel/trips-dashboard")>()),
  getTripsPageAndSections: row.read,
  countSavedPlaces: async () => 3,
}))

import { loadTripsPage, loadTripsWidgets } from "@/lib/api/travel/trips-dashboard"

const LAYOUT = { top: { columns: 2, spots: ["next-trip", null] }, bottom: { columns: 2, spots: [null, null] } }

afterEach(() => {
  vi.unstubAllGlobals()
  row.read.mockReset()
})

/**
 * The Trips dashboard asks for its left page and for Overview's layout as it
 * opens. Both are in one row, so both come from one request (the performance
 * audit of 31 Dec 2026).
 */
describe("the Trips dashboard's opening read", () => {
  it("reads the left page and Overview's layout in one request", async () => {
    row.read.mockResolvedValue({ page: null, sections: { hidden: [], order: [] }, widgets: LAYOUT })
    const [page, widgets] = await Promise.all([loadTripsPage(), loadTripsWidgets()])
    expect(row.read).toHaveBeenCalledTimes(1)
    expect(page.savedCount).toBe(3)
    expect(widgets).toEqual(LAYOUT)
  })

  it("keeps no answer, so the next visit reads the row again", async () => {
    row.read.mockResolvedValue({ page: null, sections: { hidden: [], order: [] }, widgets: LAYOUT })
    await loadTripsPage()
    await loadTripsWidgets()
    expect(row.read).toHaveBeenCalledTimes(2)
  })

  it("tries again after a read that failed", async () => {
    row.read.mockRejectedValueOnce(new Error("no signal"))
    await expect(Promise.all([loadTripsPage(), loadTripsWidgets()])).rejects.toThrow("no signal")
    row.read.mockResolvedValue({ page: null, sections: { hidden: [], order: [] }, widgets: LAYOUT })
    expect(await loadTripsWidgets()).toEqual(LAYOUT)
  })

  it("shares no read on the server, where the next request may be somebody else's", async () => {
    vi.stubGlobal("window", undefined)
    row.read.mockResolvedValue({ page: null, sections: { hidden: [], order: [] }, widgets: LAYOUT })
    await Promise.all([loadTripsPage(), loadTripsWidgets()])
    expect(row.read).toHaveBeenCalledTimes(2)
  })
})
