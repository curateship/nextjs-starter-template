import * as React from "react"
import { PlusIcon } from "lucide-react"

import { useProjectPick } from "@/components/content-app/project-pick-field"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { showErrorToast } from "@/lib/toast/error-toast"

/** New keyword, open or shut, so an empty list's own button opens the header's. */
export type NewKeywordOpen = { open: boolean; onOpenChange: (open: boolean) => void }

/**
 * New keyword, the header's button on every list of Commenting, and its form
 * (Polish/22 Part 22: "New keyword, then Create keyword", on every network).
 * It took the place of the header's keyword dropdown: which keyword's posts
 * are listed is a choice in Filter, and what can be done to one is on Keywords.
 */
export function NewKeywordDropdown({ open, onOpenChange, busy, onSubmit, children }: NewKeywordOpen & { busy: boolean; onSubmit: () => void; children: React.ReactNode }) {
  return (
    <NewRecordDropdown
      label="New keyword"
      open={open}
      onOpenChange={onOpenChange}
      submitLabel="Create keyword"
      busy={busy}
      onSubmit={onSubmit}
      trigger={
        <Button type="button" className="@max-3xl:size-8 @max-3xl:px-0" aria-label="New keyword">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:hidden">New keyword</span>
        </Button>
      }
    >
      {children}
    </NewRecordDropdown>
  )
}

/** What a network's keyword can be, and the words its form asks with. */
export type KeywordForm = {
  /** The kinds, the one it starts on first. Words, `search`, are the kind that can be marked. */
  kinds: readonly { value: string; label: string; hint: string; placeholder: string }[]
  marks: readonly { value: string; label: string }[]
  /** What a mark does: "Posts found by your product's own name, or a rival's, carry a chip and go first." */
  markHint: string
}

/** X's, Medium's and LinkedIn's New keyword: its project while every project shows, its kind, its words and what they are. */
export function NewModuleKeyword({
  form,
  projects,
  onAdd,
  ...dropdown
}: NewKeywordOpen & {
  form: KeywordForm
  /** The projects to pick from; null when the keyword's project is already known. */
  projects: readonly { id: string; name: string }[] | null
  /** Saves it. False keeps the form open with what was typed, having said why. */
  onAdd: (input: { kind: string; value: string; mark: string; projectId?: string }) => Promise<boolean>
}) {
  const { projectId, field: projectField } = useProjectPick(projects)
  const [kindValue, setKind] = React.useState(form.kinds[0].value)
  const [value, setValue] = React.useState("")
  const [mark, setMark] = React.useState("")
  const [tried, setTried] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const id = React.useId()
  const kind = form.kinds.find((each) => each.value === kindValue) ?? form.kinds[0]
  const empty = !value.trim()

  async function add() {
    if (busy) return
    setTried(true)
    if (empty) return showErrorToast(`Type the ${kind.label.toLowerCase()} first.`)
    setBusy(true)
    try {
      if (!(await onAdd({ kind: kind.value, value: value.trim(), mark: kind.value === "search" ? mark : "", projectId }))) return
      setValue("")
      setMark("")
      setTried(false)
      dropdown.onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <NewKeywordDropdown {...dropdown} busy={busy} onSubmit={() => void add()}>
      {projectField}
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-kind`}>Kind</FieldLabel>
        <Select value={kind.value} onValueChange={setKind}>
          <SelectTrigger id={`${id}-kind`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {form.kinds.map((each) => (
              <SelectItem key={each.value} value={each.value}>
                {each.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-value`} hint={kind.hint}>
          {kind.label}
        </FieldLabel>
        <Input
          id={`${id}-value`}
          value={value}
          autoFocus
          aria-invalid={(tried && empty) || undefined}
          placeholder={kind.placeholder}
          onChange={(event) => setValue(event.target.value)}
        />
      </div>
      {kind.value === "search" ? (
        <div className="grid gap-2">
          <FieldLabel htmlFor={`${id}-mark`} hint={form.markHint}>
            These words are
          </FieldLabel>
          <Select value={mark || "plain"} onValueChange={(next) => setMark(next === "plain" ? "" : next)}>
            <SelectTrigger id={`${id}-mark`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {form.marks.map((each) => (
                <SelectItem key={each.value || "plain"} value={each.value || "plain"}>
                  {each.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
    </NewKeywordDropdown>
  )
}
