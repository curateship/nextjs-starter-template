import * as React from "react"
import { BadgeCheckIcon } from "lucide-react"

import { CharacterCount } from "@/components/shared/character-count"
import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuViewRow } from "@/components/shared/notes/menu-views"
import { Checkbox } from "@/components/ui/checkbox"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { getClaimErrorMessage, saveClaimSettings } from "@/lib/api/directory/claims"
import { loadDirectorySettings } from "@/lib/api/directory/settings"
import { CLAIM_BUTTON_LABEL_MAX, CLAIM_MESSAGE_TEXT_MAX } from "@/lib/directory/field-lengths"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"
import { useLoad } from "@/lib/hooks/use-load"

type ClaimAnswers = {
  claimsEnabled: boolean
  claimButtonLabel: string
  claimPendingMessage: string
  claimApprovedMessage: string
}

/**
 * Claiming, as one row of the Settings tab in the Listings dashboard's left ⋮
 * that opens every field in the same box (Tyler, 31 Dec 2026: "claims should
 * be one button, clicking on it shows all the fields and options"). It saves
 * itself while it is typed in, and when it is closed.
 *
 * Every text may be left empty, and an empty one means "use the built-in
 * wording" rather than an empty page: the default lives in one place on the
 * server, and clearing a box is how an admin says they have nothing better.
 */
export function ClaimSettings() {
  const read = useLoad(loadDirectorySettings, getClaimErrorMessage)
  const [saved, setSaved] = React.useState<ClaimAnswers | null>(null)
  const shown: ClaimAnswers | null =
    saved ??
    (read.data
      ? {
          claimsEnabled: read.data.claimsEnabled,
          claimButtonLabel: read.data.claimButtonLabel,
          claimPendingMessage: read.data.claimPendingMessage,
          claimApprovedMessage: read.data.claimApprovedMessage,
        }
      : null)

  return (
    <MenuViewRow
      id="claims"
      icon={<BadgeCheckIcon />}
      label="Claims"
      value={shown ? (shown.claimsEnabled ? "On" : "Off") : undefined}
      view={(leave) =>
        shown ? (
          <ClaimForm saved={shown} onSaved={setSaved} onLeave={leave} />
        ) : (
          <DropdownView title="Claims" onLeave={leave}>
            {read.error ? <ErrorRow message={read.error} onRetry={read.retry} /> : <LoadingRow label="Reading the claim settings…" />}
          </DropdownView>
        )
      }
    />
  )
}

function ClaimForm({
  saved,
  onSaved,
  onLeave,
}: {
  saved: ClaimAnswers
  onSaved: (answers: ClaimAnswers) => void
  onLeave: () => void
}) {
  const [draft, setDraft] = React.useState(saved)
  useFormAutoSave({
    value: draft,
    ready: true,
    save: async (typed) => {
      const next = {
        claimsEnabled: typed.claimsEnabled,
        claimButtonLabel: typed.claimButtonLabel.trim(),
        claimPendingMessage: typed.claimPendingMessage.trim(),
        claimApprovedMessage: typed.claimApprovedMessage.trim(),
      }
      await saveClaimSettings(next)
      onSaved(next)
    },
    describeError: getClaimErrorMessage,
  })
  const text = (key: "claimButtonLabel" | "claimPendingMessage" | "claimApprovedMessage", max: number) => ({
    id: key,
    maxLength: max,
    value: draft[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft({ ...draft, [key]: event.target.value }),
  })

  return (
    <DropdownView
      title="Claims"
      tip="Leave a text empty to use the wording the app comes with."
      onLeave={onLeave}
      onSubmit={onLeave}
    >
      <div className="grid gap-3">
        <div className="flex items-center gap-2">
          <Checkbox
            id="claims-enabled"
            checked={draft.claimsEnabled}
            onCheckedChange={(value) => setDraft({ ...draft, claimsEnabled: value === true })}
          />
          <Label htmlFor="claims-enabled" className="font-normal">
            Businesses can claim their listing
          </Label>
        </div>
        <LimitedText id="claimButtonLabel" label="Button" value={draft.claimButtonLabel} max={CLAIM_BUTTON_LABEL_MAX}>
          <Input placeholder="Is this your business?" {...text("claimButtonLabel", CLAIM_BUTTON_LABEL_MAX)} />
        </LimitedText>
        <LimitedText id="claimPendingMessage" label="While it is read" value={draft.claimPendingMessage} max={CLAIM_MESSAGE_TEXT_MAX}>
          <Textarea rows={3} className="resize-none" {...text("claimPendingMessage", CLAIM_MESSAGE_TEXT_MAX)} />
        </LimitedText>
        <LimitedText id="claimApprovedMessage" label="Once it is theirs" value={draft.claimApprovedMessage} max={CLAIM_MESSAGE_TEXT_MAX}>
          <Textarea rows={3} className="resize-none" {...text("claimApprovedMessage", CLAIM_MESSAGE_TEXT_MAX)} />
        </LimitedText>
      </div>
    </DropdownView>
  )
}

/** A field with its name and how many letters are left over it. */
function LimitedText({ id, label, value, max, children }: { id: string; label: string; value: string; max: number; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <CharacterCount value={value} max={max} />
      </div>
      {children}
    </div>
  )
}
