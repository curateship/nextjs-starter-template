import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { FormDropdown, WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { ShownViewContext } from "@/components/shared/use-dropdown-at"
import { MissingDestination } from "@/components/travel/missing-destination"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { canAskAgain, TRAVEL_ERRORS } from "@/lib/travel/errors"

/**
 * Keeps what a dropdown holds while it is shut, so a click outside loses
 * nothing (Travel trips 4, part 10): an answer still on its way lands, and
 * shows when it is opened again. `onDone` shuts it for good, and the next
 * opening starts from nothing.
 */
export function kept<Props extends { onClose: () => void; onDone: () => void }>(Dropdown: React.ComponentType<Props>) {
  return function Kept(props: Omit<Props, "onDone">) {
    const [round, setRound] = React.useState(0)
    return (
      <Dropdown
        key={round}
        {...({
          ...props,
          onDone: () => {
            setRound((was) => was + 1)
            props.onClose()
          },
        } as Props)}
      />
    )
  }
}

/** Leaves the way Escape does, so a dropdown with something to lose asks first. */
export function CancelButton({ disabled, onClick }: { disabled?: boolean; /** In place of leaving. */ onClick?: () => void }) {
  const shown = React.useContext(ShownViewContext)
  return (
    <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onClick ?? (() => shown?.current?.leave())}>
      Cancel
    </Button>
  )
}

/**
 * The dropdown the AI answers in. A click outside while it answers only shuts
 * it, and Cancel stops waiting. With an answer on show, leaving asks first,
 * since it took up to a minute (Travel polish 5, part 11). Ask again is always
 * on the left of the foot.
 */
export function AiDropdown({
  open,
  title,
  tip,
  answered,
  reading,
  busy,
  onAsk,
  action,
  onClose,
  onDone,
  children,
}: {
  open: boolean
  title: string
  /** Behind the "i" after the title. */
  tip: React.ReactNode
  /** There is an answer, on show or being replaced. */
  answered: boolean
  reading: boolean
  /** The answer is being saved. */
  busy: boolean
  onAsk: () => void
  /** The button at the end of the foot. */
  action?: React.ReactNode
  onClose: () => void
  onDone: () => void
  children: React.ReactNode
}) {
  return (
    <FormDropdown
      open={open}
      title={title}
      tip={tip}
      width={WIDE_DROPDOWN}
      dirty={answered}
      busy={busy}
      onClose={reading && !answered ? onClose : onDone}
      footer={
        <>
          {answered && !reading ? (
            <Button type="button" variant="outline" size="sm" className="mr-auto" disabled={busy} onClick={onAsk}>
              Ask again
            </Button>
          ) : null}
          <CancelButton disabled={busy} onClick={reading && !answered ? onDone : undefined} />
          {action}
        </>
      }
    >
      {children}
    </FormDropdown>
  )
}

/** The line an AI dropdown shows while it waits. */
export function AiReading({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground" aria-live="polite">
      <Loader2Icon className="size-4 animate-spin" aria-hidden />
      {children} This takes up to a minute.
    </p>
  )
}

/** Why an AI dropdown has nothing to show: a box for a missing destination, or the reason, with Try again where that can help. */
export function AiRefused({ reason, onAsk }: { reason: string; onAsk: () => void }) {
  if (reason === TRAVEL_ERRORS.draftNeedsDestination) return <MissingDestination onSaved={onAsk} />
  return <ErrorRow message={reason} onRetry={canAskAgain(reason) ? onAsk : undefined} className="py-4" />
}
