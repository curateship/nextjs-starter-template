// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { CoverImage } from "@/components/viral/cover-image"

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const draw = (src: string | null, alt?: string) => act(() => root.render(<CoverImage src={src} alt={alt} fallback={<span data-stand-in="" />} />))
const picture = () => container.querySelector("img")
const standIn = () => container.querySelector("[data-stand-in]")

describe("a cover picture", () => {
  it("says what it is when it stands alone, and says nothing beside its own title", () => {
    draw("https://pictures.test/a.jpg", "Desk stretch, slide 1")
    expect(picture()?.getAttribute("alt")).toBe("Desk stretch, slide 1")
    draw("https://pictures.test/a.jpg")
    expect(picture()?.getAttribute("alt")).toBe("")
  })

  it("shows the stand-in with no address, and when the picture will not load", () => {
    draw(null)
    expect(picture()).toBeNull()
    expect(standIn()).not.toBeNull()

    draw("https://pictures.test/gone.jpg")
    expect(standIn()).toBeNull()
    act(() => picture()?.dispatchEvent(new Event("error")))
    expect(picture()).toBeNull()
    expect(standIn()).not.toBeNull()
  })

  it("tries a new address after another one failed", () => {
    draw("https://pictures.test/gone.jpg")
    act(() => picture()?.dispatchEvent(new Event("error")))
    draw("https://pictures.test/new.jpg")
    expect(picture()?.getAttribute("src")).toBe("https://pictures.test/new.jpg")
  })
})
