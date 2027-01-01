import * as React from "react"

import { useEmailDraft, type EmailEditableFields } from "@/components/crm/email-page"
import { getBroadcast, updateBroadcast, type BroadcastDetail } from "@/lib/api/email/broadcasts"

const POLL_MS = 5000
const SLEEPING_POLL_MS = 30_000
const EDITABLE_STATUSES = new Set(["draft", "scheduled", "paused"])

function fieldsOf(detail: BroadcastDetail): EmailEditableFields {
  return {
    subject: detail.subject,
    preheader: detail.preheader,
    fromName: detail.fromName ?? "",
    blocks: detail.blocks,
  }
}

/**
 * One open broadcast: its words and blocks saving themselves as they are
 * typed, and its numbers read again while it goes out. The CRM's right panel
 * uses it, and so does an app that keeps emails of its own.
 */
export function useOpenBroadcast(initial: BroadcastDetail, onListChanged: () => void) {
  const [broadcast, setBroadcast] = React.useState(initial)
  const [incoming, setIncoming] = React.useState(() => fieldsOf(initial))
  const [version, setVersion] = React.useState(0)
  const editable = EDITABLE_STATUSES.has(broadcast.status)

  const listChangedRef = React.useRef(onListChanged)
  React.useEffect(() => {
    listChangedRef.current = onListChanged
  })

  // The subject is the list's name for it, so a new one reads the list again.
  const savedSubject = React.useRef(initial.subject)
  const save = React.useCallback(
    async (next: EmailEditableFields) => {
      const saved = await updateBroadcast({
        broadcastId: initial.id,
        subject: next.subject,
        preheader: next.preheader,
        fromName: next.fromName.trim() || null,
        blocks: next.blocks,
      })
      setBroadcast(saved)
      if (saved.subject !== savedSubject.current) {
        savedSubject.current = saved.subject
        listChangedRef.current()
      }
    },
    [initial.id]
  )
  const { fields, change, saveNow } = useEmailDraft({ incoming, version, onSave: save })

  /** Takes the server's copy as the truth, boxes and all. */
  const adopt = React.useCallback((next: BroadcastDetail) => {
    savedSubject.current = next.subject
    setBroadcast(next)
    setIncoming(fieldsOf(next))
    setVersion((current) => current + 1)
    listChangedRef.current()
  }, [])

  // A send in progress moves on its own, so its numbers are read again while
  // it runs: every 5 seconds, or every 30 while it sleeps between batches.
  const nextBatchAt = broadcast.next_batch_at
  React.useEffect(() => {
    if (broadcast.status !== "sending" && broadcast.status !== "scheduled") return
    const sleeping = nextBatchAt !== null && new Date(nextBatchAt).getTime() - Date.now() > 60_000
    const timer = setInterval(
      () => {
        getBroadcast(broadcast.id)
          .then((read) => {
            if (EDITABLE_STATUSES.has(read.status)) setBroadcast(read)
            else adopt(read)
          })
          .catch(() => undefined)
      },
      sleeping ? SLEEPING_POLL_MS : POLL_MS
    )
    return () => clearInterval(timer)
  }, [adopt, broadcast.id, broadcast.status, nextBatchAt])

  return { broadcast, fields, change, saveNow, adopt, editable }
}
