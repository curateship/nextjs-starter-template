import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { BIN_KINDS, type BinKind } from "@/lib/fitness/bin"
import { deleteForGood, listBin, listProgramBin, moveToBin, putBack } from "@/server/fitness/bin"
import { userGet, userPost } from "@/server/guards"

export type { BinRow } from "@/server/fitness/bin"

const id = z.string().min(1).max(36)

/** One program's Bin, or with no program the binned programs themselves. */
const loadFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ programId: id.optional(), personId: id.optional() }))
  .handler(async ({ data, context }) =>
    data.programId
      ? listBin(context.user.id, data.programId)
      : listProgramBin(context.user.id, data.personId ?? context.user.id)
  )

export function loadBin(input: { programId?: string; personId?: string }) {
  return loadFn({ data: input })
}

const changeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({ action: z.enum(["bin", "putBack", "forGood"]), kind: z.enum(BIN_KINDS), ids: z.array(id).min(1).max(100) })
  )
  .handler(async ({ data, context }) => {
    const work = data.action === "bin" ? moveToBin : data.action === "putBack" ? putBack : deleteForGood
    return work(context.user.id, data.kind, data.ids)
  })

export function changeBin(action: "bin" | "putBack" | "forGood", kind: BinKind, ids: string[]) {
  return changeFn({ data: { action, kind, ids } })
}
