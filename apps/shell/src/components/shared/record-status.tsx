import * as React from "react"
import { TriangleAlertIcon } from "lucide-react"
import { Popover as PopoverPrimitive } from "radix-ui"

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

/**
 * How an open record stands, as one coloured dot after its name (Tyler,
 * 31 Dec 2026: "Remove all alerts here and instead add a color dot status
 * here", then "click on the dot will reveal a tooltip ui for the status").
 *
 * - The dot has the colour the record's row has in its list. It turns orange
 *   while something needs a look: what a published record still lacks, a
 *   change waiting, a place that may be here already.
 * - A click shows the status in words, then each of those things, with its
 *   links and buttons. None of them stops the record going out.
 * - A record says such a thing with `RecordNotice`, anywhere in its body. It
 *   draws nothing there: the frame keeps it for the dot.
 */
export type RecordStatus = {
  label: string
  /** The dot's colour, a `bg-*` class: the one its list uses. */
  dot: string
}

type Notice = { id: string; children: React.ReactNode; onClick?: () => void }

function createNotices() {
  let notices: readonly Notice[] = []
  const listeners = new Set<() => void>()
  const change = (next: readonly Notice[]) => {
    notices = next
    listeners.forEach((listener) => listener())
  }
  return {
    read: () => notices,
    listen: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    put: (notice: Notice) =>
      change(notices.some((other) => other.id === notice.id) ? notices.map((other) => (other.id === notice.id ? notice : other)) : [...notices, notice]),
    take: (id: string) => change(notices.filter((other) => other.id !== id)),
  }
}

/**
 * Brings the place a notice is said in into view: the tab of Details it is in
 * (`RecordTabs`). Null where it is never out of sight.
 */
export const NoticePlaceContext = React.createContext<(() => void) | null>(null)

const NoticesContext = React.createContext<ReturnType<typeof createNotices> | null>(null)

/** Around a record and its header: gathers what its notices say for the dot. `RecordFrame` has one. */
export function RecordStatusProvider({ children }: { children: React.ReactNode }) {
  const [notices] = React.useState(createNotices)
  return <NoticesContext.Provider value={notices}>{children}</NoticesContext.Provider>
}

/**
 * Something about a record that needs a look. In a record it goes behind the
 * header's dot. In a form, such as New place, there is no dot, so it stands
 * where it is as an orange box. With `onClick` it goes to the thing it is about.
 */
export function RecordNotice({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  const notices = React.useContext(NoticesContext)
  const show = React.useContext(NoticePlaceContext)
  const id = React.useId()
  // Told afresh on every render, so the dot's words and buttons are never old ones.
  React.useLayoutEffect(() => {
    // Words alone are a button to their tab. What has a button of its own can't be one.
    const goes = show && (onClick || typeof children === "string")
    notices?.put({
      id,
      children,
      onClick: goes
        ? () => {
            show()
            // Once the tab is drawn, or a box in it can't take the keyboard.
            if (onClick) requestAnimationFrame(onClick)
          }
        : onClick,
    })
  })
  React.useLayoutEffect(() => () => notices?.take(id), [notices, id])
  if (notices) return null
  return (
    <div
      role="note"
      className="flex items-start gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-left text-sm text-amber-800 dark:text-amber-300 [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0"
    >
      <TriangleAlertIcon aria-hidden />
      <NoticeWords onClick={onClick}>{children}</NoticeWords>
    </div>
  )
}

function NoticeWords({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return onClick ? (
    <button
      type="button"
      className="min-w-0 cursor-pointer rounded-sm text-left underline underline-offset-2 outline-none wrap-anywhere focus-visible:ring-2 focus-visible:ring-ring"
      onClick={onClick}
    >
      {children}
    </button>
  ) : (
    <div className="grid min-w-0 gap-2 wrap-anywhere">{children}</div>
  )
}

const NONE: readonly Notice[] = []

/** The dot after a record's name. Nothing where a record has no status and nothing to say. */
export function RecordStatusDot({ status }: { status?: RecordStatus }) {
  const store = React.useContext(NoticesContext)
  const notices = React.useSyncExternalStore(
    store?.listen ?? (() => () => undefined),
    store?.read ?? (() => NONE),
    () => NONE
  )
  const [open, setOpen] = React.useState(false)
  if (!status && !notices.length) return null
  const name = [status ? `Status: ${status.label}` : "Status", notices.length ? "needs a look" : ""].filter(Boolean).join(", ")
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-slot="record-status"
          aria-label={name}
          // The dot is 10px, and what can be clicked is 28.
          className="relative -my-1 grid size-5 shrink-0 cursor-pointer place-items-center rounded-full outline-none after:absolute after:-inset-1 hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=open]:bg-foreground/10"
        >
          <span aria-hidden className={cn("size-2.5 rounded-full", notices.length ? "bg-amber-500" : status?.dot)} />
        </button>
      </PopoverTrigger>
      {/* Drawn as the shell's tooltip is: dark, small, with a point. */}
      <PopoverContent
        data-slot="record-status-tip"
        side="bottom"
        sideOffset={2}
        collisionPadding={8}
        aria-label={name}
        className="flex max-h-[min(24rem,var(--radix-popover-content-available-height))] w-fit max-w-72 flex-col gap-2 overflow-y-auto rounded-md bg-foreground px-3 py-2 text-xs text-background shadow-none ring-0 outline-none"
      >
        {status ? <p className="font-medium">{status.label}</p> : null}
        {notices.map(({ id, children, onClick }) => (
          <div key={id} role="note" className="border-t border-background/20 pt-2 first:border-t-0 first:pt-0">
            <NoticeWords
              onClick={
                onClick &&
                (() => {
                  setOpen(false)
                  onClick()
                })
              }
            >
              {children}
            </NoticeWords>
          </div>
        ))}
        <PopoverPrimitive.Arrow asChild>
          <span className="block size-2.5 translate-y-[calc(-50%_-_2px)] rotate-45 rounded-[2px] bg-foreground" />
        </PopoverPrimitive.Arrow>
      </PopoverContent>
    </Popover>
  )
}
