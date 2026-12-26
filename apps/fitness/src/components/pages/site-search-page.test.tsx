// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  Link: ({ children, to, className }: { children: React.ReactNode; to?: string; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}))
vi.mock("@/components/shell/public-page-frame", () => ({
  PublicPageFrame: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))
vi.mock("@/components/shared/site-search-form", () => ({
  SiteSearchForm: ({ children }: { children: React.ReactNode }) => <form>{children}</form>,
}))

import { SiteSearchPage } from "@/components/pages/site-search-page"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

it("repeats the searched word when nothing matches", async () => {
  await act(async () => root.render(<SiteSearchPage query=" zzzz " results={[]} />))

  expect(container.textContent).toContain('Nothing matches "zzzz". Try a different word or phrase.')
})

it("makes the title the one link of a result, stretched over its card", async () => {
  await act(async () =>
    root.render(
      <SiteSearchPage
        query="pricing"
        results={[{ type: "Page", title: "Pricing", path: "/pricing", snippet: "What each plan costs." }]}
      />
    )
  )

  const card = container.querySelector<HTMLElement>('li [data-slot="card"]')!
  const links = card.querySelectorAll("a")
  expect(links).toHaveLength(1)
  expect(links[0]!.textContent).toBe("Pricing")
  // The link's `after` covers the card, which has to be the box it is
  // measured against.
  expect(links[0]!.className).toContain("after:absolute")
  expect(links[0]!.className).toContain("after:inset-0")
  expect(card.className).toContain("relative")
})
