import * as React from "react"
import { InfoIcon } from "lucide-react"
import { Popover as PopoverPrimitive } from "radix-ui"

import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

/**
 * The "i" that holds a tip. A click shows it and pointing at it does not
 * (Tyler, 30 Dec 2026: "make the tooltip on click, not hover"); a second
 * click, a click anywhere else or Escape puts it away. Tips never sit on the
 * page as a paragraph under a control (Tyler, the same day: "all these tips
 * must go into tooltips with the "i" icon").
 *
 * On its own, beside a heading, it takes the keyboard's focus and reads the
 * tip out. `labelled` is for one beside a field that already reads the tip
 * with its own name or description, so it stays out of the form's keyboard
 * order.
 */
export function InfoTip({
  about,
  tip,
  labelled = false,
  className,
}: {
  /** What the tip is about, for the button's name: "Role". */
  about?: string
  tip: React.ReactNode
  labelled?: boolean
  className?: string
}) {
  const tipId = React.useId()
  const name = about ? `About ${about}` : "More information"
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          tabIndex={labelled ? -1 : undefined}
          aria-label={name}
          aria-describedby={labelled ? undefined : tipId}
          className={cn(
            "shrink-0 cursor-pointer rounded-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=open]:text-foreground",
            className
          )}
        >
          <InfoIcon className="size-3.5" />
        </button>
      </PopoverTrigger>
      {labelled ? null : (
        <span id={tipId} hidden>
          {tip}
        </span>
      )}
      {/* Drawn as the shell's tooltip is: dark, small, with a point. */}
      <PopoverContent
        data-slot="info-tip"
        side="top"
        sideOffset={0}
        collisionPadding={8}
        aria-label={name}
        // The keyboard stays on the "i", or in the box being filled in.
        onOpenAutoFocus={(event) => event.preventDefault()}
        className="block w-fit max-w-64 rounded-md bg-foreground px-3 py-1.5 text-xs text-background shadow-none ring-0"
      >
        {tip}
        <PopoverPrimitive.Arrow asChild>
          <span className="block size-2.5 translate-y-[calc(-50%_-_2px)] rotate-45 rounded-[2px] bg-foreground" />
        </PopoverPrimitive.Arrow>
      </PopoverContent>
    </Popover>
  )
}

/**
 * A field label with its help text behind an info icon.
 *
 * Guidance belongs here rather than in a paragraph under the control: helper
 * text under an input reads like an error, pushes the next field down, and
 * makes a two-column form rows of different heights.
 */
export function FieldLabel({
  htmlFor,
  hint,
  className,
  children,
  ...props
}: React.ComponentProps<typeof Label> & { hint?: React.ReactNode }) {
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <Label htmlFor={htmlFor} {...props}>
        {children}
        {hint ? <span className="sr-only">. {hint}</span> : null}
      </Label>
      {hint ? (
        // The label reads the hint with its field, so the button only lets
        // pointer and touch users reveal the same text on screen.
        <InfoTip about={typeof children === "string" ? children : undefined} tip={hint} labelled />
      ) : null}
    </div>
  )
}
