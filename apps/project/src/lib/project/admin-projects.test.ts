import { describe, expect, it } from "vitest"

import type { TaskCard } from "@/lib/api/project/tasks"
import { adminProjectColumn, newTaskProjectId } from "@/lib/project/admin-projects"

const column = adminProjectColumn({
  projectInfo: {
    web: { name: "Website", color: "blue", teamName: "Acme", movable: true },
    app: { name: "App", color: "green", teamName: "Acme", movable: true },
    old: { name: "Old site", color: "slate", teamName: "Acme", movable: false },
    logo: { name: "Logo", color: "red", teamName: "Brand", movable: true },
    own: { name: "Just me", color: "slate", teamName: null, movable: false },
  },
})
const task = (projectId: string) => ({ projectId, projectName: "?" }) as TaskCard

/** Tyler, 23 Oct 2026: "I should be able to select a project in the project col", and "all should be this". */
describe("the site admin's Project chip", () => {
  it("shows the project's own name and colour", () => {
    expect(column.of(task("web"))).toMatchObject({ name: "Website", color: "blue" })
    expect(column.of(task("own"))).toMatchObject({ name: "Just me" })
  })

  it("offers every task the same list: Just me, then each team's open projects under its name", () => {
    const list = [
      [null, "Just me"],
      ["Acme", "App"],
      ["Acme", "Website"],
      ["Brand", "Logo"],
    ]
    expect(column.choices!(task("web")).map((choice) => [choice.group, choice.name])).toEqual(list)
    expect(column.choices!(task("own")).map((choice) => [choice.group, choice.name])).toEqual(list)
  })

  it("offers Just me by its stand-in id before the list exists", () => {
    const fresh = adminProjectColumn({
      projectInfo: { web: { name: "Website", color: "blue", teamName: "Acme", movable: true } },
    })
    expect(fresh.choices!(task("web")).map((choice) => choice.id)).toEqual(["personal", "web"])
  })
})

/** Tyler, 14 Dec 2026: "when i add a task, It wont show up", with My tasks filtered to Just me. */
describe("the project New task starts on", () => {
  const mine = [
    { projectId: "own", projectName: "Just me" },
    { projectId: "web", projectName: "Acme · Website" },
  ]
  it("is Just me's stand-in id when filtered to the own list, from a task of it", () => {
    expect(newTaskProjectId("own", mine)).toBe("personal")
  })
  it("is Just me's stand-in id when filtered to the own list with no task in it, from Filter's projects", () => {
    expect(newTaskProjectId("own", [], [{ id: "own", name: "Just me" }])).toBe("personal")
  })
  it("is a team's project as picked, and nothing when no project is", () => {
    expect(newTaskProjectId("web", mine, [{ id: "web", name: "Acme · Website" }])).toBe("web")
    expect(newTaskProjectId(undefined, mine)).toBeUndefined()
  })
})
