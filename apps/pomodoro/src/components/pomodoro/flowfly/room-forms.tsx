import * as React from "react"

import { CheckedField } from "@/components/pomodoro/flowfly/flowfly-forms"
import { RhythmMinutesFields } from "@/components/pomodoro/rhythm-minutes-fields"
import { SettingsSwitchRow } from "@/components/settings/settings-switch-row"
import { FormButtons } from "@/components/shared/clicked-dropdown"
import { DropdownView } from "@/components/shared/dropdown-view"
import type { ActionView } from "@/components/shared/record-footer"
import { ErrorRow } from "@/components/ui/error-row"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { LoadingRow } from "@/components/ui/loading-row"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  getRoomsAdminErrorMessage,
  loadPomodoroRoom,
  savePomodoroRoom,
  type AdminRoomItem,
  type RoomPreset,
  type RoomPresetPayload,
} from "@/lib/api/pomodoro/admin-rooms"
import { countPomodoroLiveRooms, getSafetyErrorMessage, messagePomodoroLiveRooms } from "@/lib/api/pomodoro/admin-safety"
import { plural } from "@/lib/format/plural"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import type { MediaCatalog } from "@/lib/pomodoro/catalog"
import { catalogTags } from "@/lib/pomodoro/media-pool"

/**
 * The rooms admin's forms (admin task 04), each dropped from the button that
 * opened it: a room's own settings, a house preset hosts pick from, and one
 * line to every live room. See `workspace/docs/rooms-admin.md`.
 */

/** A refused pair names its own problem; anything else goes through the lookup. */
export function roomErrorMessage(error: unknown) {
  const text = error instanceof Error ? error.message : ""
  const marker = "ROOM_PAIR_REJECTED: "
  const at = text.indexOf(marker)
  return at >= 0 ? text.slice(at + marker.length) : getRoomsAdminErrorMessage(error)
}

type Choice = { value: string; label: string }
const named = (item: { label: string; locked?: boolean }) => `${item.label}${item.locked ? " · Pro" : ""}`

/** One sound, shuffle, or one tag: the same choices a host has (`rooms-page.tsx`). */
export const soundChoices = (catalog: MediaCatalog): Choice[] => [
  { value: "shuffle", label: "Shuffle every sound" },
  ...catalogTags(catalog.sounds).map(({ tag }) => ({ value: `tags:${tag}`, label: `Only ${tag} sounds` })),
  ...catalog.sounds.map((item) => ({ value: `curated:${item.key}`, label: named(item) })),
]

export const backgroundChoices = (catalog: MediaCatalog): Choice[] => [
  { value: "shuffle", label: "Shuffle every background" },
  ...catalogTags(catalog.themes).map(({ tag }) => ({ value: `tags:${tag}`, label: `Only ${tag} backgrounds` })),
  ...catalog.themes.map((item) => ({ value: `scene:${item.key}`, label: named(item) })),
]

/** A preset may leave the pair to the host. */
export const LEFT_TO_HOST: Choice = { value: "none", label: "Left to the host" }

