import * as React from "react"
import { BadgeCheckIcon } from "lucide-react"

import { useSiteSettings } from "@/components/directory/dashboard-settings/site-settings"
import { MenuViewRow } from "@/components/shared/notes/menu-views"
import { LimitedField, SettingView, TickField } from "@/components/shared/notes/setting-view"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { getClaimErrorMessage, saveClaimSettings } from "@/lib/api/directory/claims"
import type { SiteSettings } from "@/lib/api/directory/site-settings"
import { CLAIM_BUTTON_LABEL_MAX, CLAIM_MESSAGE_TEXT_MAX } from "@/lib/directory/field-lengths"
import { STARTING_CLAIM_WORDS } from "@/lib/directory/setting-words"
import { useFormAutoSave } from "@/lib/hooks/use-auto-save"

/**
 * Claiming, as one row of the Settings tab in the Listings dashboard's left ⋮
 * that opens every field in the same box (Tyler, 31 Dec 2026: "claims should
 * be one button, clicking on it shows all the fields and options"). It saves
 * itself while it is typed in, and when it is closed.
 *
 * Every text may be left empty, and an empty one means the starting words
 * rather than an empty page (`STARTING_CLAIM_WORDS`).
 */
export function ClaimSettings() {
  const { data } = useSiteSettings()
  if (!data) return null
  const on = data.directory.claimsEnabled
  return (
    <MenuViewRow
      id="claims"
      icon={<BadgeCheckIcon />}
      label="Claims"
      value={on ? "On" : "Off"}
      empty={!on}
      view={(leave) => <ClaimForm saved={data.directory} onLeave={leave} />}
    />
  )
}

type Text = keyof typeof STARTING_CLAIM_WORDS

function ClaimForm({ saved, onLeave }: { saved: SiteSettings["directory"]; onLeave: () => void }) {
  const { save } = useSiteSettings()
  const [draft, setDraft] = React.useState(() => ({
    claimsEnabled: saved.claimsEnabled,
    claimButtonLabel: saved.claimButtonLabel,
    claimPendingMessage: saved.claimPendingMessage,
    claimApprovedMessage: saved.claimApprovedMessage,
  }))
  const { state } = useFormAutoSave({
    value: draft,
    ready: true,
    save: (typed) => {
      const next = {
        claimsEnabled: typed.claimsEnabled,
        claimButtonLabel: typed.claimButtonLabel.trim(),
        claimPendingMessage: typed.claimPendingMessage.trim(),
        claimApprovedMessage: typed.claimApprovedMessage.trim(),
      }
      // An empty one shows as the words it stands for, as the next read has it.
      const shown = {
        claimsEnabled: next.claimsEnabled,
        claimButtonLabel: next.claimButtonLabel || STARTING_CLAIM_WORDS.claimButtonLabel,
        claimPendingMessage: next.claimPendingMessage || STARTING_CLAIM_WORDS.claimPendingMessage,
        claimApprovedMessage: next.claimApprovedMessage || STARTING_CLAIM_WORDS.claimApprovedMessage,
      }
      return save({ directory: shown }, () => saveClaimSettings(next))
    },
    describeError: getClaimErrorMessage,
  })
  const field = (key: Text, label: string, max: number) => {
    const start = STARTING_CLAIM_WORDS[key]
    const typed = draft[key].trim()
    return { id: key, label, max, value: draft[key], onPutBack: typed && typed !== start ? () => setDraft({ ...draft, [key]: start }) : undefined }
  }
  const box = (key: Text, max: number) => ({
    id: key,
    maxLength: max,
    placeholder: STARTING_CLAIM_WORDS[key],
    value: draft[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft({ ...draft, [key]: event.target.value }),
  })

  return (
    <SettingView title="Claims" tip="Leave a text empty to use the wording the app comes with." state={state} onLeave={onLeave}>
      <TickField id="claims-enabled" checked={draft.claimsEnabled} onChange={(claimsEnabled) => setDraft({ ...draft, claimsEnabled })}>
        Businesses can claim their listing
      </TickField>
      <LimitedField {...field("claimButtonLabel", "Button", CLAIM_BUTTON_LABEL_MAX)}>
        <Input {...box("claimButtonLabel", CLAIM_BUTTON_LABEL_MAX)} />
      </LimitedField>
      <LimitedField {...field("claimPendingMessage", "While it is read", CLAIM_MESSAGE_TEXT_MAX)}>
        <Textarea rows={3} className="resize-none" {...box("claimPendingMessage", CLAIM_MESSAGE_TEXT_MAX)} />
      </LimitedField>
      <LimitedField {...field("claimApprovedMessage", "Once it is theirs", CLAIM_MESSAGE_TEXT_MAX)}>
        <Textarea rows={3} className="resize-none" {...box("claimApprovedMessage", CLAIM_MESSAGE_TEXT_MAX)} />
      </LimitedField>
    </SettingView>
  )
}
