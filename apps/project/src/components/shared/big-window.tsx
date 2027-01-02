import * as React from "react"

import { RecordStatusDot, RecordStatusProvider, type RecordStatus } from "@/components/shared/record-status"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { cn } from "@/lib/utils"

/**
 * The big window: one record with the room a side panel hasn't got. Directory
 * writes a post in it, and Trade shows a list of trades beside the picked one's
 * chart.
 *
 * - **Header:** a picture or icon, the name with its status dot, a line under
 *   it, and `headerEnd` before the ×.
 * - **Body:** what `children` draw, which scrolls itself, with a column on
 *   either side. In a narrow window both columns leave the middle alone. With
 *   `narrowShows` the left column is as needed as the middle, so it stays
 *   longer, and a narrow window shows the one of the two that is named.
 * - **Shutting it** gives the keyboard back to what opened it.
 *
 * A dashboard opens one only where Tyler asked for it
 * (`docs/shell/three-panel-pieces.md`).
 */
export function BigWindow({
  open,
  onOpenChange,
  onGone,
  icon,
  title,
  status,
  notices,
  line,
  headerEnd,
  left,
  right,
  narrowShows,
  footer,
  questions,
  onOpenAutoFocus,
  onEscapeKeyDown,
  onKeyDown,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** It has left the page, its closing fade included. */
  onGone?: () => void
  icon?: React.ReactNode
  title: string
  status?: RecordStatus
  /** `RecordNotice`s, which the dot after the title says. */
  notices?: React.ReactNode
  /** The quiet line under the title. */
  line: React.ReactNode
  headerEnd?: React.ReactNode
  left?: { label: string; content: React.ReactNode }
  /** Cards, in a side panel's own spacing. */
  right?: { label: string; content: React.ReactNode }
  narrowShows?: "left" | "middle"
  footer?: React.ReactNode
  /** What asks something, which has to be inside the window to be clicked. */
  questions?: React.ReactNode
  onOpenAutoFocus?: (event: Event) => void
  onEscapeKeyDown?: (event: KeyboardEvent) => void
  onKeyDown?: (event: React.KeyboardEvent<HTMLDivElement>) => void
  children: React.ReactNode
}) {
  // Read as it opens: `DialogContent` remembers what had the keyboard when it
  // was first drawn, which for a window that waits on the page is long before.
  const opener = React.useRef<Element | null>(null)
  React.useLayoutEffect(() => {
    if (open) opener.current = document.activeElement
  }, [open])
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        variant="admin"
        className="@container h-[calc(100vh-3rem)] data-[variant=admin]:max-h-[calc(100vh-3rem)] data-[variant=admin]:sm:max-w-[min(90rem,calc(100vw-3rem))]"
        onOpenAutoFocus={onOpenAutoFocus}
        onEscapeKeyDown={onEscapeKeyDown}
        onKeyDown={onKeyDown}
        onCloseAutoFocus={(event) => {
          const back = opener.current
          if (!(back instanceof HTMLElement) || back === document.body || !back.isConnected) return
          event.preventDefault()
          back.focus()
        }}
      >
        {onGone ? <WhenGone onGone={onGone} /> : null}
        <header className="flex shrink-0 items-center gap-2 border-b py-3.5 pr-14 pl-5">
          {icon}
          <div className="grid min-w-0 flex-1 leading-tight">
            <RecordStatusProvider>
              <span className="flex min-w-0 items-center gap-1">
                <DialogTitle className="truncate text-base">{title}</DialogTitle>
                <RecordStatusDot status={status} />
              </span>
              {notices}
            </RecordStatusProvider>
            <DialogDescription className="truncate text-xs">{line}</DialogDescription>
          </div>
          {headerEnd}
        </header>
        <div className="flex min-h-0 flex-1">
          {left ? (
            <aside
              aria-label={left.label}
              className={cn(
                "min-w-0 flex-col",
                narrowShows
                  ? "w-full @3xl:flex @3xl:w-80 @3xl:shrink-0 @3xl:border-r"
                  : "w-64 shrink-0 border-r @5xl:flex",
                narrowShows === "left" ? "flex" : "hidden"
              )}
            >
              {left.content}
            </aside>
          ) : null}
          <div
            className={cn("min-h-0 min-w-0 flex-1 flex-col", narrowShows === "left" ? "hidden @3xl:flex" : "flex")}
          >
            {children}
          </div>
          {right ? (
            <aside className="hidden w-80 shrink-0 border-l @3xl:block" aria-label={right.label}>
              <ScrollArea className="h-full">
                <div data-side-panel-body="" className={cn("grid grid-cols-[minmax(0,1fr)] content-start", PANEL_GUTTER)}>
                  {right.content}
                </div>
              </ScrollArea>
            </aside>
          ) : null}
        </div>
        {footer ? (
          <footer className="flex shrink-0 justify-end border-t bg-muted/50 px-5 py-3">
            <div className="w-full max-w-md">{footer}</div>
          </footer>
        ) : null}
        {questions}
      </DialogContent>
    </Dialog>
  )
}

function WhenGone({ onGone }: { onGone: () => void }) {
  const latest = React.useRef(onGone)
  React.useLayoutEffect(() => {
    latest.current = onGone
  })
  React.useEffect(() => () => latest.current(), [])
  return null
}
