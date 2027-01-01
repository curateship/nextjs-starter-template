import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { cleanWidgetLayout, type WidgetLayout, widgetSizeFields } from "@/lib/admin-dashboard/overview-widgets"
import { ownUnitsSchema, type OwnUnits } from "@/lib/fitness/app-settings"
import { DEFAULT_PROGRAMS_WIDGETS, PROGRAMS_WIDGET_IDS } from "@/lib/fitness/programs-widgets"
import { PROGRAMS_SECTIONS } from "@/lib/fitness/programs-search"
import { PAGE_MAX_LENGTH } from "@/lib/notes/page-body"
import { coverImagesSchema, coverSchema } from "@/lib/notes/page-cover"
import {
  getProgramPage,
  getProgramsPage,
  saveProgramPageBody,
  saveProgramsPageBody,
  saveProgramsSections,
  setProgramPageCover,
  setProgramPageLock,
  setProgramsPageCover,
  upsertProgramsPage,
} from "@/server/fitness/pages"
import { ownUnitsFor, saveOwnUnits } from "@/server/fitness/profile"
import {
  createProgramNote,
  listProgramNotes,
  pinProgramNote,
  saveProgramNote,
} from "@/server/fitness/program-notes"
import { userGet, userPost } from "@/server/guards"

export type { ProgramNote } from "@/server/fitness/program-notes"
export type { ProgramsSections } from "@/server/fitness/pages"

const id = z.string().min(1).max(36)
const body = z.string().max(PAGE_MAX_LENGTH)
const cover = { coverUrl: coverSchema, coverImages: coverImagesSchema }

/** A program's left page and the person's notes on it. */
const programPageFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ programId: id }))
  .handler(async ({ data, context }) => ({
    page: await getProgramPage(context.user.id, data.programId),
    notes: await listProgramNotes(context.user.id, data.programId),
  }))

export function loadProgramLeftPage(programId: string) {
  return programPageFn({ data: { programId } })
}

const programPageChangeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("save"), programId: id, body }),
      z.object({ action: z.literal("lock"), programId: id, locked: z.boolean() }),
      z.object({ action: z.literal("cover"), programId: id, ...cover }),
    ])
  )
  .handler(async ({ data, context }) => {
    const user = context.user.id
    if (data.action === "save") await saveProgramPageBody(user, data.programId, data.body)
    else if (data.action === "lock") await setProgramPageLock(user, data.programId, data.locked)
    else await setProgramPageCover(user, data.programId, data)
  })

export function changeProgramPage(data: Parameters<typeof programPageChangeFn>[0]["data"]) {
  return programPageChangeFn({ data })
}

const noteFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("create"), programId: id }),
      z.object({ action: z.literal("save"), noteId: id, body }),
      z.object({ action: z.literal("pin"), noteId: id, pinned: z.boolean() }),
    ])
  )
  .handler(async ({ data, context }): Promise<{ id?: string }> => {
    const user = context.user.id
    if (data.action === "create") return createProgramNote(user, data.programId)
    if (data.action === "save") await saveProgramNote(user, data.noteId, data.body)
    else await pinProgramNote(user, data.noteId, data.pinned)
    return {}
  })

export function changeProgramNote(data: Parameters<typeof noteFn>[0]["data"]) {
  return noteFn({ data })
}

/** Overview's saved layout, or what everybody starts with. */
const programsPageFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => {
    const { widgets, ...read } = await getProgramsPage(context.user.id)
    return { ...read, widgets: cleanWidgetLayout(widgets, PROGRAMS_WIDGET_IDS, DEFAULT_PROGRAMS_WIDGETS) }
  })

/** The read on its way, in the browser alone, so the left page and Overview's layout come in one request. */
let pageRead: ReturnType<typeof programsPageFn> | null = null

export function loadProgramsLeftPage() {
  // Never shared on the server, where the next request may be somebody else's.
  if (typeof window === "undefined") return programsPageFn()
  pageRead ??= programsPageFn().finally(() => {
    pageRead = null
  })
  return pageRead
}

const widgetRow = z.object({
  columns: z.number().int().min(0).max(4),
  spots: z.array(z.string().max(80).nullable()).max(4),
})

const saveWidgetsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ top: widgetRow, bottom: widgetRow, ...widgetSizeFields }))
  .handler(async ({ data, context }): Promise<WidgetLayout> => {
    const layout = cleanWidgetLayout(data, PROGRAMS_WIDGET_IDS, DEFAULT_PROGRAMS_WIDGETS)
    await upsertProgramsPage(context.user.id, { widgets: layout })
    return layout
  })

export function saveProgramsWidgets(layout: WidgetLayout) {
  return saveWidgetsFn({ data: layout })
}

/** The Programs dashboard's own page: its words, lock, cover, and which rows its Dashboards block shows. */
const programsPageChangeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("save"), body }),
      z.object({ action: z.literal("lock"), locked: z.boolean() }),
      z.object({ action: z.literal("cover"), ...cover }),
      z.object({
        action: z.literal("sections"),
        hidden: z.array(z.enum(PROGRAMS_SECTIONS)).max(PROGRAMS_SECTIONS.length),
        order: z.array(z.enum(PROGRAMS_SECTIONS)).max(PROGRAMS_SECTIONS.length),
      }),
    ])
  )
  .handler(async ({ data, context }) => {
    const user = context.user.id
    if (data.action === "save") await saveProgramsPageBody(user, data.body)
    else if (data.action === "lock") await upsertProgramsPage(user, { locked: data.locked })
    else if (data.action === "cover") await setProgramsPageCover(user, { coverUrl: data.coverUrl, coverImages: data.coverImages })
    else await saveProgramsSections(user, data)
  })

export function changeProgramsPage(data: Parameters<typeof programsPageChangeFn>[0]["data"]) {
  return programsPageChangeFn({ data })
}

/** The person's own units, plates and weekly goal. Only ever their own row. */
const ownUnitsFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => ownUnitsFor(context.user.id))

export function loadOwnUnits() {
  return ownUnitsFn()
}

const saveOwnUnitsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(ownUnitsSchema.partial())
  .handler(async ({ data, context }) => saveOwnUnits(context.user.id, data))

export function saveMyUnits(change: Partial<OwnUnits>) {
  return saveOwnUnitsFn({ data: change })
}
