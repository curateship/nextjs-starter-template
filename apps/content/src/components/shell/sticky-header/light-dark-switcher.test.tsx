// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  ThemeProvider,
  useTheme,
} from "@/components/shell/sticky-header/light-dark-switcher"

function CurrentTheme() {
  const { theme } = useTheme()
  return <span>{theme}</span>
}

describe("ThemeProvider public override", () => {
  beforeEach(() => {
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    document.documentElement.classList.remove("light", "dark")
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })

  it("pins the public scheme without replacing the visitor's saved choice", async () => {
    localStorage.setItem("theme", "light")
    const host = document.createElement("div")
    document.body.appendChild(host)
    const root = createRoot(host)

    await act(async () => {
      root.render(
        <ThemeProvider forcedTheme="dark" disableTransitionOnChange={false}>
          <CurrentTheme />
        </ThemeProvider>
      )
    })

    expect(host.textContent).toBe("dark")
    expect(document.documentElement.classList.contains("dark")).toBe(true)
    expect(localStorage.getItem("theme")).toBe("light")

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "d" }))
    })
    expect(localStorage.getItem("theme")).toBe("light")

    await act(async () => {
      root.render(
        <ThemeProvider disableTransitionOnChange={false}>
          <CurrentTheme />
        </ThemeProvider>
      )
    })

    expect(host.textContent).toBe("light")
    expect(document.documentElement.classList.contains("light")).toBe(true)

    await act(async () => root.unmount())
  })

  it("keeps the signed-in pages' choice apart from the public site's", async () => {
    localStorage.setItem("theme", "light")
    localStorage.setItem("admin-theme", "dark")
    const host = document.createElement("div")
    document.body.appendChild(host)
    const root = createRoot(host)
    const render = (storageKey: string) =>
      root.render(
        <ThemeProvider
          storageKey={storageKey}
          disableTransitionOnChange={false}
        >
          <CurrentTheme />
        </ThemeProvider>
      )

    await act(async () => render("theme"))
    expect(host.textContent).toBe("light")

    // Moving to a signed-in page reads that side's own choice.
    await act(async () => render("admin-theme"))
    expect(host.textContent).toBe("dark")
    expect(document.documentElement.classList.contains("dark")).toBe(true)

    // Changing it there leaves the public choice alone.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "d" }))
    })
    expect(localStorage.getItem("admin-theme")).toBe("light")
    expect(localStorage.getItem("theme")).toBe("light")

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "d" }))
    })
    expect(localStorage.getItem("admin-theme")).toBe("dark")
    await act(async () => render("theme"))
    expect(host.textContent).toBe("light")

    await act(async () => root.unmount())
  })
})
