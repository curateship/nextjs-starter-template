// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"

import { NewRecord, NewText } from "@/components/shared/three-panel/new-record"

vi.mock("@/lib/toast/error-toast", () => ({ dismissErrorToast: vi.fn(), showErrorToast: vi.fn() }))
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
const create = vi.fn(async ({ title }: { title: string }) => ({ id: title }))
const onCreated = vi.fn()

async function draw(left = false) {
  const place = document.body.appendChild(document.createElement("div"))
  root = createRoot(place)
  await act(async () =>
    root.render(
      <NewRecord
        noun="big job"
        left={left}
        empty={{ title: "" }}
        missing={({ title }) => ({ title: title.trim() ? undefined : "Give it a title." })}
        describeError={String}
        create={create}
        onCreated={onCreated}
      >
        {(form) => <NewText form={form} name="title" label="Title" max={30} example="Line cook" />}
      </NewRecord>
    )
  )
}
const box = (id = "new-big-job-title") => document.getElementById(id) as HTMLInputElement
const click = (name: string) =>
  act(async () => {
    const found = [...document.querySelectorAll("button")].find(
      (each) => each.getAttribute("aria-label") === name || each.textContent === name
    )
    if (!found) throw new Error(`No "${name}" button`)
    found.click()
  })
const type = (value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(), value)
    box().dispatchEvent(new Event("input", { bubbles: true }))
  })

afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.clearAllMocks()
})

it("marks the missing answer and makes nothing", async () => {
  await draw()
  await click("New big job")
  expect(box().getAttribute("aria-invalid")).toBe("false")
  await click("Create big job")
  expect(document.getElementById("new-big-job-title-problem")?.textContent).toBe("Give it a title.")
  expect(document.activeElement).toBe(box())
  expect(create).not.toHaveBeenCalled()
})

it("keeps what was typed after it is closed, and empties once the record is made", async () => {
  await draw()
  await click("New big job")
  await type("Cook")
  await click("New big job")
  expect(box()).toBeNull()
  await click("New big job")
  expect(box().value).toBe("Cook")
  await click("Create big job")
  expect(create).toHaveBeenCalledWith({ title: "Cook" })
  expect(onCreated).toHaveBeenCalledWith({ id: "Cook" })
  await click("New big job")
  expect(box().value).toBe("")
})

it("keeps the words and stays open when the record can't be made", async () => {
  create.mockRejectedValueOnce(new Error("no"))
  await draw()
  await click("New big job")
  await type("Cook")
  await click("Create big job")
  expect(box().value).toBe("Cook")
  expect(onCreated).not.toHaveBeenCalled()
})

it("counts the letters for the last 20 only", async () => {
  await draw()
  await click("New big job")
  await type("123456789")
  expect(document.body.textContent).not.toContain("/30")
  await type("1234567890")
  expect(document.body.textContent).toContain("10/30")
})

it("gives the left panel's own boxes other ids than the list's", async () => {
  await draw(true)
  await click("New big job")
  expect(box("new-big-job-left-title")).not.toBeNull()
})
