import { XIcon } from "lucide-react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { KeptWords } from "@/lib/travel/typed-times"

type Word = { key: keyof KeptWords; text: string }

/** The words of a name that filled the boxes under it, each a click away from going back in the name (Travel features 9, part 38). */
export function UsedWords({ words, onKeep }: { words: readonly (Word | null)[]; onKeep: (key: keyof KeptWords) => void }) {
  const used = words.filter((word) => word !== null)
  if (!used.length) return null
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      <span>Left out of the name:</span>
      {used.map(({ key, text }) => (
        <Tooltip key={key}>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`Keep ${text} in the name`}
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md bg-muted px-1.5 text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              onClick={() => onKeep(key)}
            >
              {text}
              <XIcon className="size-3" aria-hidden />
            </button>
          </TooltipTrigger>
          <TooltipContent>Keep it in the name</TooltipContent>
        </Tooltip>
      ))}
    </div>
  )
}

/** The place of his that the new activity is a copy of, a click away from being only the name (Travel features 11, part 6). */
export function UsedPlace({ name, onDrop }: { name: string; onDrop: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      <span>From your Places:</span>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={`Leave out what ${name} has in Places`}
            className="inline-flex h-6 min-w-0 cursor-pointer items-center gap-1 rounded-md bg-muted px-1.5 text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            onClick={onDrop}
          >
            <span className="truncate">{name}</span>
            <XIcon className="size-3 shrink-0" aria-hidden />
          </button>
        </TooltipTrigger>
        <TooltipContent>Leave out its address, links and notes</TooltipContent>
      </Tooltip>
    </div>
  )
}
