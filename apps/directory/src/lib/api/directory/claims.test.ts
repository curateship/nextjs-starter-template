import { beforeEach, describe, expect, it, vi } from "vitest"

// A server function only runs inside the real server, so here it calls its
// handler straight through its input check, as a signed-in admin.
vi.mock("@tanstack/react-start", async (importOriginal) => {
  type Handler = (ctx: { data: unknown; context: unknown }) => unknown
  const builder = (parse: (value: unknown) => unknown = (value) => value) => ({
    inputValidator: (schema: { parse: (value: unknown) => unknown }) => builder((value) => schema.parse(value)),
    middleware: () => builder(parse),
    handler:
      (fn: Handler) =>
      (ctx: { data?: unknown } = {}) =>
        fn({ data: parse(ctx.data), context: { user: { id: "admin-1" } } }),
  })
  return {
    ...(await importOriginal<typeof import("@tanstack/react-start")>()),
    createServerFn: () => builder(),
    createServerOnlyFn: (fn: unknown) => fn,
  }
})

const { send } = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock("@/server/directory/mail", () => ({ sendDirectoryEmail: send }))
vi.mock("@/server/workspaces/for-request", () => ({ workspaceIdForRequest: async () => "site-1" }))
vi.mock("@/server/directory/claims", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/directory/claims")>()),
  reviewClaim: async (_site: string, _id: string, input: { decision: "approve" | "reject" }) => ({
    claim: { status: input.decision === "approve" ? "approved" : "rejected", reviewNote: "" },
    listingTitle: "Harbour Table",
    claimantEmail: "sam@example.com",
  }),
  reviewEditRequest: async () => ({ listingId: "listing-1", ownerEmail: "owner@example.com", listingTitle: "Harbour Table" }),
}))

import { decideClaim, decideEditRequest } from "@/lib/api/directory/claims"

/**
 * A claim or an owner's changes are decided whether or not the email goes,
 * and the screen is told which, so it can warn the admin (polish/16, Part 37).
 */
describe("deciding a claim or an owner's changes", () => {
  beforeEach(() => send.mockReset())

  it("says the email went when it did", async () => {
    send.mockResolvedValue({ delivered: true })
    expect(await decideClaim({ id: "claim-1", decision: "approve" })).toEqual({ status: "approved", emailed: true })
    expect(await decideEditRequest({ id: "change-1", decision: "reject" })).toEqual({ listingId: "listing-1", emailed: true })
  })

  it("holds the decision and says so when the email was not sent", async () => {
    send.mockResolvedValue({ delivered: false })
    expect(await decideClaim({ id: "claim-1", decision: "reject" })).toEqual({ status: "rejected", emailed: false })
    expect(await decideEditRequest({ id: "change-1", decision: "approve" })).toEqual({ listingId: "listing-1", emailed: false })
  })
})
