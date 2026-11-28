import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import { FailedTable } from "./failed-table"

/**
 * The Failed list's own buttons are drawn in the header above it
 * (`HeaderActions`). Their condition once landed inside the header element as
 * words instead of code, so "selection.selected.size ? (" showed on screen
 * (Tyler, 28 Nov 2026: "error").
 */
describe("the Failed list's header buttons", () => {
  it("draws no code as words, with nothing ticked", () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <FailedTable failures={[]} error={null} onRefresh={async () => undefined} onOpenReplies={() => undefined} />
      </TooltipProvider>
    )
    expect(html).not.toContain("selection.selected")
    expect(html).not.toContain(": null")
  })
})
