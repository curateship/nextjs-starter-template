import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"

export type NoticeAction = { label: string; busy?: boolean; destructive?: boolean; onClick: () => void }

/** A line in the chat about its state, with the buttons that change it. */
export function Notice({ words, actions = [] }: { words: React.ReactNode; actions?: NoticeAction[] }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 rounded-md border bg-background px-3 py-2 text-center text-sm text-muted-foreground">
      <span className="min-w-0 wrap-anywhere">{words}</span>
      <NoticeButtons actions={actions} />
    </div>
  )
}

/** The buttons of a line or a question, each busy by itself. */
export function NoticeButtons({ actions }: { actions: NoticeAction[] }) {
  return actions.map(({ label, busy = false, destructive = false, onClick }) => (
    <Button key={label} type="button" variant={destructive ? "destructive" : "outline"} size="sm" disabled={busy} onClick={onClick}>
      {busy ? <Loader2Icon className="animate-spin" /> : null}
      {label}
    </Button>
  ))
}
