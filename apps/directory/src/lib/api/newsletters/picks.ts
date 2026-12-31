import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { PLACE_KINDS, type PlaceKind } from "@/lib/newsletters/block-types"
import { adminGet, adminPost } from "@/server/guards"
import { picksOf, setPicks, type PickChoice } from "@/server/newsletters/picks"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** Put in the next newsletter, and Keep out of newsletters (Part 33). */

export type { PickChoice }

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ kind: z.enum(PLACE_KINDS) }))
  .handler(async ({ data, context }): Promise<Record<string, PickChoice>> => picksOf(await workspaceIdForRequest(context.user.id), data.kind))

const setFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ kind: z.enum(PLACE_KINDS), ids: z.array(z.string().min(1).max(36)).min(1).max(500), choice: z.enum(["in", "out"]).nullable() }))
  .handler(async ({ data, context }) => {
    await setPicks(await workspaceIdForRequest(context.user.id), data.kind, data.ids, data.choice)
  })

/** What is set for one kind of record, by the record's id. A record with neither is left out. */
export function loadNewsletterPicks(kind: PlaceKind) {
  return listFn({ data: { kind } })
}
export function setNewsletterPicks(kind: PlaceKind, ids: string[], choice: PickChoice | null) {
  return setFn({ data: { kind, ids, choice } })
}
