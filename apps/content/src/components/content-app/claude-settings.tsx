import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { CopyLabel } from "@/components/content-app/copy-label"
import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { CollapsibleSettingsCard } from "@/components/settings/collapsible-settings-card"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import { CardGroup } from "@/components/ui/card"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  getClaudeKeyErrorMessage,
  loadClaudeKeyStatus,
  makeClaudeKey,
  switchOffClaudeKey,
} from "@/lib/api/content-app/claude-key"
import type { ClaudeKeyStatus } from "@/lib/content-app/claude-key"
import { editedWhen } from "@/lib/content-app/edited-when"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/**
 * Settings → Claude (`workspace/docs/claude-key.md`): the key Claude Code
 * edits drafts with. It is shown once, in the box under the buttons, and is
 * gone for good when the tab is left, because only its hash is kept.
 */
export default function ClaudeSettings() {
  // `undefined` until the first read answers; null is no key.
  const [status, setStatus] = React.useState<ClaudeKeyStatus | null | undefined>(undefined)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [reads, setReads] = React.useState(0)
  const [fresh, setFresh] = React.useState<string | null>(null)
  const [asking, setAsking] = React.useState<"new" | "off" | null>(null)
  const [working, setWorking] = React.useState(false)

  React.useEffect(() => {
    let left = false
    loadClaudeKeyStatus()
      .then((loaded) => {
        if (!left) setStatus(loaded)
      })
      .catch((error) => {
        if (!left) setLoadError(getClaudeKeyErrorMessage(error))
      })
    return () => {
      left = true
    }
  }, [reads])

  async function run(work: () => Promise<void>) {
    setWorking(true)
    dismissErrorToast()
    try {
      await work()
      setAsking(null)
    } catch (error) {
      showErrorToast(getClaudeKeyErrorMessage(error))
    } finally {
      setWorking(false)
    }
  }

  const make = () =>
    run(async () => {
      const made = await makeClaudeKey()
      setFresh(made.key)
      setStatus(made.status)
    })
  const switchOff = () =>
    run(async () => {
      await switchOffClaudeKey()
      setFresh(null)
      setStatus(null)
    })

  return (
    <CardGroup>
      <CollapsibleSettingsCard
        storageId="content-claude-key"
        title="Claude's key"
        description="Claude Code reads your video drafts with this key, and saves their cuts, subtitles, text, description and name. It can't export, post, archive or delete anything, and it waits while a draft is open in the editor."
      >
        {loadError ? (
          <ErrorRow
            message={loadError}
            onRetry={() => {
              setLoadError(null)
              setReads((count) => count + 1)
            }}
          />
        ) : status === undefined ? (
          <LoadingRow label="Checking for a key" />
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0 text-sm text-muted-foreground">
                {status
                  ? `Made ${editedWhen(status.made_at)}. ${status.last_used_at ? `Last used ${editedWhen(status.last_used_at)}.` : "Not used yet."}`
                  : "No key yet, so Claude can't reach your drafts."}
              </p>
              {status ? (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" disabled={working} onClick={() => setAsking("new")}>
                    Make a new key
                  </Button>
                  <Button type="button" variant="outline" disabled={working} onClick={() => setAsking("off")}>
                    Switch off
                  </Button>
                </div>
              ) : (
                <Button type="button" disabled={working} onClick={() => void make()}>
                  {working ? <Loader2Icon className="animate-spin" /> : null}
                  Make a key
                </Button>
              )}
            </div>
            {fresh ? <FreshKey value={fresh} /> : null}
          </div>
        )}
      </CollapsibleSettingsCard>

      <QuestionDropdown
        open={asking === "new"}
        onOpenChange={(open) => {
          if (!open) setAsking(null)
        }}
        title="Make a new key?"
        description="The key Claude has now stops working at once. Claude can't reach your drafts until the new one is pasted in its place."
        confirmLabel="Make a new key"
        loading={working}
        onConfirm={() => void make()}
      />
      <QuestionDropdown
        open={asking === "off"}
        onOpenChange={(open) => {
          if (!open) setAsking(null)
        }}
        title="Switch off Claude's key?"
        description="Claude can't reach your drafts from then on. What Claude has saved stays. You can make another key at any time."
        confirmLabel="Switch off"
        loading={working}
        onConfirm={() => void switchOff()}
      />
    </CardGroup>
  )
}

/** The key, the one time it is shown. */
function FreshKey({ value }: { value: string }) {
  const { copied, flash } = useCopiedFlash()
  return (
    <div className="grid gap-2">
      <FieldLabel
        htmlFor="content-claude-key-value"
        hint="Paste it into the file apps/content/.env.local.claude, on a line of its own. Don't paste it into a chat."
      >
        Copy this key now. It is shown only once.
      </FieldLabel>
      <div className="flex gap-2">
        <Input
          id="content-claude-key-value"
          className="min-w-0 font-mono"
          readOnly
          value={value}
          onFocus={(event) => event.currentTarget.select()}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            void navigator.clipboard
              .writeText(value)
              .then(flash, () => showErrorToast("The key could not be copied. Select it and copy it instead."))
          }
        >
          <CopyLabel label="Copy" copied={copied} />
        </Button>
      </div>
    </div>
  )
}
