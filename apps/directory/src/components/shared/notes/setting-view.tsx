import * as React from "react"
import { createPortal } from "react-dom"
import { RotateCcwIcon } from "lucide-react"

import { CharacterCount } from "@/components/shared/character-count"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FieldLabel } from "@/components/ui/field-label"
import { Label } from "@/components/ui/label"
import { saveWords } from "@/lib/hooks/save-words"
import type { SaveState } from "@/lib/hooks/use-auto-save"
import { cn } from "@/lib/utils"

/**
 * What a setting's own view or box is made of: its fields, and one line at its
 * foot that says how the changes stand (Tyler's polish pick, 1 Jan 2027).
 */

/** A setting that opens in the ⋮ and saves itself (`useFormAutoSave`). Enter and the back arrow both leave it. */
export function SettingView({
  title,
  tip,
  state,
  stopped,
  onLeave,
  onSubmit = onLeave,
  children,
}: {
  title: string
  tip?: React.ReactNode
  state: SaveState
  /** What stops the save, in a few words. */
  stopped?: string | null
  onLeave: () => void
  /** What Enter does, where a box with something wrong in it keeps the view open. */
  onSubmit?: () => void
  children: React.ReactNode
}) {
  const [foot, setFoot] = React.useState<HTMLElement | null>(null)
  return (
    <DropdownView
      title={title}
      tip={tip}
      onLeave={onLeave}
      onSubmit={onSubmit}
      footer={
        <div className="grid w-full min-w-0 gap-2">
          <div ref={setFoot} className="flex gap-2 empty:hidden *:flex-1" />
          <ChangesLine state={state} stopped={stopped} />
        </div>
      }
    >
      <SettingFoot.Provider value={foot}>{children}</SettingFoot.Provider>
    </DropdownView>
  )
}

const SettingFoot = React.createContext<HTMLElement | null | undefined>(undefined)

/**
 * A setting's own buttons, such as Test this key, drawn in the grey footer of
 * the `SettingView` round them, over the line that says how the changes stand
 * (Tyler, 1 Jan 2027: "make sure bottom buttons in the 3 dot dropdown are in
 * the footer (gray bg)"). Put it beside the field it belongs to. Outside a
 * `SettingView` they stay where they are written.
 */
export function SettingFooterButtons({ children }: { children: React.ReactNode }) {
  const foot = React.useContext(SettingFoot)
  if (foot === undefined) return <div className="flex gap-2">{children}</div>
  return foot ? createPortal(children, foot) : null
}

/** "Changes" and how they stand: Saving, Saved, or what stops them. */
export function ChangesLine({ state, stopped, className }: { state: SaveState; stopped?: string | null; className?: string }) {
  const wrong = state === "failed" || typeof state === "object"
  return (
    <p role="status" className={cn("flex w-full min-w-0 justify-between gap-3 text-sm text-muted-foreground", className)}>
      <span className="shrink-0">Changes</span>
      <span className={cn("min-w-0 text-right", wrong && "text-destructive")}>{saveWords(state, stopped)}</span>
    </p>
  )
}

/** A yes or no inside a view: a box to tick and its words. */
export function TickField({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (checked: boolean) => void; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <Checkbox id={id} className="mt-0.5" checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      <Label htmlFor={id} className="leading-5 font-normal">
        {children}
      </Label>
    </div>
  )
}

/**
 * A text with a limit: its name, its count above it on the right, and the
 * button that puts its starting words back. That button shows only while the
 * words aren't the starting ones.
 */
export function LimitedField({
  id,
  label,
  tip,
  value,
  max,
  onPutBack,
  children,
}: {
  id: string
  label: string
  tip?: React.ReactNode
  value: string
  /** Left out for a box with no limit to count to. */
  max?: number
  /** Left out while the words are the starting ones, or when there are none. */
  onPutBack?: () => void
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex min-h-7 items-center gap-2">
        <FieldLabel htmlFor={id} hint={tip}>
          {label}
        </FieldLabel>
        <span className="ml-auto flex shrink-0 items-center gap-1">
          {onPutBack ? <PutBackButton what={label} onPutBack={onPutBack} /> : null}
          {max === undefined ? null : <CharacterCount value={value} max={max} />}
        </span>
      </div>
      {children}
    </div>
  )
}

/** Puts a setting's starting words back. It replaces what was written, so it asks. */
function PutBackButton({ what, onPutBack }: { what: string; onPutBack: () => void }) {
  const [asking, setAsking] = React.useState(false)
  return (
    <>
      <Button type="button" variant="ghost" size="xs" aria-label={`Put back: ${what}`} onClick={() => setAsking(true)}>
        <RotateCcwIcon />
        Put back
      </Button>
      <QuestionDropdown
        open={asking}
        onOpenChange={setAsking}
        title="Put back the starting words?"
        description="They take the place of what is written here now."
        confirmLabel="Put back"
        destructive={false}
        onConfirm={() => {
          setAsking(false)
          onPutBack()
        }}
      />
    </>
  )
}
