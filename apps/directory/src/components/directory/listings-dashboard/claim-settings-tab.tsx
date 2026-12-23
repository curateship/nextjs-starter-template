import * as React from "react"

import { CharacterCount } from "@/components/shared/character-count"
import { PickGroup, PickMenuRow, PickRow } from "@/components/shared/notes/pick-rows"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { getClaimErrorMessage, saveClaimSettings } from "@/lib/api/directory/claims"
import { loadDirectorySettings } from "@/lib/api/directory/settings"
import { CLAIM_BUTTON_LABEL_MAX, CLAIM_MESSAGE_TEXT_MAX } from "@/lib/directory/field-lengths"
import { useLoad } from "@/lib/hooks/use-load"
import { useSyncedDraft } from "@/lib/hooks/use-synced-draft"
import { showErrorToast } from "@/lib/toast/error-toast"

type ClaimSettings = {
  claimsEnabled: boolean
  claimButtonLabel: string
  claimPendingMessage: string
  claimApprovedMessage: string
}

/**
 * What the site says about claiming, as the Claims tab of the Listings
 * dashboard's left ⋮. It sat in a card under the old Claims page's tables;
 * in the three-panel design every settings window is a tab of grouped rows
 * (the Admin 3 panel design, "Tabbed ⋮ menu"). Each row saves on its own.
 *
 * Every text may be left empty, and an empty one means "use the built-in
 * wording" rather than an empty page: the default lives in one place on the
 * server, and clearing a box is how an admin says they have nothing better.
 */
export function ClaimSettingsTab() {
  const read = useLoad(loadDirectorySettings, getClaimErrorMessage)
  const [settings, setSettings] = React.useState<ClaimSettings | null>(null)
  const shown: ClaimSettings | null =
    settings ??
    (read.data
      ? {
          claimsEnabled: read.data.claimsEnabled,
          claimButtonLabel: read.data.claimButtonLabel,
          claimPendingMessage: read.data.claimPendingMessage,
          claimApprovedMessage: read.data.claimApprovedMessage,
        }
      : null)

  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} className="p-3" />
  if (!shown) return <LoadingRow label="Reading the claim settings…" />

  const change = (patch: Partial<ClaimSettings>) => {
    const was = shown
    const next = { ...shown, ...patch }
    // Shown at once, saved behind; a refused save puts it back.
    setSettings(next)
    saveClaimSettings(next).catch((error: unknown) => {
      setSettings(was)
      showErrorToast(getClaimErrorMessage(error))
    })
  }

  return (
    <div className="grid gap-3 p-3">
      <PickGroup title="Claiming">
        <PickMenuRow
          label="Businesses can claim"
          value={shown.claimsEnabled ? "On" : "Off"}
          options={[
            { value: "on", label: "On" },
            { value: "off", label: "Off" },
          ]}
          selected={shown.claimsEnabled ? "on" : "off"}
          onPick={(value) => change({ claimsEnabled: value === "on" })}
        />
      </PickGroup>
      <PickGroup title="What visitors are told">
        <LimitedTextRow
          id="claim-button-label"
          label="Button"
          value={shown.claimButtonLabel}
          max={CLAIM_BUTTON_LABEL_MAX}
          placeholder="Is this your business?"
          onCommit={(value) => change({ claimButtonLabel: value })}
        />
        <LimitedTextRow
          id="claim-pending-message"
          label="While it is read"
          value={shown.claimPendingMessage}
          max={CLAIM_MESSAGE_TEXT_MAX}
          multiline
          onCommit={(value) => change({ claimPendingMessage: value })}
        />
        <LimitedTextRow
          id="claim-approved-message"
          label="Once it is theirs"
          value={shown.claimApprovedMessage}
          max={CLAIM_MESSAGE_TEXT_MAX}
          multiline
          onCommit={(value) => change({ claimApprovedMessage: value })}
        />
      </PickGroup>
      <p className="text-xs text-muted-foreground">Leave a text empty to use the wording the app comes with.</p>
    </div>
  )
}

/**
 * One text in the ⋮, saved when it is left: the shell's text row with the
 * limit and a counter, so a long text stops at the box instead of losing its
 * end on save (polish/16, Part 36). The shell's row has no limit, and is left
 * as it is.
 */
function LimitedTextRow({
  id,
  label,
  value,
  max,
  placeholder,
  multiline = false,
  onCommit,
}: {
  id: string
  label: string
  value: string
  max: number
  placeholder?: string
  multiline?: boolean
  onCommit: (value: string) => void
}) {
  const [text, setText] = useSyncedDraft(value)
  const commit = () => {
    const next = text.trim()
    if (next !== value.trim()) onCommit(next)
  }
  return (
    <PickRow label={label} value={value.trim() || "None"} empty={!value.trim()}>
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <CharacterCount value={text} max={max} />
        </div>
        {multiline ? (
          <Textarea
            id={id}
            autoFocus
            rows={3}
            maxLength={max}
            value={text}
            placeholder={placeholder}
            className="resize-none"
            onChange={(event) => setText(event.target.value)}
            onBlur={commit}
          />
        ) : (
          <Input
            id={id}
            autoFocus
            maxLength={max}
            value={text}
            placeholder={placeholder}
            onChange={(event) => setText(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur()
            }}
          />
        )}
      </div>
    </PickRow>
  )
}
