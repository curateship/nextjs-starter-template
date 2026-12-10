import * as React from "react"
import { HistoryIcon } from "lucide-react"

import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  getProfileErrorMessage,
  loadProfileHistory,
  saveProfile,
  type HistoryEntry,
  type ProfilesPage,
} from "@/lib/api/browser/profiles"
import { proxyPicks } from "@/lib/browser/proxy-picks"
import { EVENT_WORDS, RUN_ENDINGS } from "@/lib/browser/wording"
import { formatDateTime, formatDuration } from "@/lib/format/format-time"
import { showErrorToast } from "@/lib/toast/error-toast"

/** The value a Select uses for "none", since an item cannot be empty. */
const NONE = "none"

type Form = { name: string; proxyId: string; folderId: string; labelId: string; tags: string }

const EMPTY: Form = { name: "", proxyId: NONE, folderId: NONE, labelId: NONE, tags: "" }

const orNull = (value: string) => (value === NONE ? null : value)

/**
 * New profile, under the Profiles header's button, in the shell's
 * `NewRecordDropdown` (Tyler, 9 Dec 2026: "Both become popovers"): the name
 * first, then the proxy and folder, then the label and tags, and Create
 * profile at the bottom right. Clicking away keeps what was typed. The
 * proxies are listed Good first with their grade and country, and none that
 * is Bad. Notes, and everything a profile has once it exists, are on its
 * right panel (`ProfileRecord`).
 */
export function NewProfileDropdown({
  open,
  onOpenChange,
  page,
  trigger,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  page: Pick<ProfilesPage, "proxies" | "folders" | "labels">
  trigger: React.ReactNode
  onSaved: (id: string) => Promise<void>
}) {
  const [form, setForm] = React.useState(EMPTY)
  const [saving, setSaving] = React.useState(false)
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value }))
  const picks = proxyPicks(
    page.proxies.map((proxy) => ({ ...proxy, country: proxy.lastTestResult?.country || proxy.country })),
    null
  )

  async function create() {
    setSaving(true)
    try {
      const { id } = await saveProfile(null, {
        name: form.name,
        proxyId: orNull(form.proxyId),
        notes: "",
        folderId: orNull(form.folderId),
        labelId: orNull(form.labelId),
        tags: form.tags.split(","),
      })
      setForm(EMPTY)
      onOpenChange(false)
      await onSaved(id)
    } catch (error) {
      showErrorToast(getProfileErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <NewRecordDropdown
      label="New profile"
      open={open}
      onOpenChange={onOpenChange}
      submitLabel="Create profile"
      busy={saving}
      onSubmit={() => void create()}
      trigger={trigger}
      wide
    >
      <div className="grid gap-2">
        <Label htmlFor="new-profile-name">Name</Label>
        <Input id="new-profile-name" autoFocus value={form.name} placeholder="Main" onChange={(event) => set("name", event.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="new-profile-proxy">Proxy</Label>
          <Select value={form.proxyId} onValueChange={(value) => set("proxyId", value)}>
            <SelectTrigger id="new-profile-proxy" className="w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>This computer&apos;s own address</SelectItem>
              {picks.map((pick) => (
                <SelectItem key={pick.value} value={pick.value}>
                  {pick.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="new-profile-folder">Folder</Label>
          <Select value={form.folderId} onValueChange={(value) => set("folderId", value)}>
            <SelectTrigger id="new-profile-folder" className="w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>No folder</SelectItem>
              {page.folders.map((folder) => (
                <SelectItem key={folder.id} value={folder.id}>
                  {folder.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="new-profile-label">Label</Label>
          <Select value={form.labelId} onValueChange={(value) => set("labelId", value)}>
            <SelectTrigger id="new-profile-label" className="w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>No label</SelectItem>
              {page.labels.map((label) => (
                <SelectItem key={label.id} value={label.id}>
                  {label.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="new-profile-tags">Tags</Label>
          <Input id="new-profile-tags" value={form.tags} placeholder="warm, us-east" onChange={(event) => set("tags", event.target.value)} />
        </div>
      </div>
    </NewRecordDropdown>
  )
}

/**
 * Every run of the profile's browser and everything else that happened to it,
 * newest first: when each run opened, how long it lasted, how it ended, and
 * why when there is a reason.
 */
export function ProfileHistory({ profileId }: { profileId: string }) {
  const [state, setState] = React.useState<{
    entries: HistoryEntry[] | null
    error: string | null
  }>({ entries: null, error: null })
  const [attempt, setAttempt] = React.useState(0)

  React.useEffect(() => {
    let live = true
    loadProfileHistory(profileId).then(
      (entries) => {
        if (live) setState({ entries, error: null })
      },
      (error: unknown) => {
        if (live) setState({ entries: null, error: getProfileErrorMessage(error) })
      }
    )
    return () => {
      live = false
    }
  }, [profileId, attempt])

  // The card stays while the history is read, or could not be, as the right panel's other cards do.
  const frame = (children: React.ReactNode, meta?: number) => (
    <PanelCard icon={<HistoryIcon />} storageId="promo-profile-history" title="History" meta={meta}>
      {children}
    </PanelCard>
  )
  if (state.error) return frame(<ErrorRow message={state.error} onRetry={() => setAttempt((count) => count + 1)} />)
  if (!state.entries) return frame(<LoadingRow label="Reading the history" />)
  if (!state.entries.length) return frame(<p className="text-sm text-muted-foreground">This profile&apos;s browser has never been opened.</p>)

  return frame(
    <ol className="grid gap-3">
        {state.entries.map((entry) => (
          <li key={entry.id} className="grid gap-0.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-medium">
                {entry.kind === "run" ? RUN_ENDINGS[entry.ending] ?? entry.ending : EVENT_WORDS[entry.kind]}
                {entry.kind === "run" && entry.newBuild ? (
                  <span className="font-normal text-muted-foreground"> · First run on a new browser build</span>
                ) : null}
              </span>
              <span className="text-xs text-muted-foreground">{formatDateTime(entry.at)}</span>
            </div>
            {entry.kind === "run" ? (
              <span className="text-xs text-muted-foreground">
                {[
                  entry.endedAt
                    ? `Ran for ${formatDuration(new Date(entry.endedAt).getTime() - new Date(entry.at).getTime())}`
                    : entry.ending === "running" || entry.ending === "opening"
                      ? "Still running"
                      : "",
                  entry.reason,
                ]
                  .filter(Boolean)
                  .join(". ")}
              </span>
            ) : entry.detail ? (
              <span className="text-xs text-muted-foreground">{entry.detail}</span>
            ) : null}
          </li>
        ))}
    </ol>,
    state.entries.length
  )
}
