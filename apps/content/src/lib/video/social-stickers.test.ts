import { describe, expect, it } from "vitest"

import {
  fitSocialBox,
  isSocialClip,
  newSocialSticker,
  socialExportWindows,
  socialMovingMs,
  socialNaturalSize,
  socialPreviewMs,
  SOCIAL_PLACING_MS,
  socialStickerMarkup as markupWith,
  subscribeCursor,
  SUBSCRIBE_PRESS_MS,
  BELL_PRESS_MS,
  wrapSocialText,
  type SocialClip,
  type SocialPen,
} from "@/lib/video/social-stickers"
import { shapePathsMarkup } from "@/lib/video/shapes"
import { clipSchema } from "@/lib/video/timeline-schema"

const TALL = { width: 1080, height: 1920 }

/** A letter is half its size wide, and every emoji has a picture but the flag, still being read, and the ghost, which has none. */
const PEN: SocialPen = {
  measure: (letters, fontSize) => (letters.length * fontSize) / 2,
  emoji: (emoji) => (emoji === "🇨🇦" ? undefined : emoji === "👻" ? null : `data:${emoji}`),
}
const socialStickerMarkup = (clip: SocialClip, frame: typeof TALL, atMs: number, picture: string | null) => markupWith(clip, frame, atMs, picture, PEN)

function sticker(fields: Partial<SocialClip>): SocialClip {
  return {
    id: "s1",
    kind: "shape",
    shape: "comment",
    x: 0.1,
    y: 0.2,
    toX: 0.9,
    toY: 0.35,
    durationMs: 3500,
    ...fields,
  }
}

describe("cutting words into lines", () => {
  it("keeps words whole and lines under the width", () => {
    const lines = wrapSocialText("one two three four five six seven", 20, 120, 5)
    expect(lines.every((line) => line.length <= Math.floor(120 / (20 * 0.55)))).toBe(true)
    expect(lines.join(" ")).toBe("one two three four five six seven")
  })

  it("stops at the most lines and ends the last with …", () => {
    const lines = wrapSocialText("a ".repeat(200), 30, 200, 2)
    expect(lines).toHaveLength(2)
    expect(lines[1].endsWith("…")).toBe(true)
  })

  it("breaks a word longer than a line", () => {
    expect(wrapSocialText("x".repeat(30), 20, 110, 5)).toEqual(["x".repeat(10), "x".repeat(10), "x".repeat(10)])
  })
})

describe("what a sticker is", () => {
  it("is a shape clip with a social shape, and an arrow is not", () => {
    expect(isSocialClip({ kind: "shape", shape: "subscribe" })).toBe(true)
    expect(isSocialClip({ kind: "shape", shape: "arrow" })).toBe(false)
    expect(isSocialClip({ kind: "text", shape: "comment" })).toBe(false)
  })

  it("saves through the timeline's own check", () => {
    const parsed = clipSchema.safeParse({
      id: "s1",
      kind: "shape",
      name: "Comment reply",
      startMs: 0,
      durationMs: 3500,
      trimStartMs: 0,
      shape: "comment",
      text: "Hi",
      socialPlatform: "youtube",
      socialName: "Tyler",
      pictureUrl: "https://media.example.com/me.png",
      pointsUp: true,
      x: 0.1,
      y: 0.2,
      toX: 0.9,
      toY: 0.3,
    })
    expect(parsed.success).toBe(true)
  })

  it("is never drawn as an arrow by the shape drawer", () => {
    expect(shapePathsMarkup({ ...sticker({}), shape: "comment" }, TALL, 1)).toBe("")
  })
})

