import * as React from "react"
import { useRouter } from "@tanstack/react-router"

import { SLOT_LABELS, SLOTS } from "@/components/fitness/photos/measurements"
import { changePhotoSession, uploadPhoto, type PhotoSession, type PhotoSlot } from "@/lib/api/fitness/photos"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { reportFitnessError } from "@/lib/fitness/report-error"
import { showErrorToast } from "@/lib/toast/error-toast"

const boxOf = (session: PhotoSession, slot: PhotoSlot) => `${session.id}:${slot}`

/**
 * Putting photos on a day: one in a place of its own, or up to three at once,
 * which fill its empty places in the order front, side, back. Each is sent by
 * itself, so one that fails leaves the others in (Tyler, 1 Jan 2027, pick 54).
 *
 * The picker is a plain file input on purpose, not the shell's
 * `image-upload.tsx`: that one saves into the public media library, and these
 * photos must never get a public address. `input` is drawn once beside the list.
 */
export function usePhotoFiles() {
  const router = useRouter()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const target = React.useRef<{ session: PhotoSession; slot?: PhotoSlot } | null>(null)
  const [busy, setBusy] = React.useState<ReadonlySet<string>>(new Set())

  async function work(boxes: string[], send: () => Promise<unknown>) {
    setBusy((was) => new Set([...was, ...boxes]))
    try {
      await send()
      await router.invalidate()
    } catch (error) {
      reportFitnessError(error)
    } finally {
      setBusy((was) => new Set([...was].filter((box) => !boxes.includes(box))))
    }
  }

  function put(session: PhotoSession, files: File[], slot?: PhotoSlot) {
    if (files.length === 0) return
    // Several dropped on one place are for the whole day.
    const places = slot && files.length === 1 ? [slot] : SLOTS.filter((entry) => !session.photos[entry])
    if (places.length === 0) return showErrorToast("This day has its three photos. Replace one from its ⋮.")
    const sent = files.slice(0, places.length)
    return work(
      sent.map((_, index) => boxOf(session, places[index])),
      async () => {
        const answers = await Promise.allSettled(sent.map((file, index) => uploadPhoto(session.id, places[index], file)))
        const wrong = answers.flatMap((answer, index) =>
          answer.status === "rejected" ? `${SLOT_LABELS[places[index]]}: ${getFitnessErrorMessage(answer.reason)}` : []
        )
        const left = files.length - sent.length
        if (left) wrong.push(`A day holds three photos, so ${left} ${left === 1 ? "was" : "were"} left out.`)
        if (wrong.length) showErrorToast(wrong.join(" "))
      }
    )
  }

  return {
    isBusy: (session: PhotoSession, slot: PhotoSlot) => busy.has(boxOf(session, slot)),
    put,
    /** Opens the camera or the photo library. With no place named it takes several. */
    pick: (session: PhotoSession, slot?: PhotoSlot) => {
      const input = inputRef.current
      if (!input) return
      target.current = { session, slot }
      input.multiple = !slot
      input.value = ""
      input.click()
    },
    swap: (session: PhotoSession, slot: PhotoSlot, to: PhotoSlot) =>
      void work([boxOf(session, slot), boxOf(session, to)], () => changePhotoSession({ action: "swapPhotos", sessionId: session.id, slot, to })),
    input: (
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose photos"
        onChange={(event) => {
          if (target.current) void put(target.current.session, [...(event.target.files ?? [])], target.current.slot)
        }}
      />
    ),
  }
}

export type PhotoFiles = ReturnType<typeof usePhotoFiles>

/** A day's card or line taking dropped photos. `over` is true while some are held over it. */
export function usePhotoDrop(onFiles: ((files: File[]) => void) | null) {
  const [over, setOver] = React.useState(false)
  const holdsFiles = (event: React.DragEvent) => event.dataTransfer.types.includes("Files")
  return {
    over,
    drop: onFiles
      ? {
          onDragOver: (event: React.DragEvent) => {
            if (!holdsFiles(event)) return
            event.preventDefault()
            setOver(true)
          },
          onDragLeave: (event: React.DragEvent) => {
            // Moving over what is inside it is not leaving it.
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
          },
          onDrop: (event: React.DragEvent) => {
            if (!holdsFiles(event)) return
            event.preventDefault()
            // A place inside the day takes its own, so the day doesn't take it as well.
            event.stopPropagation()
            setOver(false)
            onFiles([...event.dataTransfer.files])
          },
        }
      : {},
  }
}
