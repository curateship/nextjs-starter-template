import * as React from "react"
import { EyeIcon, ListChecksIcon, Trash2Icon } from "lucide-react"

import { ProjectSelect } from "@/components/content-app/channel-tracker/tally-parts"
import { FoldingMenu, MenuAction, MenuLine, MenuSection, useOpenSections } from "@/components/shared/folding-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { getIgResearchErrorMessage, saveResearchFn } from "@/lib/api/content-app/ig-research"
import type { ResearchSettings } from "@/lib/content-app/ig-research"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatCount } from "@/lib/viral/creators"
import { VIRAL_DAY_CHOICES, viralDayLabels, type ViralHiddenChannel, type ViralProjectItem } from "@/lib/viral/viral"

/** Saved 700ms after the last letter, and at once when a box is left. */
const SAVE_DELAY_MS = 700

type Part = "name" | "project" | "topic" | "days" | "views" | "score" | "spend" | "recheck" | "hidden"

/**
 * A research project's ⋮ (`workspace/docs/ig-research.md`), the header's one
 * ⋮ (Tyler, 1 Dec 2026: "The found videos header has two 2 dot dropdown
 * instead of one"): Select first while Found videos shows, then its settings
 * as folding rows that save themselves, then Delete. Name, Project, Your topic
 * while it is filed under no project, Posted within, Minimum plays, Minimum
 * score, the AI spend limit, Pause the daily re-check, the creators hidden
 * from it, and Delete. The sample has its name and Delete alone.
 */
