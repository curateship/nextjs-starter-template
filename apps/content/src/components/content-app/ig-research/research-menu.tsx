import * as React from "react"
import { EyeIcon, ListChecksIcon, Trash2Icon } from "lucide-react"

import { RecordMenuActions, RecordMenuBody } from "@/components/content-app/record-menu"
import { TextPickRow } from "@/components/dashboard-page/text-pick-row"
import { MenuAction } from "@/components/shared/folding-menu"
import { PickGroup, PickMenuRow, PickRow } from "@/components/shared/notes/pick-rows"
import { TabbedMenu } from "@/components/shared/notes/tabbed-menu"
import { getIgResearchErrorMessage, saveResearchFn } from "@/lib/api/content-app/ig-research"
import type { ResearchSettings } from "@/lib/content-app/ig-research"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatCount } from "@/lib/viral/creators"
import { VIRAL_DAY_CHOICES, viralDayLabels, type ViralHiddenChannel, type ViralProjectItem } from "@/lib/viral/viral"

/** The Project row's "no project" choice. */
const NO_PROJECT_PICK = "none"

/**
 * A typed number, or null for an empty box. Anything else is said in the
 * error toast and refused, so the row keeps what was saved.
 */
function readNumber(text: string, max: number, decimals: boolean): number | null | "bad" {
  if (!text.trim()) return null
  const number = Number(text)
  if (!Number.isFinite(number) || number < 0 || number > max || (!decimals && !Number.isInteger(number))) {
    showErrorToast(`That has to be a number from 0 to ${max.toLocaleString("en-US")}.`)
    return "bad"
  }
  return number
}

