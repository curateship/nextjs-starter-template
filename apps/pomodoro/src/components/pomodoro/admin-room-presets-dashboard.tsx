import * as React from "react"
import { ImageIcon, ListMusicIcon, MusicIcon, PlayIcon, PlusIcon, SettingsIcon, TimerIcon } from "lucide-react"

import { renameAction } from "@/components/pomodoro/flowfly/flowfly-forms"
import { useFlowflyTab } from "@/components/pomodoro/flowfly/flowfly-context"
import { deletesOf, FlowflyList, useFlowflyList } from "@/components/pomodoro/flowfly/flowfly-list"
import { FlowflyRecord } from "@/components/pomodoro/flowfly/flowfly-record"
import {
  backgroundChoices,
  LEFT_TO_HOST,
  presetPayload,
  PresetView,
  roomErrorMessage,
  soundChoices,
} from "@/components/pomodoro/flowfly/room-forms"
import { RHYTHM_MINUTES_MAX, RHYTHM_MINUTES_MIN } from "@/components/pomodoro/rhythm-minutes-fields"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { PropertyBoxRow, PropertyMenuRow } from "@/components/shared/property-rows"
import type { RecordAction } from "@/components/shared/record-footer"
import { NoneCell } from "@/components/shared/table-cells"
import { NumberField } from "@/components/ui/number-field"
import { deletePomodoroRoomPresets, savePomodoroRoomPreset, type RoomPreset, type RoomPresetPayload } from "@/lib/api/pomodoro/admin-rooms"
import { plural } from "@/lib/format/plural"
import type { PresetSortColumn } from "@/lib/pomodoro/admin-lists"
import type { FlowflyDataOf } from "@/lib/pomodoro/flowfly-load"
import { soundLabelFor, themeLabelFor } from "@/lib/pomodoro/media-pair"
import { showErrorToast } from "@/lib/toast/error-toast"

const PRESET_NAME_MAX = 60
const MINUTES = [
  ["focusMinutes", "Focus"],
  ["shortBreakMinutes", "Short break"],
  ["longBreakMinutes", "Long break"],
] as const

/**
 * Rooms → Room presets: house room setups (admin task 04), a name, a rhythm
 * and, if the admin wants, a sound and background. Hosts see them first in the
 * Rhythm picker when they open a room. A short list, so it is one page with no
 * search, in the order made until a heading is clicked. See
 * `workspace/docs/rooms-admin.md`.
 */
