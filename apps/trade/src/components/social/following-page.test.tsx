// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, ...props }: React.ComponentProps<"a"> & { to: string }) => (
    <a href={to} {...props} />
  ),
  useRouter: () => ({ invalidate: vi.fn() }),
}))
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ config: { dashboardRowsPerPage: 25 } }),
}))
vi.mock("@/lib/api/trade/copy-trading", () => ({
  getCopyErrorMessage: vi.fn(),
  readViewerRelation: vi.fn(),
  resumeCopying: vi.fn(),
  setFollowing: vi.fn(),
  stopCopying: vi.fn(),
  unfollowMany: vi.fn(),
}))
vi.mock("@/components/social/copy-dialog", () => ({ CopyDialog: () => null }))

import { FollowingPage } from "@/components/social/following-page"
import { TooltipProvider } from "@/components/ui/tooltip"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

it("links to the traders when nobody is followed yet", async () => {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <FollowingPage rows={[]} />
      </TooltipProvider>
    )
  )
  expect(host.textContent).toContain("You follow nobody yet.")
  const link = [...host.querySelectorAll("a")].find(
    (one) => one.textContent === "Open traders"
  )
  expect(link?.getAttribute("href")).toBe("/traders")
})