function PairField({ label, value, choices, onPick }: { label: string; value: string; choices: Choice[]; onPick: (value: string) => void }) {
  const id = React.useId()
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} onValueChange={onPick}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          {choices.map((choice) => (
            <SelectItem key={choice.value} value={choice.value}>
              {choice.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** What a room and a preset are both asked for. An empty sound or background is left to the host. */
type Setup = {
  name: string
  focusMinutes: number
  shortBreakMinutes: number
  longBreakMinutes: number
  autoStart: boolean
  sound: string
  background: string
}

function SetupFields<Draft extends Setup>({
  draft,
  set,
  nameMax,
  nameExample,
  problem,
  catalog,
  optional = false,
  children,
}: {
  draft: Draft
  set: (patch: Partial<Setup>) => void
  nameMax: number
  nameExample?: string
  problem: string | null
  catalog: MediaCatalog
  optional?: boolean
  /** More fields, right under the name. */
  children?: React.ReactNode
}) {
  const id = React.useId()
  const left = optional ? [LEFT_TO_HOST] : []
  return (
    <>
      <CheckedField label="Name" problem={problem}>
        {(field) => (
          <Input
            {...field}
            autoComplete="off"
            maxLength={nameMax}
            value={draft.name}
            placeholder={nameExample}
            onChange={(event) => set({ name: event.target.value })}
          />
        )}
      </CheckedField>
      {children}
      <RhythmMinutesFields
        idPrefix={id}
        className="grid grid-cols-3 items-end gap-2"
        focusMinutes={draft.focusMinutes}
        shortBreakMinutes={draft.shortBreakMinutes}
        longBreakMinutes={draft.longBreakMinutes}
        onFocusMinutes={(focusMinutes) => set({ focusMinutes })}
        onShortBreakMinutes={(shortBreakMinutes) => set({ shortBreakMinutes })}
        onLongBreakMinutes={(longBreakMinutes) => set({ longBreakMinutes })}
      />
      <SettingsSwitchRow
        id={`${id}-auto`}
        checked={draft.autoStart}
        onCheckedChange={(autoStart) => set({ autoStart })}
        label="Starts by itself"
        hint="The next focus starts by itself after a break."
      />
      <PairField
        label="Sound"
        value={draft.sound || "none"}
        choices={[...left, ...soundChoices(catalog)]}
        onPick={(value) => set({ sound: value === "none" ? "" : value })}
      />
      <PairField
        label="Background"
        value={draft.background || "none"}
        choices={[...left, ...backgroundChoices(catalog)]}
        onPick={(value) => set({ background: value === "none" ? "" : value })}
      />
    </>
  )
}

/** A form's draft, with what is wrong with its name. */
function useSetupDraft<Draft extends Setup>(start: Draft) {
  const [draft, setDraft] = React.useState(start)
  const [problem, setProblem] = React.useState<string | null>(null)
  return {
    draft,
    problem,
    setProblem,
    dirty: JSON.stringify(draft) !== JSON.stringify(start),
    set: (patch: Partial<Draft>) => {
      setDraft((current) => ({ ...current, ...patch }))
      if ("name" in patch) setProblem(null)
    },
  }
}

type RoomDraft = Setup & { visibility: "public" | "unlisted"; featured: boolean }

const roomDraft = (room: AdminRoomItem): RoomDraft => ({
  name: room.name,
  visibility: room.visibility === "unlisted" ? "unlisted" : "public",
  focusMinutes: room.focusMinutes,
  shortBreakMinutes: room.shortBreakMinutes,
  longBreakMinutes: room.longBreakMinutes,
  autoStart: room.autoStart,
  sound: room.sound ?? "",
  background: room.background ?? "",
  featured: room.featuredAt !== null,
})

/** One thing about a room, changed from its Details. The rest is sent as it stands now. */
export async function saveRoomPart(id: string, part: Partial<RoomDraft>) {
  const { room } = await loadPomodoroRoom(id)
  await savePomodoroRoom({ id, ...roomDraft(room), ...part })
}

/** Everything about a room an admin can set. New minutes wait for the next phase, and the host is told in the bell. */
export function RoomSettingsView({ roomId, save, ...dropdown }: ActionView & { roomId: string; save: (job: () => Promise<unknown>) => Promise<unknown> }) {
  const read = useLoad(() => loadPomodoroRoom(roomId), getRoomsAdminErrorMessage, { keys: [roomId] })
  if (read.data) return <RoomSettingsForm {...dropdown} room={read.data.room} catalog={read.data.catalog} save={save} />
  return (
    <DropdownView title="Room settings" back={dropdown.back} onLeave={dropdown.onLeave}>
      {read.error ? <ErrorRow message={read.error} onRetry={read.retry} /> : <LoadingRow label="Loading the room…" />}
    </DropdownView>
  )
}

function RoomSettingsForm({
  room,
  catalog,
  save,
  back,
  onLeave,
  onClose,
}: ActionView & { room: AdminRoomItem; catalog: MediaCatalog; save: (job: () => Promise<unknown>) => Promise<unknown> }) {
  const [start] = React.useState(() => roomDraft(room))
  const { draft, set, dirty, problem, setProblem } = useSetupDraft(start)
  const [run, busy] = useAsyncAction(roomErrorMessage)
  const id = React.useId()
  const submit = () => {
    if (!draft.name.trim()) return setProblem("Give the room a name.")
    void run(async () => {
      await save(() => savePomodoroRoom({ id: room.id, ...draft }))
      onClose()
    })
  }
  return (
    <DropdownView
      title="Room settings"
      tip="New minutes apply from the next phase, so a focus under way keeps its time. The host is told."
      back={back}
      dirty={dirty}
      busy={busy}
      onLeave={onLeave}
      onSubmit={submit}
      footer={<FormButtons submitLabel="Save changes" busy={busy} onCancel={onLeave} />}
    >
      <SetupFields draft={draft} set={set} nameMax={80} problem={problem} catalog={catalog}>
        <PairField
          label="Who can find it"
          value={draft.visibility}
          choices={ROOM_VISIBILITY}
          onPick={(value) => set({ visibility: value === "unlisted" ? "unlisted" : "public" })}
        />
        <SettingsSwitchRow
          id={`${id}-featured`}
          checked={draft.featured}
          onCheckedChange={(featured) => set({ featured })}
          label="Featured"
          hint="It comes first on Browse rooms, with a label."
        />
      </SetupFields>
    </DropdownView>
  )
}

/** In the same words everywhere a room says who can find it. */
export const ROOM_VISIBILITY: Choice[] = [
  { value: "public", label: "Listed" },
  { value: "unlisted", label: "Invite link only" },
]

const EMPTY_PRESET: Setup = {
  name: "",
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  autoStart: false,
  sound: "",
  background: "",
}

/** A preset as it is sent. */
export const presetPayload = (preset: RoomPreset): RoomPresetPayload => ({
  id: preset.id,
  name: preset.name,
  focusMinutes: preset.focusMinutes,
  shortBreakMinutes: preset.shortBreakMinutes,
  longBreakMinutes: preset.longBreakMinutes,
  autoStart: preset.autoStart,
  sound: preset.sound,
  background: preset.background,
})

/**
 * A house preset: a named room setup hosts pick from above their own. Changing
 * one later does not change rooms already made from it.
 */
export function PresetView({
  preset,
  catalog,
  save,
  back,
  onLeave,
  onClose,
}: ActionView & {
  /** Left out for a new one. */
  preset?: RoomPreset
  catalog: MediaCatalog
  save: (payload: RoomPresetPayload) => Promise<unknown>
}) {
  const [start] = React.useState<Setup>(() =>
    preset ? { ...presetPayload(preset), sound: preset.sound ?? "", background: preset.background ?? "" } : EMPTY_PRESET
  )
  const { draft, set, dirty, problem, setProblem } = useSetupDraft(start)
  const [run, busy] = useAsyncAction(roomErrorMessage)
  const submit = () => {
    if (!draft.name.trim()) return setProblem("Give the preset a name.")
    void run(async () => {
      await save({ ...draft, id: preset?.id ?? null, sound: draft.sound || null, background: draft.background || null })
      onClose()
    })
  }
  return (
    <DropdownView
      title={preset ? "Change preset" : "New room preset"}
      tip="Hosts see it first in the Rhythm picker when they open a room."
      back={back}
      dirty={dirty}
      busy={busy}
      onLeave={onLeave}
      onSubmit={submit}
      footer={<FormButtons submitLabel={preset ? "Save changes" : "Create preset"} busy={busy} onCancel={onLeave} />}
    >
      <SetupFields draft={draft} set={set} nameMax={60} nameExample="Morning deep work" problem={problem} catalog={catalog} optional />
    </DropdownView>
  )
}

/**
 * One line pinned at the top of every live room's chat (admin task 05), signed
 * by the team with a STAFF label. The count is read as it opens, and a failed
 * one is said, so an old number is never passed off as current.
 */
export function MessageLiveRoomsView({ back, onLeave, onClose }: ActionView) {
  const [body, setBody] = React.useState("")
  const [problem, setProblem] = React.useState<string | null>(null)
  const [run, busy] = useAsyncAction(getSafetyErrorMessage)
  const { data: count, error } = useLoad(countPomodoroLiveRooms, getSafetyErrorMessage)
  const send = () => {
    if (!body.trim()) return setProblem("Write the message first.")
    // Without a count the server decides, and says the same if there is none.
    if (!error && count === 0) return setProblem("No room is open right now, so there is nobody to send it to.")
    void run(async () => {
      await messagePomodoroLiveRooms(body.trim())
      onClose()
    })
  }
  return (
    <DropdownView
      title="Message live rooms"
      tip="It is pinned at the top of the chat from Flowfly with a STAFF label, until the room ends or you delete it from that room's chat."
      back={back}
      dirty={body.trim() !== ""}
      busy={busy}
      onLeave={onLeave}
      onSubmit={send}
      footer={
        <FormButtons
          submitLabel={count && !error ? `Send to ${count.toLocaleString()} ${plural(count, "room", "rooms")}` : "Send"}
          busy={busy}
          onCancel={onLeave}
        />
      }
    >
      <CheckedField label="What every room reads" problem={problem}>
        {(field) => (
          <Textarea
            {...field}
            rows={3}
            maxLength={500}
            value={body}
            placeholder="Flowfly will be down for ten minutes at 9pm UTC."
            onChange={(event) => {
              setBody(event.target.value)
              setProblem(null)
            }}
          />
        )}
      </CheckedField>
      {error ? <p className="text-sm text-muted-foreground">The number of open rooms could not be read. It goes to every room open when you send it.</p> : null}
    </DropdownView>
  )
}