export function AdminRoomPresetsDashboard({ data: { presets, catalog } }: { data: FlowflyDataOf<"presets"> }) {
  const { adding, onAdding } = useFlowflyTab()
  const soundOf = (row: RoomPreset) => (row.sound ? (soundLabelFor(catalog, row.sound) ?? "A sound that is gone") : null)
  const backgroundOf = (row: RoomPreset) => (row.background ? (themeLabelFor(catalog, row.background) ?? "A background that is gone") : null)
  const rows = useSorted(presets, { sound: soundOf, background: backgroundOf })
  const state = useFlowflyList<RoomPreset>({
    noun: { one: "preset", many: "presets" },
    rows,
    nameOf: (row) => row.name,
    describeError: roomErrorMessage,
  })
  const { list, work } = state
  const deletes = deletesOf(state, {
    run: deletePomodoroRoomPresets,
    describe: (_rows, count) =>
      `Hosts stop seeing ${plural(count, "it", "them")} in the Rhythm picker. Rooms already made from ${plural(count, "it", "them")} are not changed.`,
  })
  const save = (row: RoomPreset, part: Partial<RoomPresetPayload>) =>
    work.work(row.id, () => savePomodoroRoomPreset({ ...presetPayload(row), ...part }))
  const set = (row: RoomPreset, part: Partial<RoomPresetPayload>) => work.act(row.id, () => savePomodoroRoomPreset({ ...presetPayload(row), ...part }))

  const actionsOf = (row: RoomPreset): RecordAction[] => [
    {
      tick: "change",
      label: "Change preset",
      short: "Change",
      icon: SettingsIcon,
      view: (dropdown) => <PresetView {...dropdown} preset={row} catalog={catalog} save={(payload) => save(row, payload)} />,
    },
    renameAction({ name: row.name, noun: "preset", max: PRESET_NAME_MAX, save: (name) => save(row, { name }), describeError: roomErrorMessage }),
    deletes.one(row),
  ]

  return (
    <>
      <FlowflyList<RoomPreset, PresetSortColumn>
        state={state}
        title="Preset"
        icon={ListMusicIcon}
        searchLabel={null}
        primary={
          <DashboardToolbarButton type="button" aria-label="New room preset" onClick={() => onAdding("presets")}>
            <PlusIcon className="size-4" />
            <span className="@max-3xl:sr-only">New preset</span>
          </DashboardToolbarButton>
        }
        words={["name", "sound", "background"]}
        main={{ key: "name", label: "Preset", cell: (row) => ({ name: row.name }) }}
        columns={[
          { key: "focus", label: "Focus", cell: (row) => `${row.focusMinutes} min` },
          { key: "short", label: "Short break", className: "hidden md:hidden @lg:table-cell", cell: (row) => `${row.shortBreakMinutes} min` },
          { key: "long", label: "Long break", className: "hidden md:hidden @2xl:table-cell", cell: (row) => `${row.longBreakMinutes} min` },
          { key: "auto", label: "Starts by itself", className: "hidden md:hidden @4xl:table-cell", cell: (row) => (row.autoStart ? "Yes" : "No") },
          {
            key: "sound",
            label: "Sound",
            className: "hidden md:hidden @5xl:table-cell",
            cell: (row) => <span className="block max-w-40 truncate">{soundOf(row) ?? <NoneCell />}</span>,
          },
          {
            key: "background",
            label: "Background",
            className: "hidden md:hidden @6xl:table-cell",
            cell: (row) => <span className="block max-w-40 truncate">{backgroundOf(row) ?? <NoneCell />}</span>,
          },
        ]}
        actions={actionsOf}
        bulk={{ actions: [deletes.ticked()] }}
        record={(row) => (
          <FlowflyRecord
            key={row.id}
            kind="preset"
            noun="preset"
            avatar={<ListMusicIcon aria-hidden />}
            title={row.name}
            defaults={["change"]}
            actions={actionsOf(row)}
            onRename={async (name) => {
              try {
                await save(row, { name })
              } catch (error) {
                showErrorToast(roomErrorMessage(error))
                throw error
              }
            }}
          >
            {MINUTES.map(([key, label]) => (
              <MinutesRow key={key} label={label} minutes={row[key]} onSave={(minutes) => set(row, { [key]: minutes })} />
            ))}
            <PropertyMenuRow
              icon={<PlayIcon />}
              label="Starts by itself"
              value={row.autoStart ? "Yes" : "No"}
              options={[
                { value: "yes", label: "Yes" },
                { value: "no", label: "No" },
              ]}
              selected={row.autoStart ? "yes" : "no"}
              onPick={(next) => set(row, { autoStart: next === "yes" })}
            />
            <PropertyMenuRow
              icon={<MusicIcon />}
              label="Sound"
              value={soundOf(row) ?? "None"}
              tone={row.sound ? "plain" : "empty"}
              options={[LEFT_TO_HOST, ...soundChoices(catalog)]}
              selected={row.sound ?? "none"}
              onPick={(next) => set(row, { sound: next === "none" ? null : next })}
            />
            <PropertyMenuRow
              icon={<ImageIcon />}
              label="Background"
              value={backgroundOf(row) ?? "None"}
              tone={row.background ? "plain" : "empty"}
              options={[LEFT_TO_HOST, ...backgroundChoices(catalog)]}
              selected={row.background ?? "none"}
              onPick={(next) => set(row, { background: next === "none" ? null : next })}
            />
          </FlowflyRecord>
        )}
        empty="No presets yet."
      />
      {adding === "presets" ? (
        <ViewDropdown
          label="New room preset"
          onClose={() => onAdding(null)}
          view={(dropdown) => (
            <PresetView
              {...dropdown}
              catalog={catalog}
              save={async (payload) => {
                const { id } = await savePomodoroRoomPreset(payload)
                await work.refresh()
                list.open(id)
              }}
            />
          )}
        />
      ) : null}
    </>
  )
}

/** One length of the rhythm, in a small box that saves as it shuts. */
function MinutesRow({ label, minutes, onSave }: { label: string; minutes: number; onSave: (minutes: number) => void }) {
  const [draft, setDraft] = React.useState(minutes)
  const id = React.useId()
  return (
    <PropertyBoxRow
      icon={<TimerIcon />}
      label={label}
      value={`${minutes} min`}
      onOpenChange={(open) => {
        if (open) setDraft(minutes)
        else if (draft !== minutes) onSave(draft)
      }}
    >
      <NumberField id={id} label={`${label} minutes`} value={draft} min={RHYTHM_MINUTES_MIN} max={RHYTHM_MINUTES_MAX} onChange={setDraft} />
    </PropertyBoxRow>
  )
}

/** The presets in the order of the heading clicked. The list is always whole, so it is sorted here. */
function useSorted(presets: readonly RoomPreset[], words: { sound: (row: RoomPreset) => string | null; background: (row: RoomPreset) => string | null }) {
  const { search } = useFlowflyTab()
  if (!search.sort) return [...presets]
  const valueOf = (row: RoomPreset): string | number | null =>
    ({
      name: row.name.toLowerCase(),
      focus: row.focusMinutes,
      short: row.shortBreakMinutes,
      long: row.longBreakMinutes,
      auto: row.autoStart ? 1 : 0,
      sound: words.sound(row)?.toLowerCase() ?? null,
      background: words.background(row)?.toLowerCase() ?? null,
    })[search.sort as PresetSortColumn]
  const turn = search.direction === "asc" ? 1 : -1
  // An empty one comes last either way, as it does in the lists the server sorts.
  return [...presets].sort((a, b) => {
    const [one, other] = [valueOf(a), valueOf(b)]
    if (one === null || other === null) return Number(one === null) - Number(other === null)
    return (typeof one === "string" ? one.localeCompare(String(other)) : one - Number(other)) * turn
  })
}
