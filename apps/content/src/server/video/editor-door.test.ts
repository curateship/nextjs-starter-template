import { beforeEach, describe, expect, it, vi } from "vitest"

import { exportViewerId, findEditorCaller, mediaViewerId } from "@/server/video/project-guests"

/**
 * Who the editor's door lets in (Tyler, 30 Nov 2026: "do 2", of making the
 * video part admin-only): a signed-in admin, or a guest sent from Project. An
 * account that is only signed in is nobody here.
 */

const door = vi.hoisted(() => ({
  signedIn: null as { id: string; role: string } | null,
  guests: [] as { projectId: string }[],
}))

vi.mock("@/server/auth/security", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/auth/security")>()),
  findCurrentUser: async () => door.signedIn,
}))
vi.mock("@/server/video/project-handoff", () => ({ findBrowserGuests: async () => door.guests }))

beforeEach(() => {
  door.signedIn = null
  door.guests = []
})

describe("the editor's door", () => {
  it("asks nobody signed in to sign in", async () => {
    await expect(findEditorCaller()).rejects.toThrow("AUTH_REQUIRED")
  })

  it("lets a signed-in admin in as themselves", async () => {
    door.signedIn = { id: "admin-1", role: "admin" }
    expect(await findEditorCaller()).toEqual({ user: door.signedIn, guests: [] })
  })

  it("refuses an account that is signed in and no admin, and answers none of its file addresses", async () => {
    door.signedIn = { id: "member-1", role: "member" }
    await expect(findEditorCaller()).rejects.toThrow("FORBIDDEN")
    expect(await mediaViewerId("media-1")).toBeNull()
    expect(await exportViewerId("export-1")).toBeNull()
  })

  it("treats such an account holding a guest sign-in as the guest alone", async () => {
    door.signedIn = { id: "member-1", role: "member" }
    door.guests = [{ projectId: "project-1" }]
    expect(await findEditorCaller()).toEqual({ user: null, guests: door.guests })
  })
})
