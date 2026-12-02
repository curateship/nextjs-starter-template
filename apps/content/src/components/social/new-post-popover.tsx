import * as React from "react"
import { PlusIcon } from "lucide-react"
import { Popover as PopoverPrimitive } from "radix-ui"

import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"

/**
 * Whether a press outside the popover landed in something its form opened,
 * such as the media library window, a dropdown's list or a toast: those keep
 * the popover open, as boxes opened from inside a menu do (Ui-standards).
 */
function openedFromInside(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest('[role="dialog"], [role="alertdialog"], [data-radix-popper-content-wrapper], [data-sonner-toaster]'))
}

/**
 * Promote's New post: the header's + opening the network's form in a popover
 * (Tyler, 2 Dec 2026: "The promote tab new posts button should open up a
 * popover on click to add"), where the right panel held it before. The form
 * stays mounted while the popover is shut, so what was typed is still there
 * when it opens again, until the page is left. It is as wide as a side panel
 * at most and scrolls inside, so YouTube's long form fits any screen.
 */
export function NewPostPopover({
  open,
  onOpenChange,
  label = "New post",
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  label?: string
  children: React.ReactNode
}) {
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const contentRef = React.useRef<HTMLDivElement>(null)
  const wasOpen = React.useRef(open)
  // The content is mounted from the start, so Radix's focus on opening never runs: opening puts the cursor
  // in the form's first typing field (its first button when it has none), and shutting hands focus back to
  // the + when it was inside.
  React.useEffect(() => {
    const content = contentRef.current
    if (!content) return
    if (open) {
      const frame = requestAnimationFrame(() => {
        if (content.contains(document.activeElement)) return
        const first =
          content.querySelector<HTMLElement>("input:not([type=hidden]):not([type=file]):not([disabled]), textarea:not([disabled])") ??
          content.querySelector<HTMLElement>("button:not([disabled])")
        first?.focus()
      })
      return () => cancelAnimationFrame(frame)
    }
    // Only on the change from open to shut, never on the page's first draw.
    if (wasOpen.current && (content.contains(document.activeElement) || document.activeElement === document.body)) triggerRef.current?.focus()
  }, [open])
  React.useEffect(() => {
    wasOpen.current = open
  }, [open])

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <PopoverPrimitive.Trigger asChild>
        <DashboardToolbarButton ref={triggerRef} type="button" aria-label={label}>
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">{label}</span>
        </DashboardToolbarButton>
      </PopoverPrimitive.Trigger>
      {/* forceMount on both, with the closed popover hidden: the shared PopoverContent unmounts its form on close. */}
      <PopoverPrimitive.Portal forceMount>
        <PopoverPrimitive.Content
          ref={contentRef}
          forceMount
          data-slot="popover-content"
          align="end"
          sideOffset={4}
          collisionPadding={8}
          aria-label={label}
          onInteractOutside={(event) => {
            if (openedFromInside(event.target)) event.preventDefault()
          }}
          className={cn(
            "z-50 flex w-[min(22rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-lg bg-popover p-0 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden",
            !open && "hidden"
          )}
        >
          <ScrollArea viewportClassName="max-h-[min(70vh,42rem)]">{children}</ScrollArea>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}

/**
 * The foot of a long New post form, held at the popover's bottom while the
 * form scrolls under it (Tyler, 2 Dec 2026: "The upload button should have a
 * sticky footer"). It reaches the edges of the form's 16px padding and
 * restores it inside, with no line above it (Tyler, 2 Dec 2026: "remove the
 * dividder in the footer").
 */
export function NewPostFooter({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-0 z-10 -mx-4 -mb-4 grid gap-2 bg-popover px-4 py-3">{children}</div>
}