export function ResearchMenu({
  project,
  projects,
  hidden,
  onSaved,
  onShowAgain,
  onDelete,
  select,
}: {
  project: ViralProjectItem
  projects: { id: string; name: string }[]
  hidden: ViralHiddenChannel[]
  /** A setting was saved: the screen reads itself again. */
  onSaved: () => void | Promise<void>
  onShowAgain: (channel: ViralHiddenChannel) => void
  onDelete: () => void
  /** Found videos' Select, which the list's own ⋮ held before the two became one. */
  select?: { on: boolean; onToggle: () => void } | null
}) {
  const [open, setOpen] = React.useState(false)
  const [shown, toggle] = useOpenSections<Part>()
  const { later } = useSaveAfterTyping(SAVE_DELAY_MS)

  const save = (settings: ResearchSettings & { days?: (typeof VIRAL_DAY_CHOICES)[number] }) => {
    saveResearchFn(project.id, settings)
      .then(() => onSaved())
      .catch((error: unknown) => showErrorToast(getIgResearchErrorMessage(error)))
  }
  const paused = project.paused_socials.includes("instagram")
  const projectName = project.content_project_name ?? "None"

  return (
    <FoldingMenu label="More for this research project" open={open} onOpenChange={setOpen}>
      {select ? (
        <MenuAction
          icon={<ListChecksIcon className="size-4" />}
          onClick={() => {
            setOpen(false)
            select.onToggle()
          }}
        >
          {select.on ? "Hide select" : "Select"}
        </MenuAction>
      ) : null}
      <MenuSection label="Name" value={project.name} open={shown.has("name")} onToggle={() => toggle("name")}>
        <TextSetting id="ig-research-menu-name" label="Name" start={project.name} max={200} required onSave={(name) => save({ name })} later={later} />
      </MenuSection>
      {project.sample ? null : (
        <>
          <MenuSection label="Project" value={projectName} open={shown.has("project")} onToggle={() => toggle("project")}>
            <div className="grid gap-2 px-2 pt-1 pb-2">
              <ProjectSelect id="ig-research-menu-project" value={project.content_project_id} projects={projects} onChange={(contentProjectId) => save({ contentProjectId })} />
              <p className="text-xs text-muted-foreground">Save to vault, Make a draft and Make a carousel go to this project, and scripts are written for its description.</p>
            </div>
          </MenuSection>
          {project.content_project_id ? null : (
            <MenuSection label="Your topic" value={project.topic || "None"} open={shown.has("topic")} onToggle={() => toggle("topic")}>
              <TextSetting id="ig-research-menu-topic" label="What you make, and for whom" start={project.topic} max={400} multiline onSave={(topic) => save({ topic })} later={later} />
            </MenuSection>
          )}
          <MenuSection label="Posted within" value={viralDayLabels[project.days]} open={shown.has("days")} onToggle={() => toggle("days")}>
            <div className="px-2 pt-1 pb-2">
              <Select value={String(project.days)} onValueChange={(next) => save({ days: Number(next) as (typeof VIRAL_DAY_CHOICES)[number] })}>
                <SelectTrigger aria-label="Posted within" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VIRAL_DAY_CHOICES.map((days) => (
                    <SelectItem key={days} value={String(days)}>
                      {viralDayLabels[days]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </MenuSection>
          <MenuSection label="Minimum views" value={project.min_views ? formatCount(project.min_views) : "Any"} open={shown.has("views")} onToggle={() => toggle("views")}>
            <NumberSetting id="ig-research-menu-views" label="Fewest views a reel may have" start={project.min_views} max={1_000_000_000} onSave={(minViews) => save({ minViews: minViews ?? 0 })} later={later} />
          </MenuSection>
          <MenuSection label="Minimum score" value={project.min_score ? String(project.min_score) : "Any"} open={shown.has("score")} onToggle={() => toggle("score")}>
            <NumberSetting id="ig-research-menu-score" label="Lowest score, 0 to 100" start={project.min_score} max={100} onSave={(minScore) => save({ minScore: minScore ?? 0 })} later={later} />
          </MenuSection>
          <MenuSection
            label="AI spend limit"
            value={project.spend_limit_cents === null ? "None" : `$${(project.spend_limit_cents / 100).toFixed(2)}`}
            open={shown.has("spend")}
            onToggle={() => toggle("spend")}
          >
            <NumberSetting
              id="ig-research-menu-spend"
              label="Dollars, empty for none"
              start={project.spend_limit_cents === null ? null : project.spend_limit_cents / 100}
              max={100_000}
              decimals
              onSave={(dollars) => save({ spendLimitCents: dollars === null ? null : Math.round(dollars * 100) })}
              later={later}
            />
          </MenuSection>
          <MenuSection label="Daily re-check" value={paused ? "Paused" : "On"} open={shown.has("recheck")} onToggle={() => toggle("recheck")}>
            <div className="flex items-center justify-between gap-3 px-2 pt-1 pb-2">
              <Label htmlFor="ig-research-menu-recheck" className="text-sm font-normal">
                Pause the daily re-check
              </Label>
              <Switch id="ig-research-menu-recheck" checked={paused} onCheckedChange={(next) => save({ paused: next })} />
            </div>
          </MenuSection>
          {hidden.length ? (
            <MenuSection label="Hidden creators" value={String(hidden.length)} open={shown.has("hidden")} onToggle={() => toggle("hidden")}>
              <div className="grid px-1 pb-1">
                {hidden.map((channel) => (
                  <MenuAction key={`${channel.platform}:${channel.channelId}`} icon={<EyeIcon className="size-4" />} onClick={() => onShowAgain(channel)}>
                    Show {channel.channelName || channel.channelId} again
                  </MenuAction>
                ))}
              </div>
            </MenuSection>
          ) : null}
        </>
      )}
      <MenuLine />
      <MenuAction
        destructive
        icon={<Trash2Icon className="size-4" />}
        onClick={() => {
          setOpen(false)
          onDelete()
        }}
      >
        Delete
      </MenuAction>
    </FoldingMenu>
  )
}

function TextSetting({
  id,
  label,
  start,
  max,
  multiline = false,
  required = false,
  onSave,
  later,
}: {
  id: string
  label: string
  start: string
  max: number
  multiline?: boolean
  /** An empty box is refused, marked and not sent, keeping what was saved. */
  required?: boolean
  onSave: (text: string) => void
  later: (save: () => void) => void
}) {
  const [text, setText] = React.useState(start)
  const [bad, setBad] = React.useState(false)
  const saved = React.useRef(start)
  const send = (value: string, leaving = false) => {
    const empty = required && !value.trim()
    setBad(empty)
    if (empty) {
      if (leaving) showErrorToast(`${label} can't be empty.`)
      return
    }
    if (value === saved.current) return
    saved.current = value
    onSave(value)
  }
  const Box = multiline ? Textarea : Input
  return (
    <div className="grid gap-2 px-2 pt-1 pb-2">
      <Label htmlFor={id} className="sr-only">
        {label}
      </Label>
      <Box
        id={id}
        value={text}
        maxLength={max}
        rows={multiline ? 1 : undefined}
        placeholder={label}
        aria-invalid={bad || undefined}
        onChange={(event: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => {
          const value = event.target.value
          setText(value)
          later(() => send(value))
        }}
        onBlur={() => send(text, true)}
      />
    </div>
  )
}

/** A number box: empty is none where `start` may be null; anything else must be a number from 0 to `max`. */
function NumberSetting({
  id,
  label,
  start,
  max,
  decimals = false,
  onSave,
  later,
}: {
  id: string
  label: string
  start: number | null
  max: number
  decimals?: boolean
  /** Null when the box is emptied: none, or 0 where there is no "none". */
  onSave: (value: number | null) => void
  later: (save: () => void) => void
}) {
  const [text, setText] = React.useState(start === null ? "" : String(start))
  const [bad, setBad] = React.useState(false)
  const read = (value: string): number | null | "bad" => {
    if (!value.trim()) return null
    const number = Number(value)
    if (!Number.isFinite(number) || number < 0 || number > max || (!decimals && !Number.isInteger(number))) return "bad"
    return number
  }
  const send = (value: string) => {
    const number = read(value)
    setBad(number === "bad")
    if (number === "bad") return
    onSave(number)
  }
  return (
    <div className="grid gap-2 px-2 pt-1 pb-2">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        inputMode={decimals ? "decimal" : "numeric"}
        value={text}
        aria-invalid={bad || undefined}
        onChange={(event) => {
          const value = event.target.value
          setText(value)
          later(() => send(value))
        }}
        onBlur={() => {
          if (read(text) === "bad") showErrorToast(`That has to be a number from 0 to ${max.toLocaleString("en-US")}.`)
          send(text)
        }}
      />
    </div>
  )
}
