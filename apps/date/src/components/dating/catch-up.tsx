import * as React from "react"
import { Loader2Icon, ScrollTextIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { catchUpOnChat } from "@/lib/api/dating/chats"
import type { MatchDetail } from "@/lib/api/dating/dashboard"

import { useDating } from "./use-dating"

/**
 * The bar over the chat: the switch between a lead's chats, and Catch me up
 * (part 54 of "features/12"), three lines on where the chat stands, what they
 * last wanted and what is open. The AI writes them on a click, and they are
 * kept until something new is said; until then a click shows or hides them.
 */
export function CatchUp({ match, children }: { match: MatchDetail; children?: React.ReactNode }) {
  const { busy, act } = useDating()
  const [open, setOpen] = React.useState(false)
  const asking = busy === "catch-up"
  const has = match.catchUp.length > 0
  return (
    <div className="grid shrink-0 gap-2 border-b px-4 py-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {children}
        {match.messages.length ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto"
            disabled={asking}
            aria-expanded={open && has}
            onClick={() => {
              if (has) setOpen(!open)
              else if (!match.sample) void act("catch-up", () => catchUpOnChat(match.id)).then((ok) => ok && setOpen(true))
            }}
          >
            {asking ? <Loader2Icon className="animate-spin" /> : <ScrollTextIcon />}
            {open && has ? "Hide" : "Catch me up"}
          </Button>
        ) : null}
      </div>
      {open && has ? (
        <ul className="grid list-disc gap-1 pb-1 pl-4 text-sm leading-relaxed">
          {match.catchUp.map((line) => (
            <li key={line} className="wrap-anywhere">
              {line}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
