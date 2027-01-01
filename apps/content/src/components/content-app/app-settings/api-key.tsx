import * as React from "react"
import { EyeIcon, EyeOffIcon, Loader2Icon } from "lucide-react"

import { SettingBoxRow, type RowValue } from "@/components/content-app/app-settings/setting-rows"
import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import type { AppSetting } from "@/lib/content-app/app-settings"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

/** What the page may know about a key: never the key, only its last four characters. */
export type KeyStatus = {
  configured: boolean
  maskedKey: string | null
  unreadable: boolean
}

/** One company's key: its words and its server calls. */
export type ApiKeyProps = {
  storageId: string
  /** The box's name, when a page holds more than one key. */
  label?: string
  /** The company's name in the messages, such as "Pexels". */
  company: string
  /** What a missing key stops, such as "Photo search needs one." */
  notSet: string
  /** Under the box: where to get a key, with its link, and what it costs. */
  help?: React.ReactNode
  /** What removing the key stops, in the question asked first. */
  removeWarning: string
  load: () => Promise<KeyStatus>
  save: (apiKey: string) => Promise<KeyStatus>
  remove: () => Promise<KeyStatus>
  /**
   * A working key may come back with its own words, such as whose account
   * answered. Absent for a key the server can't try, such as one limited to
   * this site's address, which then has no Test button.
   */
  test?: (apiKey?: string) => Promise<{ ok: true; message?: string } | { ok: false; message: string }>
  errorMessage: (error: unknown) => string
  /**
   * The saved key in full, asked for only when the eye beside it is clicked.
   * Absent on most keys, which are never shown again; Numbers' two have one
   * (Numbers task, part 2: "shown after pressing the eye").
   */
  reveal?: () => Promise<string>
}

/** A pasted key saves itself this long after the last edit. */
const SAVE_DELAY_MS = 1200

/** What a saved key's field shows while it is not being edited. */
const SAVED_SENTINEL = "••••••••••••"

/**
 * Each key's status as last read or saved, held for the life of the page, so
 * coming back to it draws at once instead of reading again.
 */
const held = new Map<string, KeyStatus>()

type KeyRead = {
  status: KeyStatus | null
  error: string | null
  retry: () => void
  set: (next: KeyStatus) => void
}

function useKeyStatus({ storageId, load, errorMessage }: Pick<ApiKeyProps, "storageId" | "load" | "errorMessage">): KeyRead {
  const [status, setStatus] = React.useState<KeyStatus | null>(held.get(storageId) ?? null)
  const [error, setError] = React.useState<string | null>(null)
  const [reloads, setReloads] = React.useState(0)
  React.useEffect(() => {
    if (held.has(storageId)) return
    let cancelled = false
    load()
      .then((loaded) => {
        held.set(storageId, loaded)
        if (!cancelled) setStatus(loaded)
      })
      .catch((failure) => {
        if (!cancelled) setError(errorMessage(failure))
      })
    return () => {
      cancelled = true
    }
  }, [reloads, storageId, load, errorMessage])
  return {
    status,
    error,
    retry: () => {
      setError(null)
      setReloads((count) => count + 1)
    },
    set: (next) => {
      held.set(storageId, next)
      setStatus(next)
    },
  }
}

/** A key on its own row of the ⋮, which drops its box: "Set ••••1a2b", or "Not set". */
export function ApiKeyRow({
  setting,
  icon,
  open,
  onOpenChange,
  ...key
}: ApiKeyProps & { setting: AppSetting; icon: React.ReactNode; open: boolean; onOpenChange: (open: boolean) => void }) {
  const read = useKeyStatus(key)
  const row: RowValue = read.error
    ? { failed: read.retry }
    : !read.status
      ? { reading: true }
      : read.status.unreadable
        ? { value: "Paste it again", empty: true }
        : read.status.configured
          ? { value: read.status.maskedKey ?? "Set" }
          : { value: "Not set", empty: true }
  return (
    <SettingBoxRow setting={setting} icon={icon} row={row} open={open} onOpenChange={onOpenChange}>
      {read.status ? <KeyBox {...key} status={read.status} setStatus={read.set} /> : null}
    </SettingBoxRow>
  )
}

/** A key among other fields, inside a setting's own view. */
export function ApiKeyField(key: ApiKeyProps) {
  const read = useKeyStatus(key)
  if (read.error) return <ErrorRow message={read.error} onRetry={read.retry} />
  if (!read.status) return <LoadingRow label="Checking for a saved key" />
  return <KeyBox {...key} status={read.status} setStatus={read.set} />
}

/**
 * A company's API key, such as Pexels for carousel photos or Sync Labs for
 * lips. Pasting it saves it, scrambled, with no button. The browser only ever
 * sees its last four characters.
 */
