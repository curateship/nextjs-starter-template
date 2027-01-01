// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { NameDialog } from "@/components/shared/dashboard/name-dialog"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { TooltipProvider } from "@/components/ui/tooltip"

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

const settle = () => act(async () => new Promise<void>((done) => setTimeout(done, 20)))

/** A dropdown that asks for a name, and a window that asks once more before it saves. */
function RenameThenAsk({ onSave }: { onSave: () => void }) {
  const [name, setName] = React.useState("Beach")
  const [asking, setAsking] = React.useState(false)
  return (
    <TooltipProvider>
      <NameDialog
        open
        title="Rename tag"
        description="The new name goes on every trip."
        inputId="rename"
        value={name}
        onValueChange={setName}
        maxLength={40}
        placeholder="Beach"
        busy={false}
        submitLabel="Save name"
        onSubmit={() => setAsking(true)}
        onClose={() => undefined}
      />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Join Beach with Seaside?"
        description="This can't be undone."
        confirmLabel="Join tags"
        onConfirm={onSave}
      />
    </TooltipProvider>
  )
}

test("a window opened from a dropdown keeps the keyboard, though no key or mouse was used since the dropdown opened", async () => {
  const onSave = vi.fn()
  await act(async () => root.render(<RenameThenAsk onSave={onSave} />))
  await settle()
  const box = document.querySelector<HTMLInputElement>("#rename")!
  // Sent with no key pressed, as a browser's own autofill or a script sends it.
  await act(async () => box.form!.requestSubmit())
  await settle()

  const asked = document.querySelector<HTMLElement>("[data-slot=dialog-content]")!
  expect(asked.textContent).toContain("Join Beach with Seaside?")
  // The dropdown once took the keyboard back, the window took it again, and the two never stopped.
  expect(asked.contains(document.activeElement)).toBe(true)
  // The dropdown is still there behind it, with what was typed.
  expect(document.querySelector<HTMLInputElement>("#rename")?.value).toBe("Beach")

  const join = [...asked.querySelectorAll("button")].find((each) => each.textContent === "Join tags")!
  await act(async () => join.click())
  expect(onSave).toHaveBeenCalledTimes(1)
})