/**
 * A research project's ⋮ (`workspace/docs/ig-research.md`), the header's one
 * ⋮ (Tyler, 1 Dec 2026: "The found videos header has two 2 dot dropdown
 * instead of one"), drawn as the record ⋮ every ⋮ in Content shares
 * (`record-menu.md`). The Research group holds Name, Project, Your topic
 * while it is filed under no project, Posted within, Minimum views, Minimum
 * score, the AI spend limit, the daily re-check and the creators hidden from
 * it, each saving itself. Then Select while Found videos shows, and Delete.
 * The sample has its name and Delete alone.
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

  /** Saves, answering whether it was taken, so a typed row keeps its words when it was not. */
  type Settings = ResearchSettings & { days?: (typeof VIRAL_DAY_CHOICES)[number] }
  const save = (settings: Settings): Promise<boolean> =>
    saveResearchFn(project.id, settings)
      .then(async () => {
        await onSaved()
        return true
      })
      .catch((error: unknown) => {
        showErrorToast(getIgResearchErrorMessage(error))
        return false
      })
  const saveNumber = (text: string, max: number, settings: (value: number | null) => Settings, decimals = false) => {
    const value = readNumber(text, max, decimals)
    return value === "bad" ? Promise.resolve(false) : save(settings(value))
  }
  const then = (action: () => void) => () => {
    setOpen(false)
    action()
  }

  const paused = project.paused_socials.includes("instagram")
  // A project deleted since reads as none.
  const projectId = project.content_project_id && projects.some((each) => each.id === project.content_project_id) ? project.content_project_id : null
  const spendText = project.spend_limit_cents === null ? "" : (project.spend_limit_cents / 100).toFixed(2)

  const general = (
    <RecordMenuBody>
      <PickGroup
        title="Research"
        after={
          project.sample ? null : (
            <p className="px-0.5 text-xs text-muted-foreground">Save to vault, Make a draft and Make a carousel go to the project, and scripts are written for its description.</p>
          )
        }
      >
        <TextPickRow
          id="ig-research-menu-name"
          label="Name"
          value={project.name}
          onSave={(name) => {
            if (!name.trim()) {
              showErrorToast("A research project needs a name.")
              return Promise.resolve(false)
            }
            return save({ name: name.slice(0, 200) })
          }}
        />
        {project.sample ? null : (
          <>
            <PickMenuRow
              label="Project"
              value={projectId ? (project.content_project_name ?? "None") : "None"}
              empty={!projectId}
              options={[{ value: NO_PROJECT_PICK, label: "No project" }, ...projects.map((each) => ({ value: each.id, label: each.name }))]}
              selected={projectId ?? NO_PROJECT_PICK}
              onPick={(next) => void save({ contentProjectId: next === NO_PROJECT_PICK ? null : next })}
            />
            {project.content_project_id ? null : (
              <TextPickRow
                id="ig-research-menu-topic"
                label="Your topic"
                value={project.topic}
                placeholder="What you make, and for whom"
                multiline
                onSave={(topic) => save({ topic: topic.slice(0, 400) })}
              />
            )}
            <PickMenuRow
              label="Posted within"
              value={viralDayLabels[project.days]}
              options={VIRAL_DAY_CHOICES.map((days) => ({ value: String(days), label: viralDayLabels[days] }))}
              selected={String(project.days)}
              onPick={(next) => void save({ days: Number(next) as (typeof VIRAL_DAY_CHOICES)[number] })}
            />
            <TextPickRow
              id="ig-research-menu-views"
              label="Minimum views"
              value={project.min_views ? String(project.min_views) : ""}
              shown={project.min_views ? formatCount(project.min_views) : "Any"}
              placeholder="Fewest views a reel may have"
              inputMode="numeric"
              onSave={(text) => saveNumber(text, 1_000_000_000, (value) => ({ minViews: value ?? 0 }))}
            />
            <TextPickRow
              id="ig-research-menu-score"
              label="Minimum score"
              value={project.min_score ? String(project.min_score) : ""}
              shown={project.min_score ? String(project.min_score) : "Any"}
              placeholder="Lowest score, 0 to 100"
              inputMode="numeric"
              onSave={(text) => saveNumber(text, 100, (value) => ({ minScore: value ?? 0 }))}
            />
            <TextPickRow
              id="ig-research-menu-spend"
              label="AI spend limit"
              value={spendText}
              shown={spendText ? `$${spendText}` : "None"}
              placeholder="Dollars, empty for none"
              inputMode="decimal"
              onSave={(text) =>
                saveNumber(text, 100_000, (dollars) => ({ spendLimitCents: dollars === null ? null : Math.round(dollars * 100) }), true)
              }
            />
            <PickMenuRow
              label="Daily re-check"
              value={paused ? "Paused" : "On"}
              options={[
                { value: "on", label: "On" },
                { value: "paused", label: "Paused" },
              ]}
              selected={paused ? "paused" : "on"}
              onPick={(next) => void save({ paused: next === "paused" })}
            />
            {hidden.length ? (
              <PickRow label="Hidden creators" value={String(hidden.length)}>
                <div className="grid">
                  {hidden.map((channel) => (
                    <MenuAction key={`${channel.platform}:${channel.channelId}`} icon={<EyeIcon className="size-4" />} onClick={() => onShowAgain(channel)}>
                      Show {channel.channelName || channel.channelId} again
                    </MenuAction>
                  ))}
                </div>
              </PickRow>
            ) : null}
          </>
        )}
      </PickGroup>
      <RecordMenuActions>
        {select ? (
          <MenuAction icon={<ListChecksIcon className="size-4" />} onClick={then(select.onToggle)}>
            {select.on ? "Hide select" : "Select"}
          </MenuAction>
        ) : null}
        <MenuAction destructive icon={<Trash2Icon className="size-4" />} onClick={then(onDelete)}>
          Delete
        </MenuAction>
      </RecordMenuActions>
    </RecordMenuBody>
  )

  return (
    <TabbedMenu
      label="More for this research project"
      align="end"
      width="20.4rem"
      open={open}
      onOpenChange={setOpen}
      tabs={[{ value: "general", label: "General", content: general }]}
    />
  )
}