function KeyBox({
  storageId,
  label = "API key",
  company,
  notSet,
  help,
  removeWarning,
  status,
  setStatus,
  save: saveKey,
  remove: removeKey,
  test: testKey,
  errorMessage,
  reveal,
}: Omit<ApiKeyProps, "load"> & { status: KeyStatus; setStatus: (next: KeyStatus) => void }) {
  const [draft, setDraft] = React.useState("")
  const [editing, setEditing] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [running, setRunning] = React.useState<"test" | "remove" | null>(null)
  const [verdict, setVerdict] = React.useState("")
  const [removing, setRemoving] = React.useState(false)
  // The key in full while the eye is open; never kept past this box.
  const [shown, setShown] = React.useState<string | null>(null)
  const [revealing, setRevealing] = React.useState(false)
  const setSaveStatus = useReportedSaveStatus()
  const typing = useSaveAfterTyping(SAVE_DELAY_MS)

  // `value` rides in as an argument: the timer saves exactly what was typed
  // when it was set.
  async function save(value: string) {
    const key = value.trim()
    if (!key) return
    setSaving(true)
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      setStatus(await saveKey(key))
      // A newer edit stays in the field and saves itself in turn.
      setDraft((current) => (current === value ? "" : current))
      setSaveStatus("saved")
    } catch (error) {
      // What was typed stays, so a refused save loses nothing.
      setSaveStatus("idle")
      showErrorToast(errorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  function flushSave() {
    // While one is on its way, a newer edit keeps its own turn.
    if (saving) return
    typing.cancel()
    if (draft.trim()) void save(draft)
  }

  async function test() {
    setRunning("test")
    setVerdict("")
    dismissErrorToast()
    try {
      if (!testKey) return
      const result = await testKey(draft.trim() || undefined)
      setVerdict(result.ok ? (result.message ?? `${company} answered. The key works.`) : result.message)
    } catch (error) {
      showErrorToast(errorMessage(error))
    } finally {
      setRunning(null)
    }
  }

  async function toggleShown() {
    if (shown !== null || !reveal) {
      setShown(null)
      return
    }
    setRevealing(true)
    try {
      setShown(await reveal())
    } catch (error) {
      showErrorToast(errorMessage(error))
    } finally {
      setRevealing(false)
    }
  }

  async function remove() {
    setRunning("remove")
    dismissErrorToast()
    try {
      setStatus(await removeKey())
      setShown(null)
      setVerdict("")
      setRemoving(false)
    } catch (error) {
      showErrorToast(errorMessage(error))
    } finally {
      setRunning(null)
    }
  }

  const showSentinel = !draft && !editing && status.configured

  return (
    <>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <FieldLabel
            htmlFor={`${storageId}-input`}
            hint={
              reveal
                ? "Pasting a key saves it by itself. It is scrambled before it is stored, and shown again only when the eye is clicked."
                : "Pasting a key saves it by itself. It is scrambled before it is stored, and only its last four characters are ever shown again."
            }
          >
            {label}
          </FieldLabel>
          <span className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
            {status.unreadable ? (
              "Saved, but unreadable. Paste it again."
            ) : status.configured ? (
              <>
                <span className={shown === null ? undefined : "font-mono break-all text-foreground"}>{shown ?? `Set ${status.maskedKey}`}</span>
                {reveal ? (
                  <Hint label={shown === null ? "Show the key" : "Hide the key"}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={revealing}
                      aria-label={shown === null ? "Show the key" : "Hide the key"}
                      onClick={() => void toggleShown()}
                    >
                      {revealing ? <Loader2Icon className="animate-spin" /> : shown === null ? <EyeIcon /> : <EyeOffIcon />}
                    </Button>
                  </Hint>
                ) : null}
              </>
            ) : (
              `Not set. ${notSet}`
            )}
          </span>
        </div>
        <div className="grid gap-2">
          <Input
            id={`${storageId}-input`}
            type="password"
            autoComplete="off"
            maxLength={200}
            placeholder={`Paste your ${company} API key`}
            value={showSentinel ? SAVED_SENTINEL : draft}
            onFocus={() => setEditing(true)}
            onBlur={() => {
              setEditing(false)
              flushSave()
            }}
            onChange={(event) => {
              const value = event.target.value
              setDraft(value)
              setVerdict("")
              if (value.trim()) typing.later(() => void save(value))
              else typing.cancel()
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") flushSave()
            }}
          />
          <div className="flex flex-wrap gap-2 empty:hidden">
            {testKey ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={running !== null}
                onClick={() => void test()}
              >
                {running === "test" ? <Loader2Icon className="size-4 animate-spin" /> : null}
                Test this key
              </Button>
            ) : null}
            {status.configured || status.unreadable ? (
              // Remove waits out a save in flight, so the two never race.
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={running !== null || saving}
                onClick={() => setRemoving(true)}
              >
                Remove
              </Button>
            ) : null}
          </div>
        </div>
        {verdict ? (
          <p role="status" className="text-sm text-muted-foreground">
            {verdict}
          </p>
        ) : null}
        {help ? <p className="text-xs text-muted-foreground">{help}</p> : null}
      </div>

      <QuestionDropdown
        open={removing}
        onOpenChange={(open) => {
          if (!open) setRemoving(false)
        }}
        title={`Remove the ${company} key?`}
        description={removeWarning}
        confirmLabel="Remove key"
        loading={running === "remove"}
        onConfirm={() => void remove()}
      />
    </>
  )
}
