import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { describeMediaPick, mediaTypesStorageKey, readMediaTypesChoice, writeMediaTypesChoice } from "@/lib/video/media-pick"

function fakeStorage() {
  const values = new Map<string, string>()
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) }
}

describe("the Media panel's types, kept for the person across videos", () => {
  beforeEach(() => vi.stubGlobal("localStorage", fakeStorage()))
  afterEach(() => vi.unstubAllGlobals())

  it("comes back as ticked, per person, and a bad value reads as every type", () => {
    writeMediaTypesChoice(mediaTypesStorageKey("amy"), ["video", "audio"])
    expect(readMediaTypesChoice(mediaTypesStorageKey("amy"))).toEqual(["video", "audio"])
    expect(readMediaTypesChoice(mediaTypesStorageKey("ben"))).toEqual([])
    localStorage.setItem(mediaTypesStorageKey("amy"), '["gif"]')
    expect(readMediaTypesChoice(mediaTypesStorageKey("amy"))).toEqual([])
  })

  it("names the pick on the dropdown's button", () => {
    expect(describeMediaPick({ types: ["image"], collection: "video" }, [])).toBe("Images · This video only")
  })
})
