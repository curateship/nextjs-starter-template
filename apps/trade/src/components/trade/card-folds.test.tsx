// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import { CardFolds, PageCardFolds } from "@/components/trade/card-folds"
import { OptionCard } from "@/components/trade/option-card"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  loadRememberedFolds,
  saveRememberedFolds,
} from "@/lib/api/trade/card-folds"

vi.mock("@/lib/api/trade/card-folds", () => ({
  loadRememberedFolds: vi.fn(),
  saveRememberedFolds: vi.fn(async () => ({ saved: true })),
  getCardFoldsErrorMessage: () => "Not remembered",
}))

// A save sends the whole list, so a page that has not read it yet must not
// write one, or every other screen's folds are gone.
it("never saves over the account's folds before it has read them, and carries them to the next page", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.useFakeTimers()
  let answer!: (value: { folds: Record<string, boolean> }) => void
  vi.mocked(loadRememberedFolds).mockReturnValue(
    new Promise((done) => (answer = done))
  )
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  const card = (
    <>
      <OptionCard id="layout" title="Layout">
        Inside
      </OptionCard>
      <OptionCard id="other-card" title="Other">
        Inside
      </OptionCard>
    </>
  )
  const fold = (name: string) =>
    act(async () =>
      host.querySelector<HTMLElement>(`[aria-label="${name}"]`)!.click()
    )
  try {
    await act(async () =>
      root.render(
        <TooltipProvider>
          <PageCardFolds>{card}</PageCardFolds>
        </TooltipProvider>
      )
    )
    await fold("Hide Layout")
    await act(async () => vi.advanceTimersByTimeAsync(2000))
    expect(saveRememberedFolds).not.toHaveBeenCalled()

    expect(host.querySelector('[aria-label="Hide Other"]')).not.toBeNull()
    await act(async () => answer({ folds: { "other-card": false } }))
    // A card already on the page folds the way it was left.
    expect(host.querySelector('[aria-label="Show Other"]')).not.toBeNull()
    expect(saveRememberedFolds).toHaveBeenCalledExactlyOnceWith({
      "other-card": false,
      layout: false,
    })

    // The dashboard read its folds before that, and must not undo it.
    await act(async () =>
      root.render(
        <TooltipProvider>
          <CardFolds key="dashboard" initial={{ "other-card": false }}>
            {card}
          </CardFolds>
        </TooltipProvider>
      )
    )
    expect(host.querySelector('[aria-label="Show Layout"]')).not.toBeNull()
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.useRealTimers()
  }
})
