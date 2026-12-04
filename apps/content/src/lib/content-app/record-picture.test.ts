import { describe, expect, it } from "vitest"

import {
  NO_PICTURE,
  pictureCropSchema,
  pictureCropStyle,
  pictureLetter,
  readRecordPicture,
  recordPictureUrlSchema,
} from "./record-picture"

describe("a project's or a flow's picture", () => {
  it("counts the drawn sky and an empty address as no picture, so the letter tile shows", () => {
    expect(readRecordPicture("", null)).toEqual(NO_PICTURE)
    expect(readRecordPicture("sky", { x: 0, y: 0, width: 1, height: 1 })).toEqual(NO_PICTURE)
  })

  it("keeps a picture with no crop on the middle square, and reads a stored crop back", () => {
    expect(readRecordPicture("/media/a.png", null)).toEqual({ url: "/media/a.png", crop: null })
    const crop = { x: 0.25, y: 0, width: 0.5, height: 1 }
    expect(readRecordPicture("/media/a.png", crop)).toEqual({ url: "/media/a.png", crop })
    expect(readRecordPicture("/media/a.png", { x: "left" })).toEqual({ url: "/media/a.png", crop: null })
  })

  it("refuses a crop that runs past the picture or is a sliver", () => {
    expect(pictureCropSchema.safeParse({ x: 0.6, y: 0, width: 0.5, height: 1 }).success).toBe(false)
    expect(pictureCropSchema.safeParse({ x: 0, y: 0, width: 0, height: 1 }).success).toBe(false)
    expect(pictureCropSchema.safeParse({ x: 0.5, y: 0, width: 0.5, height: 1 }).success).toBe(true)
  })

  it("takes an empty address or one of this site's or an https address, never another site's //", () => {
    expect(recordPictureUrlSchema.safeParse("").success).toBe(true)
    expect(recordPictureUrlSchema.safeParse("/api/media/a.png").success).toBe(true)
    expect(recordPictureUrlSchema.safeParse("https://cdn.test/a.png").success).toBe(true)
    expect(recordPictureUrlSchema.safeParse("//evil.test/a.png").success).toBe(false)
    expect(recordPictureUrlSchema.safeParse("javascript:alert(1)").success).toBe(false)
  })

  it("places the picture so the crop's square fills the box", () => {
    // The right half of a 2:1 picture: the picture is twice the box's width and starts one box to the left.
    expect(pictureCropStyle({ x: 0.5, y: 0, width: 0.5, height: 1 })).toEqual({ width: "200%", height: "100%", left: "-100%", top: "0%" })
  })

  it("shows the name's first letter or digit, or ? for none", () => {
    expect(pictureLetter("  sample: desk")).toBe("S")
    expect(pictureLetter("3 cities")).toBe("3")
    expect(pictureLetter("—")).toBe("?")
  })
})
