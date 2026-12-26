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
// is cleaned by `cleanWidgetLayout`, tested in `overview-widgets.test.ts`.
vi.mock("@/server/directory/listings-dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/directory/listings-dashboard")>()),
  saveListingsWidgets: async (_owner: string, layout: unknown) => layout,
}))
vi.mock("@/server/events/events-dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/events/events-dashboard")>()),
  saveEventsWidgets: async (_owner: string, layout: unknown) => layout,
}))
vi.mock("@/server/jobs/jobs-dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/jobs/jobs-dashboard")>()),
  saveJobsWidgets: async (_owner: string, layout: unknown) => layout,
}))
vi.mock("@/server/real-estate/real-estate-dashboard", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/real-estate/real-estate-dashboard")>()),
  saveRealEstateWidgets: async (_owner: string, layout: unknown) => layout,
}))
vi.mock("@/server/workspaces/for-request", () => ({
  workspaceIdForRequest: async () => "site",
  publicPagesWorkspaceId: async () => "site",
}))

import { saveListingsWidgetLayout } from "@/lib/api/directory/listings-dashboard"
import { saveEventsWidgetLayout } from "@/lib/api/events/events-dashboard"
import { saveJobsWidgetLayout } from "@/lib/api/jobs/jobs-dashboard"
import { saveRealEstateWidgetLayout } from "@/lib/api/real-estate/real-estate-dashboard"

/**
 * Each Overview's save names the fields it takes, and drops the rest without a
 * word. One that left out the sizes would snap a widget or a column back to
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
    ["the Listings Overview", () => saveListingsWidgetLayout(layout)],
    ["the Events Overview", () => saveEventsWidgetLayout(layout)],
    ["the Jobs Overview", () => saveJobsWidgetLayout(layout)],
    ["the Real estate Overview", () => saveRealEstateWidgetLayout(layout)],
  ])("%s", async (_name, save) => {
    expect(await save()).toEqual(layout)
  })
})
