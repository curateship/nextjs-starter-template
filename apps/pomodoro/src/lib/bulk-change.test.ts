import { expect, it, vi } from "vitest"

import { BULK_LIMIT, inParts, type BulkChange } from "@/lib/bulk-change"

const ids = Array.from({ length: BULK_LIMIT * 2 + 3 }, (_, index) => `${index}`)
const all = (done: string[]): BulkChange => ({ done, same: [], kept: [] })

it("sends a long selection in parts, in order, and adds up what they say", async () => {
  const send = vi.fn(async (part: string[]) => all(part))
  const result = await inParts(ids, send, String)
  expect(send.mock.calls.map(([part]) => part.length)).toEqual([BULK_LIMIT, BULK_LIMIT, 3])
  expect(result.done).toEqual(ids)
})

it("stops at a part that fails, and keeps it and the rest with the reason", async () => {
  const send = vi.fn(async (part: string[]) => {
    if (part[0] === `${BULK_LIMIT}`) throw new Error("The connection was lost.")
    return all(part)
  })
  const result = await inParts(ids, send, (error) => (error as Error).message)
  expect(result.done).toHaveLength(BULK_LIMIT)
  expect(result.kept).toHaveLength(BULK_LIMIT + 3)
  expect(result.kept[0]).toEqual({ id: `${BULK_LIMIT}`, reason: "The connection was lost" })
  expect(send).toHaveBeenCalledTimes(2)
})

it("fails as a whole when nothing was changed yet", async () => {
  await expect(inParts(ids, async () => Promise.reject(new Error("No")), String)).rejects.toThrow("No")
})
