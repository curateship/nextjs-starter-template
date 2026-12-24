import { describe, expect, it } from "vitest"

import { flowProjectTarget, flowRowTarget, flowSearchOfProject } from "./flow-place"
import { flowStepAwaitsPaidWork } from "./run-shape"
import { runProjectWords, runSavedWords } from "./run-view"

/** Where a Flow address leads since Flow moved into projects (Tyler, 28 Nov 2026: "I want to merge flow to projects"). */
describe("where a Flow address leads", () => {
  it("is the Flow row of the Projects dashboard outside a project", () => {
    expect(flowRowTarget({ edit: "f1" })).toEqual({ projectId: null, search: { section: "flow", edit: "f1" } })
    expect(flowRowTarget({ tab: "runs", run: "r1" })).toEqual({ projectId: null, search: { section: "flow", tab: "runs", run: "r1" } })
  })

  it("keeps a project's runs on its Flow tab, and sends a flow's canvas to the Flow row", () => {
    expect(flowProjectTarget("p1", { tab: "runs", run: "r1", step: "s1" })).toEqual({
      projectId: "p1",
      search: { pane: "flow", run: "r1", step: "s1" },
    })
    expect(flowProjectTarget("p1", { tab: "runs" })).toEqual({ projectId: "p1", search: { pane: "flow" } })
    expect(flowProjectTarget("p1", { edit: "f1" })).toEqual({ projectId: null, search: { section: "flow", edit: "f1" } })
  })

  it("reads a project's Flow tab back as Runs", () => {
    expect(flowSearchOfProject({ run: "r1", q: "talk" })).toEqual({ tab: "runs", run: "r1", q: "talk" })
  })
})

describe("a run's project in words", () => {
  it("names the saved project, the one it was started from, or none", () => {
    expect(runProjectWords({ saved: true, projectName: "Launch", startedProjectName: null })).toBe("Launch")
    expect(runProjectWords({ saved: true, projectName: null, startedProjectName: null })).toBe("Its project was deleted")
    expect(runProjectWords({ saved: false, projectName: null, startedProjectName: "Launch" })).toBe("Launch")
    expect(runProjectWords({ saved: false, projectName: null, startedProjectName: null })).toBe("No project")
  })
})

describe("a step waiting on work already paid for", () => {
  it("is a clip or an editor loop being made, which a project's cap never stops", () => {
    expect(flowStepAwaitsPaidWork(null)).toBe(false)
    expect(flowStepAwaitsPaidWork({ phase: "making" })).toBe(false)
    expect(flowStepAwaitsPaidWork({ phase: "making", shotId: "shot-1" })).toBe(true)
    expect(flowStepAwaitsPaidWork({ phase: "making", files: { C1: { status: "making", shotId: "shot-2" } } })).toBe(true)
    expect(flowStepAwaitsPaidWork({ phase: "making", files: { M1: { status: "made", mediaId: "m1" } } })).toBe(false)
  })
})

it("never names a deleted project null (Polish/20 Part 47)", () => {
  expect(runSavedWords({ projectName: "Launch" })).toBe("Saved in Launch")
  expect(runSavedWords({ projectName: null })).toBe("Saved. Its project was deleted")
})
