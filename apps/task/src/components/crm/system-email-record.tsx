import * as React from "react"
import { BracesIcon, ClockIcon, RotateCcwIcon, SendIcon, SettingsIcon } from "lucide-react"

import { EmailDetails, FromNameRow } from "@/components/crm/email-details"
import { EmailPage, useEmailDraft, type EmailEditableFields } from "@/components/crm/email-page"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { ActionQuestion } from "@/components/shared/action-question"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact } from "@/components/shared/property-rows"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { SystemEmailSends } from "@/components/system-emails/system-email-sends-panel"
import {
  getSystemEmail,
  getSystemEmailErrorMessage,
  resetSystemEmail,
  sendSystemEmailTest,
  updateSystemEmail,
  type SystemEmailDetail,
} from "@/lib/api/email/system-emails"
import type { BroadcastBlockDefaults } from "@/lib/broadcasts/blocks"
import { SYSTEM_EMAIL_META, type SystemEmailKind } from "@/lib/system-emails/kinds"
import { showErrorToast } from "@/lib/toast/error-toast"

function fieldsOf(email: { subject: string; preheader: string; fromName: string | null; blocks: SystemEmailDetail["blocks"] }): EmailEditableFields {
  return { subject: email.subject, preheader: email.preheader, fromName: email.fromName ?? "", blocks: email.blocks }
}

/**
 * One of the app's own emails on the CRM's right panel (Part C5; Tyler,
 * 7 Nov 2026: system emails are "a tab in the CRM settings ⋮. Opening a kind
 * puts its editor in the right panel"). The same email page as a newsletter.
 *
 * - **Body:** Details, then the email. Details has the From name, when it
 *   goes out, the words it fills in, and who it went to lately.
 * - **Footer:** Send myself a test, and the ⋮ with Reset to the built-in
 *   wording once it has been changed.
 *
 * Nobody sends this one by hand, so there is nobody to pick and nothing to
 * schedule.
 */
export function SystemEmailRecord({
  kind,
  blockDefaults,
}: {
  kind: SystemEmailKind
  blockDefaults: BroadcastBlockDefaults
}) {
  const [email, setEmail] = React.useState<SystemEmailDetail | null>(null)
  const [failed, setFailed] = React.useState(false)
  React.useEffect(() => {
    let cancelled = false
    getSystemEmail(kind)
      .then((read) => {
        if (!cancelled) setEmail(read)
      })
      .catch((error) => {
        if (cancelled) return
        setFailed(true)
        showErrorToast(getSystemEmailErrorMessage(error))
      })
    return () => {
      cancelled = true
    }
  }, [kind])

  const meta = SYSTEM_EMAIL_META[kind]
  if (!email) {
    return failed ? (
      <EmptyRecord hideLabel="Hide the email" title={meta.name} icon={<SettingsIcon aria-hidden />} line="This email could not be opened." />
    ) : (
      <EmptyRecord hideLabel="Hide the email" title={meta.name} icon={null} line="" loading />
    )
  }
  return <OpenSystemEmail initial={email} blockDefaults={blockDefaults} />
}

function OpenSystemEmail({
  initial,
  blockDefaults,
}: {
  initial: SystemEmailDetail
  blockDefaults: BroadcastBlockDefaults
}) {
  const meta = SYSTEM_EMAIL_META[initial.kind]
  const [incoming, setIncoming] = React.useState(() => fieldsOf(initial))
  const [version, setVersion] = React.useState(0)
  const [testing, setTesting] = React.useState(false)
  const [sendsVersion, setSendsVersion] = React.useState(0)
  // Whether the wording differs from the app's own, said in the header and
  // deciding whether there is anything for Reset to put back.
  const [edited, setEdited] = React.useState(initial.edited)

  const save = React.useCallback(
    async (next: EmailEditableFields) => {
      const saved = await updateSystemEmail({
        kind: initial.kind,
        subject: next.subject,
        preheader: next.preheader,
        fromName: next.fromName.trim() || null,
        blocks: next.blocks,
      })
      setEdited(saved.edited)
    },
    [initial.kind]
  )
  const { fields, change, saveNow } = useEmailDraft({ incoming, version, onSave: save })

  const sendTest = async () => {
    setTesting(true)
    try {
      if (!(await saveNow())) return
      const { delivered } = await sendSystemEmailTest(initial.kind)
      // Nothing was sent, which is worth knowing.
      if (!delivered) showErrorToast("Email is not set up on this server, so it was only written to the log.")
    } catch (error) {
      showErrorToast(getSystemEmailErrorMessage(error))
    } finally {
      setSendsVersion((current) => current + 1)
      setTesting(false)
    }
  }

  const reset = async () => {
    if (!(await saveNow())) return false
    const restored = await resetSystemEmail(initial.kind)
    setEdited(restored.edited)
    setIncoming(fieldsOf(restored))
    setVersion((current) => current + 1)
  }

  const actions: RecordAction[] = [
    {
      tick: "test",
      label: "Send myself a test",
      short: "Test",
      icon: SendIcon,
      busy: testing,
      act: () => void sendTest(),
    },
  ]
  // Only once it has been changed: with the built-in wording on screen there
  // is nothing to put back.
  if (edited) {
    actions.push({
      tick: "reset",
      label: "Reset the wording",
      short: "Reset",
      icon: RotateCcwIcon,
      destructive: true,
      view: (dropdown) => (
        <ActionQuestion
          {...dropdown}
          title={`Reset ${meta.name}?`}
          description="Your saved wording and layout are deleted. This email goes back to the wording built into the app and your current default email styling."
          confirmLabel="Reset"
          describeError={getSystemEmailErrorMessage}
          work={reset}
        />
      ),
    })
  }

  return (
    <RecordFrame
      hideLabel="Hide the email"
      avatar={<SettingsIcon aria-hidden />}
      title={meta.name}
      line={edited ? "Changed from the built-in wording" : "Sent by the app"}
      bare
      body={
        <EmailPage
          fields={fields}
          change={change}
          blockDefaults={blockDefaults}
          editable
          lockedButtonUrl
          renderStyle="system"
          details={
            <EmailDetails
              storageId="crm-system-email-details"
              rows={
                <>
                  <FromNameRow
                    value={fields.fromName}
                    onCommit={(fromName) => change((current) => ({ ...current, fromName }))}
                  />
                  <PropertyFact icon={<ClockIcon />} label="Goes out" value={meta.whenSent} />
                  {meta.tokens.length ? (
                    <PropertyFact
                      icon={<BracesIcon />}
                      label="Fills in"
                      value={meta.tokens.map((token) => token.token).join(", ")}
                      tip={`Put these in the words, and each person gets their own. ${meta.tokens
                        .map((token) => `${token.token}: ${token.description}`)
                        .join(" ")}`}
                    />
                  ) : null}
                </>
              }
            >
              <PanelCard icon={<SendIcon />} storageId="crm-system-email-sends" title="Sends" startShut>
                <SystemEmailSends kind={initial.kind} refreshToken={sendsVersion} />
              </PanelCard>
            </EmailDetails>
          }
        />
      }
      footer={<RecordFooter kind="system-email" defaults={["test"]} label="More for this email" actions={actions} />}
    />
  )
}
