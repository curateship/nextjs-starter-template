// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { describe, expect, it } from "vitest"

import { AddressText, addressHref } from "@/components/content-app/address-text"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

describe("an address in a narrow panel", () => {
  it("may break after each / . and @, and nowhere else", () => {
    const host = document.createElement("div")
    const root = createRoot(host)
    act(() => root.render(<AddressText text="willow.sample@outlook.com" />))
    expect(host.innerHTML).toBe("willow.<wbr>sample@<wbr>outlook.<wbr>com")
    expect(host.textContent).toBe("willow.sample@outlook.com")
    act(() => root.unmount())
  })

  it("opens on https when the link names no scheme, and never as a script", () => {
    expect(addressHref("deskstretch.example/guide")).toBe("https://deskstretch.example/guide")
    expect(addressHref("http://a.example")).toBe("http://a.example")
    expect(addressHref("javascript:alert(1)")).toBe("https://javascript:alert(1)")
  })
})
