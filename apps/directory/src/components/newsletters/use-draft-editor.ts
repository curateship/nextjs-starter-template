import * as React from "react"

import type { EmailEditableFields } from "@/components/crm/email-page"
import type { DraftEditor } from "@/components/newsletters/newsletter-editor"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import type { PlaceChange } from "@/lib/api/newsletters/newsletters"
import { fillBlockAgain, loadPlaceToAdd, markAiWordsKept, searchNewsletterPlaces, tryNewsletterPrompt, writeBlockAgain, writeNewsletterWithAi } from "@/lib/api/newsletters/open-draft"
import type { NewsletterEditorChoices } from "@/lib/api/newsletters/templates"
import type { AppEmailBlockContent, BroadcastBlock } from "@/lib/broadcasts/blocks"
import { asContent, isNewsletterBlock, isPlaceBlock, placesIn, readPlacesContent, withFilling, withWritten } from "@/lib/newsletters/block-types"
import { realNamesIn, withoutPlace } from "@/lib/newsletters/check"
import { showErrorToast } from "@/lib/toast/error-toast"

type Change = (update: (current: EmailEditableFields) => EmailEditableFields) => void

/** Puts an answer in its block beside whatever was set there while it was on its way. */
const withAnswer = (blocks: BroadcastBlock[], blockId: string, answer: AppEmailBlockContent, merge: typeof withFilling) =>
  blocks.map((block): BroadcastBlock =>
    block.id === blockId && block.kind === "app" && isNewsletterBlock(block.appKind) ? { ...block, content: merge(block.appKind, block.content, answer) } : block
  )

/**
 * The buttons of an open draft (task newsletters/01, Parts 34 and 48 to 50).
 * Each answer goes into the editor and is saved as typing is. The server hears
 * the draft as it is on screen, so nothing typed a moment ago is lost.
 */
export function useDraftEditor({
  draftId,
  blocks,
  change,
  choices,
  changes,
  locked,
  saveNow,
  onSpent,
}: {
  draftId: string
  blocks: BroadcastBlock[]
  change: Change
  choices: NewsletterEditorChoices | null
  changes: PlaceChange[]
  /** Why nothing may be written or filled in it now, or null in a draft. */
  locked: string | null
  /** Saves the draft as it is on screen. False when it could not. */
  saveNow: () => Promise<boolean>
  /** The AI was asked, so what the draft cost has gone up. */
  onSpent: () => void
}) {
  const [busy, setBusy] = React.useState<ReadonlyMap<string, string>>(new Map())
  const [writing, setWriting] = React.useState(false)
  const latest = React.useRef({ blocks, change, locked, onSpent })
  React.useLayoutEffect(() => {
    latest.current = { blocks, change, locked, onSpent }
  })
  // An answer for a draft that was left meanwhile is dropped: it could land on newer words.
  const open = React.useRef(true)
  React.useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  const actions = React.useMemo(() => {
    const changeBlocks = (update: (blocks: BroadcastBlock[]) => BroadcastBlock[]) => {
      if (open.current) latest.current.change((current) => ({ ...current, blocks: update(current.blocks) }))
    }
    const under = new Set<string>()
    /** One thing at a time for each block. False when it did not work, which has been said. */
    const work = async (blockId: string, doing: string, ask: () => Promise<{ problem: string | null; spent: boolean }>): Promise<boolean> => {
      if (under.has(blockId)) return false
      if (latest.current.locked) {
        showErrorToast(latest.current.locked)
        return false
      }
      under.add(blockId)
      setBusy((current) => new Map(current).set(blockId, doing))
      try {
        const { problem, spent } = await ask()
        if (spent) latest.current.onSpent()
        if (problem) showErrorToast(problem)
        return true
      } catch (error) {
        showErrorToast(getNewsletterErrorMessage(error))
        return false
      } finally {
        under.delete(blockId)
        setBusy((current) => {
          const next = new Map(current)
          next.delete(blockId)
          return next
        })
      }
    }
    const now = () => ({ broadcastId: draftId, blocks: latest.current.blocks })
    const ownWords = (problem: string | null) => problem && `${problem} The site's own words were used.`

    return {
      fillAgain: (blockId: string) =>
        work(blockId, "Filling it…", async () => {
          const { content, problem } = await fillBlockAgain({ ...now(), blockId })
          changeBlocks((all) => withAnswer(all, blockId, content, withFilling))
          return { problem: ownWords(problem), spent: true }
        }),
      writeAgain: (blockId: string, note: string) =>
        work(blockId, "Writing it…", async () => {
          const answer = await writeBlockAgain({ ...now(), blockId, note })
          if (answer.problem === null) changeBlocks((all) => withAnswer(all, blockId, answer.value, withWritten))
          return { problem: answer.problem, spent: true }
        }),
      putPlace: (blockId: string, recordId: string, instead?: string) =>
        work(blockId, instead ? "Swapping it…" : "Adding it…", async () => {
          const { place, problem } = await loadPlaceToAdd({ ...now(), blockId, recordId })
          changeBlocks((all) => {
            const put = all.map((block): BroadcastBlock => {
              if (block.id !== blockId || block.kind !== "app" || !isPlaceBlock(block.appKind)) return block
              const content = readPlacesContent(block.appKind, block.content)
              // The old one can have been removed meanwhile. The new one is paid for, so it goes at the end.
              const places = content.places.some((each) => each.key === instead) ? content.places.map((each) => (each.key === instead ? place : each)) : [...content.places, place]
              return { ...block, content: asContent({ ...content, places, changed: true }) }
            })
            // A highlight in the Intro that led to the old place goes with it.
            return instead ? withoutPlace(put, instead) : put
          })
          return { problem: ownWords(problem), spent: true }
        }),
      removePlace: (key: string) => changeBlocks((all) => withoutPlace(all, key)),
      search: (block: Parameters<DraftEditor["search"]>[0], words: string) =>
        searchNewsletterPlaces(
          block,
          words,
          placesIn(latest.current.blocks).flatMap(({ place }) => (place.same.length ? place.same : [place.key]))
        ),
      tryPrompt: (blockId: string) => tryNewsletterPrompt({ blocks: latest.current.blocks, blockId }).finally(() => latest.current.onSpent()),
      changeBlocks,
    }
  }, [draftId])

  /** Everything the AI couldn't write at the time (Part 34). */
  const writeWithAi = async (fields: EmailEditableFields) => {
    if (writing) return
    if (locked) return showErrorToast(locked)
    setWriting(true)
    try {
      const { problem, value } = await writeNewsletterWithAi({ broadcastId: draftId, blocks: fields.blocks, subject: fields.subject, preheader: fields.preheader })
      if (problem !== null) return showErrorToast(problem)
      // A draft that was left keeps the offer, because these words are in it nowhere.
      if (!open.current) return
      latest.current.change((current) => ({ ...current, ...value }))
      if (await saveNow()) await markAiWordsKept(draftId)
      latest.current.onSpent()
    } catch (error) {
      showErrorToast(getNewsletterErrorMessage(error))
    } finally {
      setWriting(false)
    }
  }

  const realNames = React.useMemo(() => realNamesIn(blocks), [blocks])
  const changesByKey = React.useMemo(() => new Map(changes.map((each) => [each.key, each])), [changes])
  const { changeBlocks, ...buttons } = actions
  const editor: DraftEditor = React.useMemo(
    () => ({ kind: "draft", choices, realNames, changes: changesByKey, busy, ...buttons }),
    // `buttons` are the same functions for as long as the draft is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [choices, realNames, changesByKey, busy, actions]
  )
  return { editor, changeBlocks, writeWithAi, writing }
}
