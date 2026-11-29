import { describe, expect, it } from "vitest"

import { isWinner, type ViralVideo } from "@/lib/viral/viral"

function video(times: number | null, score = 10): ViralVideo {
  return { outlier: { times, typicalViews: 1_000 }, score: { score } } as unknown as ViralVideo
}

describe("a winner, as the Hooks library counts one", () => {
  it("counts the Outlier badge or a score of 70 as a winner", () => {
    expect(isWinner(video(2))).toBe(true)
    expect(isWinner(video(1.9))).toBe(false)
    expect(isWinner(video(null, 70))).toBe(true)
  })
})
