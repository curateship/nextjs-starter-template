// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"

import { cmdHeld, FRAME_MS, isPlayKey, keyBelongsElsewhere, playheadKeyTarget } from "./editor-keys"

const key = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init)

afterEach(() => {
  document.body.innerHTML = ""
})

describe("whose key it is", () => {
  it("leaves keys to a text box, a window, a menu and a list", () => {
    document.body.innerHTML = `
      <input id="box" />
      <div role="dialog"><button id="in-window"></button></div>
      <div role="menu"><div id="in-menu" role="menuitem"></div></div>
      <div role="listbox"><div id="in-list" role="option"></div></div>
      <button id="plain"></button>`
    for (const id of ["box", "in-window", "in-menu", "in-list"]) {
      expect(keyBelongsElsewhere(document.getElementById(id))).toBe(true)
    }
    expect(keyBelongsElsewhere(document.getElementById("plain"))).toBe(false)
  })

  it("leaves the arrows to a slider or tabs, but not the other keys", () => {
    document.body.innerHTML = `<span id="slider" role="slider"></span>`
    const slider = document.getElementById("slider")
    expect(keyBelongsElsewhere(slider)).toBe(false)
    expect(keyBelongsElsewhere(slider, { arrows: true })).toBe(true)
  })
})

describe("Space", () => {
  it("plays, unless what it was pressed on used it", () => {
    const space = key({ code: "Space", key: " ", cancelable: true })
    expect(isPlayKey(space)).toBe(true)
    space.preventDefault()
    expect(isPlayKey(space)).toBe(false)
    expect(isPlayKey(key({ code: "Enter", key: "Enter" }))).toBe(false)
  })
})

describe("Cmd, never Control", () => {
  it("counts Cmd alone, and not Control or Cmd with Control or Option", () => {
    expect(cmdHeld(key({ key: "z", metaKey: true }))).toBe(true)
    expect(cmdHeld(key({ key: "z", metaKey: true, shiftKey: true }))).toBe(true)
    expect(cmdHeld(key({ key: "z", ctrlKey: true }))).toBe(false)
    expect(cmdHeld(key({ key: "z", metaKey: true, ctrlKey: true }))).toBe(false)
    expect(cmdHeld(key({ key: "z", metaKey: true, altKey: true }))).toBe(false)
  })
})

describe("where the arrows, Home and End move the playhead", () => {
  it("steps one frame, a second with Shift, and stops at the start and the end", () => {
    expect(playheadKeyTarget(key({ key: "ArrowRight" }), 1000, 5000)).toBeCloseTo(1000 + FRAME_MS)
    expect(playheadKeyTarget(key({ key: "ArrowLeft", shiftKey: true }), 1000, 5000)).toBe(0)
    expect(playheadKeyTarget(key({ key: "ArrowLeft" }), 10, 5000)).toBe(0)
    expect(playheadKeyTarget(key({ key: "ArrowRight", shiftKey: true }), 4500, 5000)).toBe(5000)
    expect(playheadKeyTarget(key({ key: "Home" }), 4500, 5000)).toBe(0)
    expect(playheadKeyTarget(key({ key: "End" }), 0, 5000)).toBe(5000)
  })

  it("leaves other keys, and arrows with Cmd, Control or Option, alone", () => {
    expect(playheadKeyTarget(key({ key: "a" }), 0, 5000)).toBeNull()
    expect(playheadKeyTarget(key({ key: "ArrowRight", metaKey: true }), 0, 5000)).toBeNull()
    expect(playheadKeyTarget(key({ key: "ArrowRight", ctrlKey: true }), 0, 5000)).toBeNull()
    expect(playheadKeyTarget(key({ key: "ArrowRight", altKey: true }), 0, 5000)).toBeNull()
  })
})
