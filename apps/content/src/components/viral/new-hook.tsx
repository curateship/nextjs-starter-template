import * as React from "react"
import { PlusIcon } from "lucide-react"

import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { IdeaTagInput } from "@/components/viral/vault-tags"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { createOwnHookFn, type OwnLibraryHook } from "@/lib/api/viral/viral-library"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import type { HookTypeChoice } from "@/lib/viral/hook-types"
import { cleanHookLink, OWN_HOOK_LINK_MAX, OWN_HOOK_WORDS_MAX } from "@/lib/viral/library"

export const NO_TYPE = "none"

/**
 * Your own hook on Library → Hooks (`workspace/docs/library.md`,
 * more-features task part 8). Tyler, 6 Nov 2026: "Words, link, tags".
 */

/** The type picker: the fixed types, then your own, then nothing. Leaving it on No type lets the labelling pass name it. */
function HookTypeSelect({
  id,
  value,
  choices,
  onChange,
}: {
  id: string
  value: string | null
  choices: HookTypeChoice[]
  onChange: (typeId: string | null) => void
}) {
  // A type deleted meanwhile still shows its id rather than a blank box; picking another replaces it.
  return (
    <Select value={value ?? NO_TYPE} onValueChange={(next) => onChange(next === NO_TYPE ? null : next)}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_TYPE}>No type</SelectItem>
        {choices.map((choice) => (
          <SelectItem key={choice.id} value={choice.id}>
            {choice.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * "+ New hook", last in the Hooks tab's header: the usual New dropdown,
 * holding the words first, then the link and the type, then the tags. A hook
 * is one line, so Enter in the words makes it. The typed values stay when it
 * is clicked away, and clear once the hook is made.
 */
export function NewHookDropdown({
  open,
  onOpenChange: setOpen,
  choices,
  tags,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  choices: HookTypeChoice[]
  /** Every tag this person has used, offered as they type. */
  tags: string[]
  onCreated: (hook: OwnLibraryHook) => void
}) {
  const [busy, setBusy] = React.useState(false)
  const [words, setWords] = React.useState("")
  const [link, setLink] = React.useState("")
  const [typeId, setTypeId] = React.useState<string | null>(null)
  const [draftTags, setDraftTags] = React.useState<string[]>([])
  const [badLink, setBadLink] = React.useState(false)

  async function create() {
    if (!words.trim()) {
      showErrorToast("Type the hook's words first.")
      return
    }
    if (link.trim() && !cleanHookLink(link)) {
      setBadLink(true)
      showErrorToast("The link has to start with http:// or https://.")
      return
    }
    setBusy(true)
    dismissErrorToast()
    try {
      const hook = await createOwnHookFn({ words, link, typeId, tags: draftTags })
      setWords("")
      setLink("")
      setTypeId(null)
      setDraftTags([])
      setBadLink(false)
      setOpen(false)
      onCreated(hook)
    } catch (error) {
      showErrorToast(getViralErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <NewRecordDropdown
      label="New hook"
      open={open}
      onOpenChange={setOpen}
      submitLabel="Create hook"
      busy={busy}
      onSubmit={() => void create()}
      trigger={
        <DashboardToolbarButton type="button" aria-label="New hook">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New hook</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <Label htmlFor="new-hook-words">The hook</Label>
        <Input
          id="new-hook-words"
          autoFocus
          value={words}
          maxLength={OWN_HOOK_WORDS_MAX}
          placeholder="Nobody tells you this about meal prep"
          onChange={(event) => setWords(event.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="new-hook-link">Where you heard it</Label>
        <Input
          id="new-hook-link"
          type="url"
          value={link}
          maxLength={OWN_HOOK_LINK_MAX}
          aria-invalid={badLink || undefined}
          placeholder="https://"
          onChange={(event) => {
            setLink(event.target.value)
            setBadLink(false)
          }}
          onBlur={() => setBadLink(Boolean(link.trim()) && !cleanHookLink(link))}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="new-hook-type">Type</Label>
        <HookTypeSelect id="new-hook-type" value={typeId} choices={choices} onChange={setTypeId} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="new-hook-tags">Tags</Label>
        <IdeaTagInput id="new-hook-tags" value={draftTags} known={tags} onChange={setDraftTags} />
      </div>
    </NewRecordDropdown>
  )
}
