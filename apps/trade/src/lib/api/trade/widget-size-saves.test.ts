import { describe, expect, it, vi } from "vitest"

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
// Each save answers with what got past its input check. What is then stored
// is tested against a real database in `prefs.test.ts` and `widgets.test.ts`.
vi.mock("@/server/trade/prefs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/trade/prefs")>()),
  saveTradingOverviewWidgets: async (_user: string, layout: unknown) => layout,
}))
vi.mock("@/server/trade/bots-dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/trade/bots-dashboard")>()),
  saveBotsWidgets: async (_user: string, layout: unknown) => layout,
}))
vi.mock("@/server/admin-dashboard/widgets", () => ({
  getWidgetLayout: vi.fn(),
  saveWidgetLayout: async (_site: string, _board: string, layout: unknown) => layout,
}))
vi.mock("@/server/workspaces/for-request", () => ({
  workspaceIdForRequest: async () => "site",
  publicPagesWorkspaceId: async () => "site",
}))

import { saveOverviewWidgets } from "@/lib/api/admin-dashboard"
import { saveBotsWidgetLayout } from "@/lib/api/trade/bots"
import { saveTradingOverviewLayout } from "@/lib/api/trade/trading-overview"

/**
 * Each Overview's save names the fields it takes, and drops the rest without
 * a word. One that left out the sizes would snap a widget or a column back to
 * even the moment it was let go.
 */
describe("a dragged size gets past every Overview's save", () => {
  const layout = {
    top: { columns: 2, spots: [null, null] },
    bottom: { columns: 2, spots: [null, null] },
    topShares: [50, 72.5],
    columnShares: [[62.5, 37.5]],
  }

  it.each([
    ["Trade's Overview", () => saveTradingOverviewLayout(layout)],
    ["the Bots Overview", () => saveBotsWidgetLayout(layout)],
    ["Admin's Overview", () => saveOverviewWidgets("admin", layout)],
    ["the CRM's Overview", () => saveOverviewWidgets("crm", layout)],
  ])("%s", async (_name, save) => {
    expect(await save()).toEqual(layout)
  })
})
