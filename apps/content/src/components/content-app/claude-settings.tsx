import * as React from "react"
import { Loader2Icon } from "lucide-react"

import type { SettingFrame } from "@/components/content-app/app-settings/setting-rows"
import { CopyLabel } from "@/components/content-app/copy-label"
import { useCopiedFlash } from "@/components/content-app/use-copied-flash"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import { Button } from "@/components/ui/button"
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
 * Claude in the ⋮ of Projects (`workspace/docs/claude-key.md`): the key Claude Code
 * edits drafts with. It is shown once, in the box under the words, and is
 * gone for good when it is left, because only its hash is kept.
 *
 * It draws its own view, so its buttons are in the view's grey footer (Tyler,
 * 1 Jan 2027: "make sure bottom buttons in the 3 dot dropdown are in the
 * footer"). While the key is read, or could not be, there is no footer.
 */
export default function ClaudeSettings({ frame }: { frame: SettingFrame }) {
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

  const buttons =
    loadError || status === undefined ? null : status ? (
      <>
        <Button type="button" variant="outline" size="sm" disabled={working} onClick={() => setAsking("new")}>
          Make a new key
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={working} onClick={() => setAsking("off")}>
          Switch off
        </Button>
      </>
    ) : (
      <Button type="button" size="sm" disabled={working} onClick={() => void make()}>
        {working ? <Loader2Icon className="animate-spin" /> : null}
        Make a key
      </Button>
    )

  return (
    <DropdownView {...frame} footer={buttons}>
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
        <>
          <p className="min-w-0 text-sm text-muted-foreground">
            {status
              ? `Made ${editedWhen(status.made_at)}. ${status.last_used_at ? `Last used ${editedWhen(status.last_used_at)}.` : "Not used yet."}`
              : "No key yet, so Claude can't reach your drafts."}
          </p>
          {fresh ? <FreshKey value={fresh} /> : null}
        </>
      )}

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
    </DropdownView>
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
