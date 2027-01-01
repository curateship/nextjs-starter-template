import * as React from "react"
import { Trash2Icon, UserIcon, UserPlusIcon, UsersIcon } from "lucide-react"

import { DOT } from "@/components/crm/crm-table"
import { LeadDetails } from "@/components/crm/lead-details"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import {
  addLeadToContactList,
  getLeadErrorMessage,
  loadLead,
  type LeadBundle,
} from "@/lib/api/crm/leads"
import { CRM_STAGE_LABELS } from "@/lib/crm/crm"
import { initialsFor } from "@/lib/crm/inbox-time"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Delete in the ⋮ of a lead, and of the conversation that stands in its place. */
export const deleteLeadAction = (onDelete: () => void): RecordAction => ({
  tick: "delete-lead",
  label: "Delete lead",
  short: "Delete",
  icon: Trash2Icon,
  destructive: true,
  act: onDelete,
})

/**
 * A lead opened on the People tab, in the frame every record on the right
 * uses (`RecordFrame`):
 *
 * - **Body:** Details, the same card the conversation has (`LeadDetails`), so
 *   a lead's facts are changed the same way wherever it is open, then that
 *   nobody has written yet. A lead with a conversation never opens here: People shows the conversation itself in its place
 *   (`ConversationRecord`; Tyler, 9 Nov 2026: "If there's a conversation,
 *   why not just put the conversation there instead of a button?").
 * - **On top:** where the deal stands. **Footer:** Add to subscribers, or Open
 *   in Subscribers for a lead already on the list. A lead never gets a newsletter
 *   until somebody adds them (Tyler, 7 Nov 2026).
 */
export function LeadRecord({
  leadId,
  reloadToken = 0,
  onOpenContact,
  onDelete,
  onChanged,
}: {
  leadId: string
  /** Goes up when the lead was changed in the list, so it is read again. */
  reloadToken?: number
  onOpenContact: (contactId: string) => void
  /** Asks, then deletes the lead. */
  onDelete: () => void
  /** The list is read again after a change made here. */
  onChanged: () => Promise<void>
}) {
  const [bundle, setBundle] = React.useState<LeadBundle | null>(null)
  const [failed, setFailed] = React.useState(false)
  const [reloads, setReloads] = React.useState(0)
  const [runAdd, adding] = useAsyncAction(getLeadErrorMessage)

  React.useEffect(() => {
    let cancelled = false
    loadLead(leadId)
      .then((read) => {
        if (!cancelled) setBundle(read)
      })
      .catch((error) => {
        if (cancelled) return
        setFailed(true)
        showErrorToast(getLeadErrorMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [leadId, reloads, reloadToken])

  const changed = () => {
    setReloads((count) => count + 1)
    void onChanged()
  }

  if (!bundle) {
    return failed ? (
      <EmptyRecord hideLabel="Hide the person" title="Lead" icon={<UserIcon aria-hidden />} line="This lead could not be opened." />
    ) : (
      <EmptyRecord hideLabel="Hide the person" title="Lead" icon={null} line="" loading />
    )
  }

  const lead = bundle.lead
  const name = lead.name?.trim() || lead.email
  // A lead never gets a newsletter until somebody adds them (Tyler, 7 Nov 2026).
  const listAction: RecordAction = lead.contactId
    ? {
        tick: "list",
        label: "Open in Subscribers",
        short: "Subscriber",
        icon: UsersIcon,
        act: () => onOpenContact(lead.contactId ?? ""),
      }
    : {
        tick: "list",
        label: "Add to subscribers",
        short: "Add",
        icon: UserPlusIcon,
        busy: adding,
        act: () =>
          void runAdd(async () => {
            await addLeadToContactList(lead.id)
            changed()
          }),
      }

  return (
    <RecordFrame
      hideLabel="Hide the person"
      avatar={initialsFor(lead.name, lead.email)}
      title={name}
      line={lead.company?.trim() || (lead.name ? lead.email : null)}
      status={{ label: CRM_STAGE_LABELS[lead.stage], dot: DOT.stage[lead.stage] }}
      body={
        <>
        <LeadDetails lead={lead} siteTags={bundle.siteTags} onLeadChanged={changed} storageId="crm-lead-details" />
        <section className="grid gap-2" aria-label="Conversation">
          <h3 className="px-0.5 text-sm font-medium text-muted-foreground">Conversation</h3>
          <p className="px-0.5 text-sm text-muted-foreground">
            Nobody has written yet. Inbox, then New email, writes to them.
          </p>
          <p className="px-0.5 text-xs text-muted-foreground">Added {formatDate(lead.created_at)}</p>
        </section>
        </>
      }
      footer={
        <RecordFooter kind="lead" defaults={["list"]} label="More for this lead" actions={[listAction, deleteLeadAction(onDelete)]} />
      }
    />
  )
}
