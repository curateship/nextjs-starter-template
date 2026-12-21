// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))

// The panel's server calls pull in the database and the export worker, which a browser test can't load.
vi.mock("@tanstack/react-start", () => {
  const chain: Record<string, unknown> = {}
  for (const step of ["middleware", "inputValidator", "validator", "server", "client"]) chain[step] = () => chain
  chain.handler = () => async () => undefined
  return { createServerFn: () => chain, createMiddleware: () => chain, createServerOnlyFn: (work: unknown) => work, createIsomorphicFn: () => chain }
})
vi.mock("@/components/social/day-lines", () => ({
  DayLines: ({ data }: { data: unknown[] }) => <div data-testid="lines">{JSON.stringify(data)}</div>,
}))

import { ViewsByDay } from "@/components/archive/archive-item-panel"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

type Posts = Parameters<typeof ViewsByDay>[0]["posts"]
const post = (days: { day: string; views: number }[]) =>
  [{ network: "youtube", handle: "@walks", postedAt: null, status: "posted", views: 0, url: null, days }] as unknown as Posts

let root: Root | null = null
const draw = async (posts: Posts) => {
  const host = document.createElement("div")
  root = createRoot(host)
  await act(async () => root?.render(<ViewsByDay posts={posts} />))
  return host
}
afterEach(async () => act(async () => root?.unmount()))

describe("Views, day by day", () => {
  it("is not there with no post, no reading, or one day's reading", async () => {
    for (const posts of [[] as unknown as Posts, post([]), post([{ day: "2026-12-18", views: 40 }])]) {
      expect((await draw(posts)).innerHTML).toBe("")
    }
  })

  it("draws the post's own readings once there are two days of them", async () => {
    const host = await draw(post([{ day: "2026-12-17", views: 12 }, { day: "2026-12-18", views: 40 }]))
    expect(host.textContent).toContain("Views, day by day")
    expect(host.textContent).toContain("YouTube @walks")
    expect(host.querySelector('[data-testid="lines"]')?.textContent).toMatch(/"post0":12.*"post0":40/)
  })
})
