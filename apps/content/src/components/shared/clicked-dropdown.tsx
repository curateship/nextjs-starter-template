import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { DropdownAt, DropdownView, QuestionView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import type { DropdownSpot, ShownView } from "@/components/shared/use-dropdown-at"
import { Button } from "@/components/ui/button"
import { InfoTip } from "@/components/ui/field-label"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { lastClickSpot } from "@/lib/last-click"

/**
 * Dropdowns that take a window's place and find their own spot: they hang from
 * whatever was clicked to open them, or from the ⋮ it was in (Tyler, 30 Dec
 * 2026: "I want all modals to be dropdowns"). For a screen that says only
 * `open`. One that knows its button uses `DropdownAt`.
 */
function ClickedDropdown({
  label,
  width,
  viewRef,
  onClose,
  children,
}: {
  label: string
  width?: string
  viewRef: React.RefObject<ShownView | null>
  onClose: () => void
  children: React.ReactNode
}) {
  const [spot, setSpot] = React.useState<DropdownSpot | null>(null)
  useEffectBeforePaint(() => setSpot(lastClickSpot()), [])
  return spot ? (
    <DropdownAt spot={spot} viewRef={viewRef} label={label} width={width} onClose={onClose}>
      {children}
    </DropdownAt>
  ) : null
}

/** An "are you sure?" question, with the same props as `ConfirmDialog`. */
export function QuestionDropdown({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive,
  loading,
  disabled,
  onConfirm,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  description: React.ReactNode
  confirmLabel: React.ReactNode
  /** Only for a question where "Cancel" is the wrong word, e.g. "Keep editing". */
  cancelLabel?: React.ReactNode
  destructive?: boolean
  loading?: boolean
  disabled?: boolean
  onConfirm: () => void
  /** A choice the question needs, under its words. */
  children?: React.ReactNode
}) {
  const viewRef = React.useRef<ShownView | null>(null)
  if (!open) return null
  const leave = () => onOpenChange(false)
  return (
    <ClickedDropdown label={typeof title === "string" ? title : "Question"} viewRef={viewRef} onClose={leave}>
      <QuestionView
        back={false}
        title={title}
        description={description}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        destructive={destructive}
        busy={loading}
        disabled={disabled}
        onLeave={leave}
        onConfirm={onConfirm}
      >
        {children}
      </QuestionView>
    </ClickedDropdown>
  )
}

/** An action's own view (`RecordAction.view`), opened from a list's row instead of the record's footer. */
export function ViewDropdown({
  label,
  width,
  onClose,
  view,
}: {
  label: string
  width?: string
  onClose: () => void
  view: (dropdown: ActionView) => React.ReactNode
}) {
  const viewRef = React.useRef<ShownView | null>(null)
  return (
    <ClickedDropdown label={label} width={width} viewRef={viewRef} onClose={onClose}>
      {view({ back: false, onLeave: onClose, onClose })}
    </ClickedDropdown>
  )
}

/** The buttons under a form in a dropdown: Cancel, then the one that sends it. */
export function FormButtons({
  submitLabel,
  busy = false,
  disabled = false,
  destructive = false,
  onCancel,
}: {
  /** Red, for a form that can't be undone. */
  destructive?: boolean
  submitLabel: React.ReactNode
  busy?: boolean
  disabled?: boolean
  onCancel: () => void
}) {
  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" variant={destructive ? "destructive" : "default"} size="sm" disabled={busy || disabled}>
        {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
        {submitLabel}
      </Button>
    </>
  )
}

/** One part of a longer form, under its own heading and a line across the box. `tip` goes behind an "i". */
export function FormSection({ title, tip, children }: { title: string; tip?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="-mx-3 grid grid-cols-[minmax(0,1fr)] gap-3 border-t px-3 pt-3 first:border-t-0 first:pt-0">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold">
        {title}
        {tip ? <InfoTip about={title} tip={tip} /> : null}
      </h3>
      {children}
    </section>
  )
}

/** A wide form, such as a rule builder or an import. The dropdowns that add a segment are this wide. */
export const WIDE_DROPDOWN = "30rem"

/**
 * A form in a dropdown, in place of `FormDialog`. `dirty` holds it open and
 * asks before the back way out throws typed work away; Cancel throws it away
 * at once. `footer` replaces the usual Cancel and `submitLabel`.
 */
export function FormDropdown({
  open,
  title,
  tip,
  width,
  dirty = false,
  busy = false,
  submitLabel,
  submitDisabled,
  footer,
  scrolls,
  flush,
  onSubmit,
  onClose,
  children,
}: {
  open: boolean
  title: string
  tip?: React.ReactNode
  width?: string
  dirty?: boolean
  busy?: boolean
  submitLabel?: React.ReactNode
  submitDisabled?: boolean
  footer?: React.ReactNode
  scrolls?: boolean
  flush?: boolean
  onSubmit?: () => void
  onClose: () => void
  children: React.ReactNode
}) {
  const viewRef = React.useRef<ShownView | null>(null)
  if (!open) return null
  return (
    <ClickedDropdown label={title} width={width} viewRef={viewRef} onClose={onClose}>
      <DropdownView
        back={false}
        title={title}
        tip={tip}
        dirty={dirty}
        busy={busy}
        scrolls={scrolls}
        flush={flush}
        onLeave={onClose}
        onSubmit={onSubmit}
        footer={
          footer ??
          (submitLabel ? (
            <FormButtons submitLabel={submitLabel} busy={busy} disabled={submitDisabled} onCancel={onClose} />
          ) : undefined)
        }
      >
        {children}
      </DropdownView>
    </ClickedDropdown>
  )
}
