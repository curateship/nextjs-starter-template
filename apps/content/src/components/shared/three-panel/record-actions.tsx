import * as React from "react"
import { arrayMove } from "@dnd-kit/sortable"
import { ArrowDownIcon, ArrowUpIcon, CopyIcon, ExternalLinkIcon, EyeIcon, EyeOffIcon, Trash2Icon } from "lucide-react"

import { ActionQuestion } from "@/components/shared/action-question"
import type { RecordAction } from "@/components/shared/record-footer"
import type { BulkChange } from "@/lib/bulk-change"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/** What is said when something typed can't be saved and the work can't go on without it. */
export const NOT_SAVED_YET = "Your last changes are not saved yet. Fix what is in red first."

/** The open record's fields, for work done to it from its row. */
type OpenForm = { id: string; flush: () => Promise<boolean> }

/**
 * The work done to a record of a list, from its footer or its row. What is
 * typed in the open record is saved first, and the list and the record are
 * read again after.
 */
export function useRecordWork({ describeError, refresh }: { describeError: (error: unknown) => string; refresh: () => Promise<unknown> }) {
  const openForm = React.useRef<OpenForm | null>(null)
  /** Goes up when the open record has to be read again. */
  const [version, setVersion] = React.useState(0)
  const [run, busy] = useAsyncAction(describeError)
  const readAgain = async (ids: readonly string[]) => {
    const about = openForm.current && ids.includes(openForm.current.id)
    await refresh()
    if (about) setVersion((count) => count + 1)
  }
  const work = async <T,>(id: string, job: () => Promise<T>): Promise<T> => {
    if (openForm.current?.id === id && !(await openForm.current.flush())) throw new Error(NOT_SAVED_YET)
    const answer = await job()
    await readAgain([id])
    return answer
  }
  /** The same for many at once. What the server did is the caller's to say (`useRecordsList`). */
  const many = async <T,>(ids: readonly string[], job: () => Promise<T>): Promise<T> => {
    const form = openForm.current
    if (form && ids.includes(form.id) && !(await form.flush())) throw new Error(NOT_SAVED_YET)
    return job()
  }
  return {
    /** Handed to the open record, for `useOpenForm`. */
    openForm,
    version,
    busy,
    refresh,
    readAgain,
    work,
    many,
    /** The same from a table's cell, which waits to hear that it is saved. */
    saves: (id: string, job: () => Promise<unknown>) => run(() => work(id, job)),
    /** The same, with a refusal said in a toast. */
    act: (id: string, job: () => Promise<unknown>) => void run(() => work(id, job)),
    run,
  }
}

export type RecordWork = ReturnType<typeof useRecordWork>

/** One record, changed by the call that changes many. A refusal is thrown, with its reason. */
export async function changeOne(change: Promise<BulkChange>) {
  const [refusal] = (await change).kept
  if (refusal) throw new Error(`It could not be changed: ${refusal.reason}.`)
}

/** The open record says how to save what is typed in it. */
export function useOpenForm(openFormRef: RecordWork["openForm"], id: string, flush: () => Promise<boolean>) {
  React.useEffect(() => {
    const mine = { id, flush }
    openFormRef.current = mine
    return () => {
      if (openFormRef.current === mine) openFormRef.current = null
    }
  }, [openFormRef, id, flush])
}

/** The row that opens once these are gone: the one below, then the one above. */
export function rowAfter(ids: readonly string[], openId: string | undefined, gone: readonly string[]) {
  if (!openId || !gone.includes(openId)) return openId
  const at = ids.indexOf(openId)
  const stays = (id: string) => !gone.includes(id)
  return ids.slice(at + 1).find(stays) ?? ids.slice(0, Math.max(0, at)).reverse().find(stays)
}

/** Opens the record's public page in a new tab. A draft has none, so it says so, or shows how it will look. */
export function pageAction({
  word,
  path,
  published,
  preview,
  flush,
}: {
  word: string
  path: string
  published: boolean
  /** Where a draft can be seen as visitors will see it. */
  preview?: string
  /** The words typed a moment ago are saved before the new tab asks for them. */
  flush?: () => Promise<boolean>
}): RecordAction {
  const draft = !published && preview
  return {
    tick: "page",
    label: draft ? "See it as a page" : "Open its page",
    short: "Page",
    icon: ExternalLinkIcon,
    act: () => {
      if (!published && !preview) {
        showErrorToast(`A draft has no public page. Publish the ${word} and this opens it.`)
        return
      }
      void flush?.()
      window.open(draft ? preview : path, "_blank", "noopener")
    },
  }
}

export const publishAction = (published: boolean, act: () => void): RecordAction => ({
  tick: "publish",
  label: published ? "Unpublish" : "Publish",
  icon: published ? EyeOffIcon : EyeIcon,
  primary: true,
  act,
})

export const duplicateAction = (act: () => void): RecordAction => ({ tick: "copy", label: "Duplicate", short: "Copy", icon: CopyIcon, act })

/** Move up and Move down, for a list whose order is saved. The first has no way up and the last none down. */
export function moveActions(order: readonly string[], id: string, onOrder: (order: string[]) => unknown): RecordAction[] {
  const at = order.indexOf(id)
  const move = (to: number) => () => void onOrder(arrayMove([...order], at, to))
  return [
    ...(at > 0 ? [{ tick: "up", label: "Move up", icon: ArrowUpIcon, act: move(at - 1) }] : []),
    ...(at >= 0 && at < order.length - 1 ? [{ tick: "down", label: "Move down", icon: ArrowDownIcon, act: move(at + 1) }] : []),
  ]
}

/** What a question says: the words, or how to read them, such as how many applications go with a job. */
export type QuestionWords = string | (() => Promise<string>)

/** Reads the words before the question opens. If they can't be read, nothing is asked. */
export function readWords(words: QuestionWords, describeError: (error: unknown) => string) {
  if (typeof words === "string") return { words: () => words }
  let read = ""
  return {
    words: () => read,
    before: async () => {
      try {
        read = await words()
        return true
      } catch (error) {
        showErrorToast(describeError(error))
        return false
      }
    },
  }
}

/** Delete, asked where it was clicked, naming the record. `label` is for a list somebody is taken off: "Remove from the list". */
export const deleteAction = ({
  label = "Delete",
  confirmLabel = label,
  title,
  description,
  describeError,
  work,
}: {
  label?: string
  confirmLabel?: string
  title: string
  description: QuestionWords
  describeError: (error: unknown) => string
  work: () => Promise<unknown>
}): RecordAction => {
  const { words, before } = readWords(description, describeError)
  return {
    tick: "delete",
    label,
    icon: Trash2Icon,
    destructive: true,
    before,
    view: (dropdown) => (
      <ActionQuestion {...dropdown} title={title} description={words()} confirmLabel={confirmLabel} destructive describeError={describeError} work={work} />
    ),
  }
}
