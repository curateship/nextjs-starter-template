import * as React from "react"
import { ArrowLeftIcon, HistoryIcon, MailIcon, UsersIcon } from "lucide-react"

import { EmailDetails, FromNameRow } from "@/components/crm/email-details"
import { EmailPage, useEmailDraft, type EmailEditableFields } from "@/components/crm/email-page"
import { RecordFrame } from "@/components/crm/record-frame"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyFact } from "@/components/shared/property-rows"
import { Button } from "@/components/ui/button"
import type { AutomationGraph, AutomationNode } from "@/lib/automations/graph"
import {
  readSendEmailDraftSettings,
  sendEmailAudienceWording,
} from "@/lib/automations/nodes/send-email"
import type { BroadcastBlockDefaults } from "@/lib/broadcasts/blocks"

/**
 * An automation's Send email step, written on the same email page as a
 * newsletter and the app's own emails (Tyler, 7 Nov 2026, asked whether the
 * old editor should go: "2", move it over).
 *
 * - **Header:** Back to flow, which saves first.
 * - **Details:** the From name, who gets it, and Runs, the history the old
 *   editor kept along its bottom, folded until it is opened.
 * - **Body:** the email (`EmailPage`): the subject, the preview line and Rich
 *   text typed in place, each block's options behind the cog in its bar, a
 *   right-click for the block list.
 *
 * It saves 700ms after the last change, into the step's own settings, the
 * same fields as before, so a flow already running sends the same email.
 */
export function SendEmailEditor({
  automationName,
  node,
  graph,
  initialBlockDefaults,
  runsPanel,
  onSave,
  onBack,
}: {
  automationName: string
  node: AutomationNode
  graph: AutomationGraph
  initialBlockDefaults: BroadcastBlockDefaults
  /** The flow's run history, drawn in Details → Runs; null for a template. */
  runsPanel: ((active: boolean) => React.ReactNode) | null
  onSave: (node: AutomationNode) => Promise<boolean>
  onBack: () => void
}) {
  const settings = readSendEmailDraftSettings(node.settings)
  const [incoming] = React.useState<EmailEditableFields>(() => ({
    subject: settings.subject,
    preheader: settings.preheader,
    fromName: settings.fromName,
    blocks: settings.blocks,
  }))

  const save = React.useCallback(
    async (next: EmailEditableFields) =>
      onSave({
        ...node,
        settings: {
          subject: next.subject,
          preheader: next.preheader,
          fromName: next.fromName,
          blocks: next.blocks,
        },
      }),
    [node, onSave]
  )
  const { fields, change, saveNow } = useEmailDraft({ incoming, version: 0, onSave: save })

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <RecordFrame
        hideLabel="Hide the email"
        // Drawn in the Automations dashboard's middle, so no right collapse.
        collapse={false}
        avatar={<MailIcon aria-hidden />}
        title={`${automationName} email`}
        line="Sent by this automation"
        bare
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              void saveNow().then((saved) => {
                if (saved) onBack()
              })
            }
          >
            <ArrowLeftIcon className="size-4" />
            Back to flow
          </Button>
        }
        body={
          <EmailPage
            fields={fields}
            change={change}
            blockDefaults={initialBlockDefaults}
            editable
            details={
              <EmailDetails
                storageId="automation-email-details"
                rows={
                  <>
                    <FromNameRow
                      value={fields.fromName}
                      onCommit={(fromName) => change((current) => ({ ...current, fromName }))}
                    />
                    <PropertyFact
                      icon={<UsersIcon />}
                      label="Goes to"
                      value={sendEmailAudienceWording(graph, node.id)}
                      tip="Members without a confirmed email address are skipped and counted in the run history."
                    />
                  </>
                }
              >
                {runsPanel ? (
                  <PanelCard icon={<HistoryIcon />} storageId="automation-email-runs" title="Runs" startShut>
                    <div className="-mx-4 min-h-64">{runsPanel(true)}</div>
                  </PanelCard>
                ) : null}
              </EmailDetails>
            }
          />
        }
      />
    </div>
  )
}
