import type * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type NoticeAction = { label: string; icon?: React.ReactNode; busy?: boolean; destructive?: boolean; onClick: () => void }

/** What the header's dot can lead to. Each is the card that answers it. */
export type AnswerCard = "flag" | "stranger" | "unreachable" | "seen" | "draft-failed" | "stopped" | "missing-button"

/** Goes to the card that answers what the header's dot says, and puts the keyboard on its first box or button. */
export function goToAnswer(card: AnswerCard) {
  const found = document.querySelector<HTMLElement>(`[data-answers="${card}"]`)
  found?.scrollIntoView({ block: "center" })
  found?.querySelector<HTMLElement>("textarea, input, button")?.focus({ preventScroll: true })
}

/**
 * Every card in an open lead that says something about them or asks the member
 * something (part 3 of "Polish/01"): what it is, what they wrote, what it
 * means, then its buttons.
 */
export function LeadCard({
  title,
  line,
  words,
  actions = [],
  warns = false,
  answers,
  children,
}: {
  title?: string
  /** What they wrote, in their words. */
  line?: string
  words?: React.ReactNode
  actions?: NoticeAction[]
  /** Something may be wrong with who this is. */
  warns?: boolean
  /** What of the header's dot this card answers. */
  answers?: AnswerCard
  children?: React.ReactNode
}) {
  return (
    <div data-answers={answers} className={cn("grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 rounded-lg border bg-background px-3 py-3 text-sm", warns && "border-amber-500/50")}>
      {title ? <p className="font-medium">{title}</p> : null}
      {line ? <p className="wrap-anywhere">&ldquo;{line}&rdquo;</p> : null}
      {words ? <p className="leading-relaxed wrap-anywhere text-muted-foreground">{words}</p> : null}
      {children}
      {actions.length ? (
        <div className="flex flex-wrap gap-2">
          <NoticeButtons actions={actions} />
        </div>
      ) : null}
    </div>
  )
}

/** The buttons of a card, each busy by itself. */
export function NoticeButtons({ actions }: { actions: NoticeAction[] }) {
  return actions.map(({ label, icon, busy = false, destructive = false, onClick }) => (
    <Button key={label} type="button" variant={destructive ? "destructive" : "outline"} size="sm" disabled={busy} onClick={onClick}>
      {busy ? <Loader2Icon className="animate-spin" /> : icon}
      {label}
    </Button>
  ))
}
