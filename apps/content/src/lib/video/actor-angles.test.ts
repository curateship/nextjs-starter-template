import { describe, expect, it } from "vitest"

import { anglesButtonLabel, missingAngles } from "@/lib/video/actor-angles"

describe("an actor's missing angles", () => {
  it("counts a side as there when a picture is labelled with it", () => {
    expect(missingAngles([null, "Front"]).map((angle) => angle.id)).toEqual(["left", "right"])
    expect(missingAngles([null, "Left profile"]).map((angle) => angle.id)).toEqual(["right"])
    expect(missingAngles(["left side", "RIGHT"])).toEqual([])
    // "Bright" is not "right".
    expect(missingAngles(["Bright smile"]).map((angle) => angle.id)).toEqual(["left", "right"])
  })

  it("says on the button what it makes and its price", () => {
    expect(anglesButtonLabel(missingAngles([]), "$0.08")).toBe("Make left and right side · $0.08")
    expect(anglesButtonLabel(missingAngles(["Left"]), "$0.04")).toBe("Make right side · $0.04")
  })
})
