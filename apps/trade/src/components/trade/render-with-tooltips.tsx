import * as React from "react"
import { createRoot as createPlainRoot } from "react-dom/client"
import { renderToStaticMarkup as renderPlain } from "react-dom/server"

import { TooltipProvider } from "@/components/ui/tooltip"

/**
 * For tests only: React's own two renderers, under the tooltip provider the
 * app draws everything in.
 */
export function createRoot(container: Element): ReturnType<typeof createPlainRoot> {
  const root = createPlainRoot(container)
  return {
    render: (children: React.ReactNode) => root.render(<TooltipProvider>{children}</TooltipProvider>),
    unmount: () => root.unmount(),
  }
}

export function renderToStaticMarkup(children: React.ReactNode): string {
  return renderPlain(<TooltipProvider>{children}</TooltipProvider>)
}

/** The words that show when an element is pointed at, once its wait is over. */
export async function tipOf(element: Element): Promise<string> {
  // The tests' browser has no layout, so it has nothing that watches sizes.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  await React.act(async () => {
    element.dispatchEvent(new Event("pointermove", { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 550))
  })
  return document.querySelector('[data-slot="tooltip-content"]')?.textContent ?? ""
}