describe("drawing one", () => {
  it("writes typed words as words, never as markup", () => {
    const markup = socialStickerMarkup(
      sticker({ text: '<script>alert("x")</script>', socialName: "A&B" }),
      TALL,
      1000,
      null
    )
    expect(markup).not.toContain("<script>")
    expect(markup).toContain("&lt;script&gt;")
    expect(markup).toContain("A&amp;B")
  })

  it("uses the picture when there is one, and the first letter when not", () => {
    const withPicture = socialStickerMarkup(sticker({ socialName: "Sam" }), TALL, 1000, "data:image/png;base64,AAAA")
    expect(withPicture).toContain('href="data:image/png;base64,AAAA"')
    const without = socialStickerMarkup(sticker({ socialName: "Sam" }), TALL, 1000, null)
    expect(without).not.toContain("<image")
    expect(without).toContain(">S</text>")
  })

  it("gives each sticker's picture and shadow ids of its own", () => {
    const one = socialStickerMarkup(sticker({ id: "a1" }), TALL, 1000, "x")
    const two = socialStickerMarkup(sticker({ id: "b2" }), TALL, 1000, "x")
    expect(one).toContain('id="social-a1-avatar"')
    expect(two).toContain('id="social-b2-avatar"')
  })

  it("draws the three comment looks differently", () => {
    const looks = (["tiktok", "instagram", "youtube"] as const).map((socialPlatform) =>
      socialStickerMarkup(sticker({ socialPlatform }), TALL, 1000, null)
    )
    expect(new Set(looks).size).toBe(3)
    expect(looks[0]).toContain("Reply to")
    expect(looks[2]).toContain("#0f0f0f")
  })
})

describe("emoji in a sticker's words", () => {
  const drawn = (fields: Partial<SocialClip>) => socialStickerMarkup(sticker(fields), TALL, 1000, null)

  it("draws one as a picture in its square, with the letters either side placed round it", () => {
    // 34 pixel letters from 112: "Hi " is 51 wide and the square 40.8, then a space of 17.
    const markup = drawn({ text: "Hi 🔥 there" })
    expect(markup).toContain('<image x="163.00"')
    expect(markup).toContain('width="40.80" height="40.80" href="data:🔥"/>')
    expect(markup).toMatch(/<text x="220\.8"[^>]*>there<\/text>/)
  })

  it("keeps centred words centred", () => {
    // 38 pixel letters: a square of 45.6 and " me" of 57, round 290.
    expect(drawn({ shape: "link-in-bio", text: "🔥 me" })).toContain('<image x="238.70"')
  })

  it("shows the browser's own while the picture is read, and a gap when there is none", () => {
    expect(drawn({ text: "Hi 🇨🇦" })).toContain(">🇨🇦</text>")
    expect(drawn({ text: "Hi 👻" })).not.toContain("👻")
  })

  it("puts an emoji that starts the name on the round picture, whole", () => {
    expect(drawn({ socialName: "👍🏽 Sam" }).match(/data:👍🏽/g)).toHaveLength(2)
  })

  it("never cuts one in two, at the end of a line or at the most characters", () => {
    const family = "👨‍👩‍👧"
    expect(wrapSocialText(family.repeat(5), 20, 110, 5)).toEqual([family.repeat(4), family])
    expect(wrapSocialText(`${"x".repeat(9)}${family}`, 20, 110, 5)).toEqual(["x".repeat(9), family])
    expect(drawn({ text: `${"x".repeat(197)}${family}` })).not.toMatch(/\u{200D}|data:/u)
  })
})

