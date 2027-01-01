// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const nav = vi.hoisted(() => ({ search: vi.fn(), navigate: vi.fn(), refused: vi.fn() }))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<object>()),
  useListSearchNavigate: () => nav.search,
  useListSort: () => vi.fn(),
  useOpenRecord: () => vi.fn(),
}))
vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<object>()), useNavigate: () => nav.navigate }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: nav.refused, dismissErrorToast: vi.fn() }))

import { StarIcon } from "lucide-react"

import { FeaturedSpots } from "@/components/directory/featured/featured-spots"
import { TooltipProvider } from "@/components/ui/tooltip"
import { type FeaturedSpot, FREE_SPOT } from "@/lib/directory/featured-spots"

/** Ending a spot asks first, says what isn't given back, and names one that would not end. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = () => {}
Element.prototype.scrollTo = () => {}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000)
const PAID: FeaturedSpot = {
  id: "paid",
  kind: "paid",
  title: "Ann Able",
  plan: "30 days",
  startsAt: inDays(-20),
  endsAt: inDays(3),
  running: true,
  endedWords: "",
  endedAt: null,
  amount: 2000,
  currency: "cad",
  buyerEmail: "ann@example.com",
}
const FREE: FeaturedSpot = { ...FREE_SPOT, id: "free", title: "Bo Best", running: true, endedWords: "", endedAt: null }
const OVER: FeaturedSpot = { ...PAID, id: "over", title: "Cy Core", running: false, endedWords: "Its days ran out", endedAt: inDays(-1) }

let root: Root
const end = vi.fn()
beforeEach(() => {
  window.localStorage.clear()
  for (const each of [...Object.values(nav), end]) each.mockReset()
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const open = (id: string, renews = false) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <FeaturedSpots
          name="featured-people"
          tab="featured"
          heading="Person"
          many="featured people"
          rows={[PAID, FREE, OVER]}
          page={{ page: 1, pageSize: 50, total: 3 }}
          search={{ open: id, spots: "all" }}
          frame={(panels) => (
            <>
              <div id="middle">{panels.middle}</div>
              <div id="right">{panels.right?.content}</div>
            </>
          )}
          onChanged={async () => undefined}
          wordsOf={(row) => ({
            line: "Chef",
            about: { icon: StarIcon, label: "Person", link: { to: "/admin/people", search: { open: row.id } } },
            renewal: renews ? { state: "on", at: inDays(3) } : undefined,
          })}
          end={end}
          describeError={(error) => (error as Error).message}
          none="Nobody is featured."
        />
      </TooltipProvider>
    )
  )

const right = () => document.getElementById("right")!
const button = (label: string) =>
  [...document.querySelectorAll("button")].filter((each) => !each.closest("[inert]") && (each.getAttribute("aria-label") ?? each.textContent)?.trim() === label).at(-1)
const click = (label: string) => act(async () => button(label)!.click())

it("says who paid and refunds nothing, and ends it only once that is answered", async () => {
  await open("paid")
  expect(right().textContent).toContain("within a week")
  await click("End the spot")
  expect(document.body.textContent).toContain("ann@example.com paid for it. Nothing is refunded.")
  expect(end).not.toHaveBeenCalled()
  await click("End the spot")
  expect(end).toHaveBeenCalledTimes(1)
  expect(end.mock.calls[0]![0]).toMatchObject({ id: "paid", kind: "paid" })
})

it("says how an admin's own is put back, and offers nothing on one that ended", async () => {
  await open("free")
  expect(right().textContent).toContain("When Featured is switched off")
  await click("End the spot")
  expect(document.body.textContent).toContain("Switch Featured on in the person to put it back.")
  await act(async () => root.unmount())
  root = createRoot(document.body.appendChild(document.createElement("div")))
  await open("over")
  expect(right().textContent).toContain("Its days ran out")
  expect(button("End the spot")).toBeUndefined()
  await click("Open the person")
  expect(nav.navigate).toHaveBeenCalledWith({ to: "/admin/people", search: { open: "over" } })
})

it("never calls a monthly spot ending soon while it renews", async () => {
  await open("paid", true)
  expect(right().textContent).toContain("Every month")
  expect(right().textContent).not.toContain("within a week")
})

it("names the ones that would not end, and leaves them ticked", async () => {
  end.mockImplementation(async (row: FeaturedSpot) => {
    if (row.id === "free") throw new Error("That spot is no longer active.")
  })
  await open("paid")
  await click("Mass select")
  const boxes = [...document.querySelectorAll<HTMLElement>("#middle tbody [role=checkbox]")]
  // The ended one can't be ticked.
  expect(boxes).toHaveLength(2)
  for (const box of boxes) await act(async () => box.click())
  await click("2 selected")
  await click("End the spots")
  await click("End 2 spots")
  expect(end).toHaveBeenCalledTimes(2)
  expect(nav.refused).toHaveBeenCalledWith("Bo Best could not be ended: That spot is no longer active.")
  expect(button("1 selected")).toBeDefined()
})
