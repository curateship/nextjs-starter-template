import * as React from "react"

import type { NewsletterEditorChoices, TemplateView } from "@/lib/api/newsletters/templates"
import type { PlaceChange } from "@/lib/api/newsletters/newsletters"
import type { AiAnswer, PlaceChoice } from "@/lib/api/newsletters/open-draft"
import type { PlaceBlock } from "@/lib/newsletters/block-types"

/**
 * What a Newsletters block knows about the email it is open in (task
 * newsletters/01, Parts 24, 47 to 52). The open draft or template hands it down,
 * so the block's drawing and its settings box both read it, and none of it is
 * stored in the email.
 */
type EditorBase = {
  /** What the site offers today. Null while it is read. */
  choices: NewsletterEditorChoices | null
  /** What the AI writes with a block's prompt as it is typed now (Part 44). */
  tryPrompt: (blockId: string) => Promise<AiAnswer<string[]>>
}

export type DraftEditor = EditorBase & {
  kind: "draft"
  /** The names of the records in the email. A banned word inside one is let through. */
  realNames: readonly string[]
  /** What changed on the site since the draft was written, by the place's key. */
  changes: ReadonlyMap<string, PlaceChange>
  /** What is being done to a block right now, by the block's id: "Filling it…". */
  busy: ReadonlyMap<string, string>
  fillAgain: (blockId: string) => Promise<boolean>
  writeAgain: (blockId: string, note: string) => Promise<boolean>
  /** Puts a record in a block, in place of `instead` or at the end. */
  putPlace: (blockId: string, recordId: string, instead?: string) => Promise<boolean>
  removePlace: (key: string) => void
  search: (block: PlaceBlock, words: string) => Promise<PlaceChoice[]>
}

export type TemplateEditor = EditorBase & {
  kind: "template"
  /** What a draft written today would hold. Null until the first answer. */
  view: TemplateView | null
  /** Why the last reading of it failed, or null. */
  viewError: string | null
  readView: () => void
}

type NewsletterEditor = DraftEditor | TemplateEditor

export const NewsletterEditorContext = React.createContext<NewsletterEditor | null>(null)

export const useNewsletterEditor = () => React.useContext(NewsletterEditorContext)
