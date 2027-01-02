// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { HeaderBack } from "@/components/shared/header-back"
import { TooltipProvider } from "@/components/ui/tooltip"

/** The way back in a panel's header: what it is called, where it sits, and what a click does. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))

let root: Root
beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const back = () => document.querySelector<HTMLElement>("[data-slot=header-back]")!

it("is a named button that does what it is given", async () => {
  const leave = vi.fn()
  await act(async () =>
    root.render(
      <TooltipProvider>
        <HeaderBack label="Back to projects" onClick={leave} />
      </TooltipProvider>
    )
  )
  expect(back().tagName).toBe("BUTTON")
  expect(back().getAttribute("aria-label")).toBe("Back to projects")
  await act(async () => back().click())
  expect(leave).toHaveBeenCalledTimes(1)
})

it("is a real link when it has somewhere to go", async () => {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <HeaderBack label="Back to traders" to="/admin/traders" />
      </TooltipProvider>
    )
  )
  expect(back().tagName).toBe("A")
  expect(back().getAttribute("href")).toBe("/admin/traders")
  expect(back().getAttribute("aria-label")).toBe("Back to traders")
})

it("sits 4px out of the header's padding, so its arrow starts where the table's words do", async () => {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <HeaderBack label="Back" onClick={() => undefined} />
      </TooltipProvider>
    )
  )
  expect(back().className).toContain("-ml-1")
  expect(back().className).toContain("size-8")
  expect(back().querySelector("svg")?.getAttribute("class")).toContain("size-4")
})

it("turns and can't be clicked again while it is busy", async () => {
  const leave = vi.fn()
  await act(async () =>
    root.render(
      <TooltipProvider>
        <HeaderBack label="Back to the week" busy onClick={leave} />
      </TooltipProvider>
    )
  )
  await act(async () => back().click())
  expect(leave).not.toHaveBeenCalled()
  expect(back().querySelector("svg")?.getAttribute("class")).toContain("animate-spin")
})
