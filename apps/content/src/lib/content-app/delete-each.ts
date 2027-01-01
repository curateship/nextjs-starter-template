import type { BulkChange } from "@/lib/bulk-change"

/**
 * Deletes these together, for a server that refuses all of them when it must
 * keep one, such as a flow's run with a step being made. Refused, they are
 * asked for one at a time, so the rest still go and the kept ones are named
 * with their reason. A single one's refusal is left to whoever asked.
 */
export async function deleteEach(ids: readonly string[], remove: (ids: string[]) => Promise<unknown>, describeError: (error: unknown) => string): Promise<BulkChange> {
  try {
    await remove([...ids])
    return { done: [...ids], same: [], kept: [] }
  } catch (error) {
    if (ids.length <= 1) throw error
  }
  const change: BulkChange = { done: [], same: [], kept: [] }
  for (const id of ids) {
    try {
      await remove([id])
      change.done.push(id)
    } catch (error) {
      change.kept.push({ id, reason: describeError(error).replace(/\.$/, "") })
    }
  }
  return change
}

/**
 * The same for a server that deletes one at a time. Each is asked for once, all
 * together, so one refusal never has the rest asked for twice. A single one's
 * refusal is left to whoever asked.
 */
export async function deleteOneByOne(ids: readonly string[], remove: (id: string) => Promise<unknown>, describeError: (error: unknown) => string): Promise<BulkChange> {
  if (ids.length === 1) {
    await remove(ids[0]!)
    return { done: [...ids], same: [], kept: [] }
  }
  const answers = await Promise.allSettled(ids.map((id) => remove(id)))
  const change: BulkChange = { done: [], same: [], kept: [] }
  answers.forEach((answer, index) => {
    const id = ids[index]!
    if (answer.status === "fulfilled") change.done.push(id)
    else change.kept.push({ id, reason: describeError(answer.reason).replace(/\.$/, "") })
  })
  return change
}
