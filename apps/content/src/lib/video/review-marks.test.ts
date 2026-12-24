import { describe, expect, it } from "vitest"

import { createInitialEditorState, editorReducer, type EditorState } from "@/components/video-editor/editor-store"
import { levelOffer, savedReview, timelineReviewSchema, withChoice, type ReviewChoices } from "@/lib/video/review-marks"
import { DEFAULT_WALK_EDIT_SETTINGS, type FinderLevel } from "@/lib/video/walk-edit-settings"

const at = (level: FinderLevel, on = true) => ({ ...DEFAULT_WALK_EDIT_SETTINGS, finders: { ...DEFAULT_WALK_EDIT_SETTINGS.finders, shaky: { on, level } } })
const chosen = (letters: string): ReviewChoices => [...letters].reduce<ReviewChoices>((all, letter) => withChoice(all, "shaky", letter as "k" | "c"), {})

/** The offer of a stricter level (review-list.md, Features/15 Part 6). */
describe("the level offer", () => {
  it("comes at 8 Keeps of the last 10, and not at 7 or before there are ten", () => {
    expect(levelOffer(chosen("kkkkkkkkcc"), at("medium"))).toEqual({ kind: "shaky", keeps: 8, level: "low" })
    expect(levelOffer(chosen("kkkkkkkccc"), at("medium"))).toBeNull()
    expect(levelOffer(chosen("kkkkkkkk"), at("medium"))).toBeNull()
    // Only the last ten count.
    expect(levelOffer(chosen("ccccckkkkkkkkkk"), at("medium"))?.keeps).toBe(10)
  })

  it("moves one level, and offers nothing at Only the worst or with the finder off", () => {
    expect(levelOffer(chosen("kkkkkkkkkk"), at("high"))?.level).toBe("medium")
    expect(levelOffer(chosen("kkkkkkkkkk"), at("low"))).toBeNull()
    expect(levelOffer(chosen("kkkkkkkkkk"), at("medium", false))).toBeNull()
  })

  it("counts found rows only, gives a Keep back on Undo, and forgets a kind for good once put off", () => {
    const keep = (state: EditorState, key: string) => editorReducer(state, { type: "REVIEW_KEEP", keys: [key], markIds: [], kind: "shaky" })
    let state = createInitialEditorState({ aspect: "16:9", tracks: [], review: { marks: [{ id: "m", startMs: 0, endMs: 1_000 }] } })
    state = editorReducer(state, { type: "REVIEW_KEEP", keys: [], markIds: ["m"] })
    expect(state.reviewChoices).toEqual({})
    state = keep(keep(state, "walk:shaky:0"), "walk:shaky:5000")
    expect(state.reviewChoices).toEqual({ shaky: "kk" })
    state = editorReducer(state, { type: "UNDO" })
    expect(state.reviewChoices).toEqual({ shaky: "k" })
    state = editorReducer(state, { type: "REDO" })
    state = editorReducer(state, { type: "REVIEW_CHOICES_CLEAR", kind: "shaky" })
    expect(state.reviewChoices).toEqual({})
    // Undo takes the Keep back and not the offer's count.
    state = editorReducer(state, { type: "UNDO" })
    expect(state.reviewKept).toEqual(["walk:shaky:0"])
    expect(state.reviewChoices).toEqual({})
  })

  it("counts a Cut, and saves with the timeline", () => {
    const walk = { id: "a", kind: "video" as const, name: "a", mediaId: "walk", startMs: 0, durationMs: 20_000, trimStartMs: 0 }
    let state = createInitialEditorState({ aspect: "16:9", tracks: [{ id: "footage", muted: false, clips: [walk] }] })
    state = editorReducer(state, { type: "REVIEW_CUT", stretches: [{ startMs: 5_000, endMs: 7_000 }], kind: "shaky" })
    const saved = savedReview([], [], state.reviewChoices)
    expect(saved).toEqual({ choices: { shaky: "c" } })
    expect(timelineReviewSchema.parse(saved)).toEqual(saved)
    expect(savedReview([], [], {})).toBeUndefined()
  })
})
