import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { tagSchema } from "@/lib/travel/schemas"
import { userPost } from "@/server/guards"
import { deleteTag, renameTag } from "@/server/travel/trip-tags"

const renameFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ from: tagSchema, to: tagSchema }))
  .handler(async ({ data, context }) => renameTag(context.user.id, data))

const deleteFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tag: tagSchema }))
  .handler(async ({ data, context }) => deleteTag(context.user.id, data.tag))

/** Renames a tag on every trip that has it (Travel features 8, part 9), and gives the name it was saved under. */
export function renameTripTag(from: string, to: string) {
  return renameFn({ data: { from, to } })
}
export function deleteTripTag(tag: string) {
  return deleteFn({ data: { tag } })
}
