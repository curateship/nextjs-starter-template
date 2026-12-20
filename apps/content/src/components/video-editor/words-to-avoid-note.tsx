import { TriangleAlertIcon } from "lucide-react"

import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { useWordsFound } from "@/components/video-editor/use-words-to-avoid"
import { wordsFoundLine } from "@/lib/video/words-to-avoid"

/**
 * Names the words to avoid in what is being typed, under its box
 * (`workspace/docs/words-to-avoid.md`). Nothing shows when there are none.
 * Made of spans, as a window's description is a paragraph.
 */
export function WordsToAvoidNote({ text }: { text: string }) {
  const found = useWordsFound(text)
  if (!found.length) return null
  return (
    <span role="status" className="flex items-start gap-1.5 text-sm text-foreground">
      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
      <span className="min-w-0 break-words">{wordsFoundLine(found)}</span>
    </span>
  )
}

/** The same note hung under a box in a header one line tall, which has no room of its own for it. */
export function WordsToAvoidUnder({ text, children }: { text: string; children: React.ReactNode }) {
  const found = useWordsFound(text)
  return (
    <Popover open={found.length > 0}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-auto max-w-72 p-2"
        // The cursor stays in the box being typed in.
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <WordsToAvoidNote text={text} />
      </PopoverContent>
    </Popover>
  )
}
