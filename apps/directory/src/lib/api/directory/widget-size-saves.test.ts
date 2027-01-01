import { expect, it, vi } from "vitest"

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
// is cleaned by `cleanWidgetLayout`, tested in `overview-widgets.test.ts`.
vi.mock("@/server/directory/dashboard-pages", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/directory/dashboard-pages")>()),
  saveDashboardWidgets: async (_name: string, _owner: string, layout: unknown) => layout,
}))
vi.mock("@/server/workspaces/for-request", () => ({
  workspaceIdForRequest: async () => "site",
  publicPagesWorkspaceId: async () => "site",
}))

import { dashboardDoors } from "@/lib/api/directory/dashboard-pages"

/**
 * An Overview's save names the fields it takes, and drops the rest without a
 * word. One that left out the sizes would snap a widget or a column back to
 * even the moment it was let go.
 */
it("lets a dragged size past an Overview's save", async () => {
  const layout = {
    top: { columns: 2, spots: [null, null] },
    bottom: { columns: 2, spots: [null, null] },
    topShares: [50, 72.5],
    columnShares: [[62.5, 37.5]],
  }
  expect(await dashboardDoors("listings").widgets.save(layout)).toEqual(layout)
})
