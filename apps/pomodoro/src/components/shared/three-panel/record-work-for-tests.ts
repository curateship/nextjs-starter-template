import type { RecordWork } from "@/components/shared/three-panel/record-actions"

/** For tests of an open record: `useRecordWork` with no list behind it, so a job is done and nothing is read again. */
export function recordWorkForTests(changes: Partial<RecordWork> = {}): RecordWork {
  const nothing = async () => {}
  return {
    openForm: { current: null },
    version: 0,
    busy: false,
    changed: new Map(),
    refresh: nothing,
    readAgain: nothing,
    work: (_id, job) => job(),
    many: (_ids, job) => job(),
    saves: async (_id, job) => {
      await job()
      return true
    },
    act: (_id, job) => void job(),
    run: async (job) => {
      await job()
      return true
    },
    ...changes,
  }
}
