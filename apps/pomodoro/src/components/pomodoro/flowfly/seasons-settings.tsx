import * as React from "react"
import { CalendarDaysIcon, PlusIcon, Trash2Icon } from "lucide-react"

import type { SettingSave } from "@/components/pomodoro/flowfly/app-setting-saves"
import { DropdownView } from "@/components/shared/dropdown-view"
import { MenuBand } from "@/components/shared/notes/menu-views"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { InlineError } from "@/components/ui/inline-error"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatShortDay } from "@/lib/format/calendar-day"
import { dropdownAction } from "@/lib/layout/dropdown-look"
import { freeChoices, seasonsProblem, type MediaSeason } from "@/lib/pomodoro/app-settings"
import type { MediaCatalog } from "@/lib/pomodoro/catalog"

function newSeason(): MediaSeason {
  const year = new Date().getUTCFullYear()
  return { id: crypto.randomUUID(), name: "", starts: `${year}-12-01`, ends: `${year}-12-31`, sound: null, background: null }
}

/** Why a list of seasons cannot be saved, or null. */
function refusalOf(seasons: MediaSeason[]) {
  if (seasons.some((season) => !season.name.trim())) return "Give every season a name."
  return seasonsProblem(seasons)
}

/** The seasons, in the left ⋮ under a back arrow: each folds under its own name. */
export function SeasonsView({
  seasons: stored,
  catalog,
  save,
  onLeave,
}: {
  seasons: MediaSeason[]
  catalog: MediaCatalog
  save: SettingSave
  onLeave: () => void
}) {
  // A list that can't be saved yet, such as a season with no name, is only here.
  const [draft, setDraft] = React.useState<MediaSeason[] | null>(null)
  const seasons = draft ?? stored
  const problem = refusalOf(seasons)
  const change = (next: MediaSeason[], typing: boolean) => {
    const refusal = refusalOf(next)
    setDraft(refusal ? next : null)
    if (refusal) save.refuse("media.seasons", refusal)
    else if (typing) save.soon("media.seasons", next)
    else void save.now("media.seasons", next)
  }
  return (
    <DropdownView
      title="Seasons"
      tip="A sound and background that replace the defaults between two dates, such as a snowy background through December. Members who picked their own are not touched."
      flush
      dirty={problem !== null}
      onLeave={() => {
        save.flush("media.seasons")
        onLeave()
      }}
      footer={
        <Button type="button" variant="ghost" className={dropdownAction} onClick={() => change([...seasons, newSeason()], false)}>
          <PlusIcon />
          New season
        </Button>
      }
    >
      {problem ? (
        <div className="border-b p-3">
          <InlineError>Not saved. {problem}</InlineError>
        </div>
      ) : null}
      {seasons.length === 0 ? <p className="p-3 text-sm text-muted-foreground">No seasons yet.</p> : null}
      {seasons.map((season) => (
        <SeasonBand
          key={season.id}
          season={season}
          catalog={catalog}
          onChange={(patch, typing) =>
            change(
              seasons.map((item) => (item.id === season.id ? { ...item, ...patch } : item)),
              typing
            )
          }
          onLeave={() => save.flush("media.seasons")}
          onRemove={() =>
            change(
              seasons.filter((item) => item.id !== season.id),
              false
            )
          }
        />
      ))}
    </DropdownView>
  )
}

function SeasonBand({
  season,
  catalog,
  onChange,
  onLeave,
  onRemove,
}: {
  season: MediaSeason
  catalog: MediaCatalog
  /** `typing` waits for the last key; a pick saves at once. */
  onChange: (patch: Partial<MediaSeason>, typing: boolean) => void
  onLeave: () => void
  onRemove: () => void
}) {
  const id = React.useId()
  const dated = season.starts && season.ends ? `${formatShortDay(season.starts)} to ${formatShortDay(season.ends)}` : undefined
  return (
    <MenuBand
      storageId={`pomodoro-season-${season.id}`}
      icon={<CalendarDaysIcon />}
      title={season.name.trim() || "New season"}
      tip={dated}
      form
      openWhen={!season.name.trim()}
    >
      <div className="grid gap-2">
        <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
        <Input
          id={`${id}-name`}
          maxLength={60}
          value={season.name}
          placeholder="Winter"
          aria-invalid={!season.name.trim() || undefined}
          onChange={(event) => onChange({ name: event.target.value }, true)}
          onBlur={onLeave}
        />
      </div>
      {(["starts", "ends"] as const).map((end) => (
        <div key={end} className="grid gap-2">
          <FieldLabel htmlFor={`${id}-${end}`}>{end === "starts" ? "Starts" : "Ends"}</FieldLabel>
          <Input id={`${id}-${end}`} type="date" required value={season[end]} onChange={(event) => event.target.value && onChange({ [end]: event.target.value }, true)} onBlur={onLeave} />
        </div>
      ))}
      <SeasonPick id={`${id}-sound`} label="Sound" value={season.sound} options={freeChoices(catalog, "sound", "Keep the default sound")} onPick={(sound) => onChange({ sound }, false)} />
      <SeasonPick
        id={`${id}-background`}
        label="Background"
        value={season.background}
        options={freeChoices(catalog, "background", "Keep the default background")}
        onPick={(background) => onChange({ background }, false)}
      />
      <Button type="button" variant="outline" size="sm" className="justify-self-end" onClick={onRemove}>
        <Trash2Icon />
        Remove season
      </Button>
    </MenuBand>
  )
}

function SeasonPick({
  id,
  label,
  value,
  options,
  onPick,
}: {
  id: string
  label: string
  value: string | null
  options: { value: string; label: string }[]
  onPick: (value: string | null) => void
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value ?? "none"} onValueChange={(next) => onPick(next === "none" ? null : next)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="No longer free" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
