import { PGlite } from "@electric-sql/pglite"
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { DASHBOARD_NAMES, DASHBOARD_PAGE_ERRORS, dashboardSetup } from "@/lib/directory/dashboards"
import {
  dashboardWidgets,
  readDashboardPage,
  saveDashboardPageBody,
  saveDashboardSections,
  saveDashboardWidgets,
  setCoverEverywhere,
  setDashboardPageCover,
  setDashboardPageLock,
} from "@/server/directory/dashboard-pages"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * What the eight content dashboards keep for a site, read and saved by one set
 * of functions: a left page that always has its Dashboards block, the rows and
 * tabs as arranged, and Overview's layout.
 */

let client: PGlite
let database: TestDatabase
let site: string
let other: string

beforeAll(async () => {
  ;({ client, db: database } = await createTestDatabase())
})
beforeEach(async () => {
  site = (await insertWorkspace(database)).id
  other = (await insertWorkspace(database)).id
})
afterAll(() => client.close())

const words = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })
const page = (...content: object[]) => JSON.stringify({ type: "doc", content })

describe.each(DASHBOARD_NAMES)("the %s dashboard", (name) => {
  const { node, rows, tabs = [], widgets, starts } = dashboardSetup(name)

  it("puts its Dashboards block back, drops a block that is gone, and keeps the notes", async () => {
    expect((await readDashboardPage(name, site, database)).page.body).toContain(node)
    await saveDashboardPageBody(name, site, page({ type: "noteListingsNeeds" }, words("Call the bakery")), database)
    const { body } = (await readDashboardPage(name, site, database)).page
    expect(body).toContain(node)
    expect(body).toContain("Call the bakery")
    expect(body).not.toContain("noteListingsNeeds")
    expect((await readDashboardPage(name, other, database)).page.body).not.toContain("Call the bakery")
  })

  it("refuses a save while locked, and a page that is too long", async () => {
    await setDashboardPageLock(name, site, true, database)
    await expect(saveDashboardPageBody(name, site, page(words("Hi")), database)).rejects.toThrow(DASHBOARD_PAGE_ERRORS.locked)
    await setDashboardPageLock(name, site, false, database)
    await saveDashboardPageBody(name, site, page(words("Hi")), database)
    await expect(saveDashboardPageBody(name, site, "x".repeat(2_000_000), database)).rejects.toThrow(DASHBOARD_PAGE_ERRORS.tooLong)
  })

  it("keeps only its own rows and tabs, each once", async () => {
    const [row] = rows
    await saveDashboardSections(name, site, { hidden: ["overview", row, "nonsense"], order: [row, row], tabs: [...tabs, ...tabs, "nonsense"] }, database)
    const { sections } = await readDashboardPage(name, site, database)
    expect(sections).toEqual({ hidden: [row], order: [row], tabs: [...tabs] })
    expect((await readDashboardPage(name, other, database)).sections.hidden).toEqual([])
  })

  it("starts Overview with Needs you and short numbers, and keeps a saved layout as it was", async () => {
    const start = await dashboardWidgets(name, site, database)
    expect(start).toEqual(starts)
    expect(widgets.choices.find((widget) => widget.id === start.top.spots[0])?.label).toBe("Needs you")
    // Every card it starts with is one it has.
    expect([...start.top.spots, ...start.bottom.spots]).not.toContain(null)

    const id = widgets.choices.at(-1)!.id
    const arranged = { top: { columns: 1, spots: ["made-up"] }, bottom: { columns: 1, spots: [id] } }
    const kept = { top: { columns: 1, spots: [null] }, bottom: arranged.bottom }
    expect(await saveDashboardWidgets(name, site, arranged, database)).toEqual(kept)
    expect(await dashboardWidgets(name, site, database)).toEqual(kept)
    expect(await dashboardWidgets(name, other, database)).toEqual(starts)
  })
})

it("puts one cover on every dashboard of a site, keeping their notes and leaving other sites alone", async () => {
  const cover = { coverUrl: "gradient:sky", coverImages: ["/uploads/one.jpg"] }
  await setDashboardPageCover("listings", other, { coverUrl: "gradient:dusk", coverImages: [] }, database)
  await saveDashboardPageBody("listings", site, page(words("Call the bakery")), database)

  await setCoverEverywhere(site, cover, database)

  for (const name of DASHBOARD_NAMES) expect((await readDashboardPage(name, site, database)).page).toMatchObject(cover)
  expect((await readDashboardPage("listings", site, database)).page.body).toContain("Call the bakery")
  expect((await readDashboardPage("listings", other, database)).page.coverUrl).toBe("gradient:dusk")
  expect((await readDashboardPage("jobs", other, database)).page.coverUrl).toBeNull()
})
