import { describe, expect, it } from "vitest"

import { mediaPreparation, preparationStep } from "@/lib/video/media-preparation"

const video = { file_type: "video", proxy_status: "ready", filmstrip_status: "ready" }

describe("mediaPreparation", () => {
  it("is ready once both the smooth copy and the frames are", () => {
    expect(mediaPreparation(video)).toBe("ready")
  })

  it("is preparing while either is queued, being made, or not yet discovered", () => {
    expect(mediaPreparation({ ...video, proxy_status: "queued" })).toBe("preparing")
    expect(mediaPreparation({ ...video, filmstrip_status: "generating" })).toBe(
      "preparing"
    )
    expect(
      mediaPreparation({ ...video, proxy_status: null, filmstrip_status: null })
    ).toBe("preparing")
  })

  it("says failed as soon as either gave up, even while the other is still going", () => {
    expect(
      mediaPreparation({ ...video, proxy_status: "error", filmstrip_status: "generating" })
    ).toBe("failed")
  })

  it("never marks a picture or a sound, which get neither", () => {
    expect(
      mediaPreparation({ file_type: "image", proxy_status: null, filmstrip_status: null })
    ).toBe("ready")
    expect(
      mediaPreparation({ file_type: "audio", proxy_status: null, filmstrip_status: null })
    ).toBe("ready")
  })
})

describe("preparationStep", () => {
  const getting = {
    proxy_status: "generating",
    proxy_stage: null,
    proxy_progress: null,
    proxy_note: null,
    filmstrip_status: "queued",
    filmstrip_stage: null,
    filmstrip_progress: null,
  } as const

  it("says a file not picked up yet is waiting its turn", () => {
    expect(preparationStep({ ...getting, proxy_status: "queued" })).toEqual({ text: "Waiting its turn", percent: null })
    expect(preparationStep({ ...getting, proxy_status: null })).toEqual({ text: "Waiting its turn", percent: null })
  })

  it("names the smooth copy's step and its percent", () => {
    expect(preparationStep(getting)).toEqual({ text: "Downloading the original", percent: null })
    expect(preparationStep({ ...getting, proxy_stage: "downloading", proxy_progress: 30 })).toEqual({ text: "Downloading the original", percent: 30 })
    expect(preparationStep({ ...getting, proxy_stage: "converting", proxy_progress: 42 })).toEqual({ text: "Making the smooth copy", percent: 42 })
    expect(preparationStep({ ...getting, proxy_stage: "saving", proxy_progress: null })).toEqual({ text: "Saving the smooth copy", percent: null })
  })

  it("moves on to the frames once the smooth copy is made or has failed", () => {
    const made = { ...getting, proxy_status: "ready" }
    expect(preparationStep(made)).toEqual({ text: "Waiting to make the frames", percent: null })
    expect(preparationStep({ ...made, filmstrip_status: "generating", filmstrip_stage: "converting", filmstrip_progress: 61 })).toEqual({ text: "Making the frames", percent: 61 })
    expect(preparationStep({ ...made, proxy_status: "error", filmstrip_status: "generating", filmstrip_stage: "saving", filmstrip_progress: null }).text).toBe("Saving the frames")
  })

  it("says the disk is full before anything else", () => {
    expect(preparationStep({ ...getting, proxy_status: "queued", proxy_note: "full" }).text).toBe("Waiting for room on the server's disk")
  })
})