describe("the Subscribe button's film", () => {
  const subscribe = sticker({ shape: "subscribe", socialPlatform: "youtube" })

  it("says Subscribe before the press and Subscribed after it", () => {
    expect(socialStickerMarkup(subscribe, TALL, SUBSCRIBE_PRESS_MS - 1, null)).toContain(">Subscribe<")
    expect(socialStickerMarkup(subscribe, TALL, SUBSCRIBE_PRESS_MS, null)).toContain(">Subscribed<")
  })

  it("is the button alone, even with a name and picture saved on it", () => {
    const markup = socialStickerMarkup({ ...subscribe, socialName: "Sam" }, TALL, 1000, "data:me")
    expect(markup).not.toContain("Sam")
    expect(markup).not.toContain("<image")
    expect(socialNaturalSize(subscribe)).toEqual({ width: 270, height: 84 })
    const fresh = newSocialSticker("subscribe", TALL, { name: "Sam", pictureUrl: "https://media.example.com/me.png" })
    expect(fresh).toMatchObject({ socialName: undefined, pictureUrl: undefined })
    expect(fresh.toX - fresh.x).toBeCloseTo(0.45)
  })

  it("starts as YouTube's on a wide video only, and a comment as TikTok's on any (Polish/21 Part 8)", () => {
    const me = { name: "Sam", pictureUrl: null }
    const start = (kind: "subscribe" | "comment", width: number, height: number) => newSocialSticker(kind, { width, height }, me).socialPlatform
    expect(start("subscribe", 1920, 1080)).toBe("youtube")
    expect(start("subscribe", 1080, 1080)).toBe("tiktok")
    expect(start("subscribe", 1080, 1920)).toBe("tiktok")
    expect(start("comment", 1920, 1080)).toBe("tiktok")
  })

  it("brings the cursor in, presses, and takes it away", () => {
    expect(subscribeCursor(0, "tiktok")).toBeNull()
    expect(subscribeCursor(SUBSCRIBE_PRESS_MS, "tiktok")?.scale).toBe(0.85)
    expect(subscribeCursor(1500, "tiktok")?.scale).toBe(1)
    expect(subscribeCursor(2000, "tiktok")).toBeNull()
    expect(socialMovingMs({ ...subscribe, socialPlatform: "tiktok" })).toBe(1900)
  })

  it("on YouTube goes on to the bell and presses it, and the bell fills in", () => {
    const onButton = subscribeCursor(SUBSCRIBE_PRESS_MS, "youtube")!
    const onBell = subscribeCursor(BELL_PRESS_MS, "youtube")!
    expect(onBell.x).toBeCloseTo(52)
    expect(onBell.y).toBeCloseTo(56)
    expect(onBell.scale).toBe(0.85)
    expect(onBell.x).toBeLessThan(onButton.x)
    expect(subscribeCursor(3000, "youtube")).toBeNull()
    // The cursor is the only other white fill with a path, and it is dark edged.
    const filledBell = /fill="#ffffff" stroke="#ffffff"/
    expect(socialStickerMarkup(subscribe, TALL, BELL_PRESS_MS - 1, null)).not.toMatch(filledBell)
    expect(socialStickerMarkup(subscribe, TALL, BELL_PRESS_MS, null)).toMatch(filledBell)
  })

  it("is drawn every frame until the cursor has gone, then once", () => {
    const windows = socialExportWindows(subscribe, 30)
    expect(socialMovingMs(subscribe)).toBe(3000)
    expect(windows.at(-1)).toEqual({ fromMs: 3000, toMs: 3500, atMs: 3500 })
    expect(windows.length).toBe(Math.ceil(3000 / (1000 / 30)) + 1)
  })
})

describe("entrances", () => {
  it("draws a still sticker with no entrance as one picture", () => {
    expect(socialExportWindows(sticker({ animation: "none" }), 30)).toEqual([
      { fromMs: 0, toMs: 3500, atMs: 3500 },
    ])
  })

  it("draws Pop across its quarter second, then still", () => {
    const windows = socialExportWindows(sticker({ animation: "pop" }), 30)
    expect(windows.at(-1)?.fromMs).toBe(240)
  })

  it("shows a paused sticker arrived, picked or not, so letting go of it does not grow it", () => {
    // On its first frame, where a new sticker lands: Pop would draw it 35% bigger.
    expect(socialPreviewMs(0, false, true)).toBe(SOCIAL_PLACING_MS)
    expect(socialPreviewMs(0, false, false)).toBe(SOCIAL_PLACING_MS)
    // Past its arrival, an unpicked one is drawn at the playhead, cursor and all.
    expect(socialPreviewMs(800, false, false)).toBe(800)
    // Playing, every moment as it is, the arrival too.
    expect(socialPreviewMs(0, true, true)).toBe(0)
  })
})

describe("its box", () => {
  it("starts the shape of the sticker", () => {
    const fields = newSocialSticker("comment", TALL, { name: "Tyler", pictureUrl: null })
    const size = socialNaturalSize({ id: "n", durationMs: 1, kind: "shape", ...fields })
    const boxRatio = ((fields.toX - fields.x) * TALL.width) / ((fields.toY - fields.y) * TALL.height)
    expect(boxRatio).toBeCloseTo(size.width / size.height, 2)
    expect(fields.socialName).toBe("Tyler")
  })

  it("grows its box when the words grow", () => {
    const short = sticker({ text: "Hi" })
    const long = sticker({ text: "word ".repeat(40) })
    expect(fitSocialBox(long, TALL).toY).toBeGreaterThan(fitSocialBox(short, TALL).toY)
  })
})
