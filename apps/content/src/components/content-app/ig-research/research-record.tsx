import {
  CalendarDaysIcon,
  ClockIcon,
  DollarSignIcon,
  EyeIcon,
  EyeOffIcon,
  FilmIcon,
  FolderOpenIcon,
  GaugeIcon,
  HashIcon,
  RefreshCwIcon,
  SparklesIcon,
  TargetIcon,
} from "lucide-react"

import { SettingLink } from "@/components/content-app/app-settings/open-setting"
import { RecordFrame } from "@/components/crm/record-frame"
import { DetailNote } from "@/components/dashboard-page/detail-rows"
import { PanelCard } from "@/components/shared/panel-card"
import { PropertyDate, PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { Button } from "@/components/ui/button"
import { SocialIcon } from "@/components/viral/social-icon"
import { getIgResearchErrorMessage, saveResearchFn } from "@/lib/api/content-app/ig-research"
import { unhideViralChannelFn } from "@/lib/api/viral/viral-projects"
import { readingWords, type IgReading, type ResearchRow, type ResearchSettings } from "@/lib/content-app/ig-research"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatCount } from "@/lib/viral/creators"
import { VIRAL_DAY_CHOICES, viralDayLabels } from "@/lib/viral/viral"

/** The Linked project row's "no project" choice. */
const NO_PROJECT_PICK = "none"

type Settings = ResearchSettings & { days?: (typeof VIRAL_DAY_CHOICES)[number] }

/** A typed number, or null for an empty box. Anything else is said in the error toast and refused. */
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
 * A research project (`workspace/docs/ig-research.md`): what it found, then
 * what it looks for, each line saving itself, what the reading accounts read
 * today, and the creators hidden from it. IG Keyword Tracker's list shows it,
 * and so does the open project's own ⋮, so its settings are in one place. The
 * sample has only its name.
 */
export function ResearchRecord({
  row,
  reading,
  projects,
  actions,
  onSaved,
}: {
  row: ResearchRow
  reading: IgReading
  /** Every Content project, for the one it is filed under. */
  projects: readonly { id: string; name: string }[]
  actions: RecordAction[]
  /** A setting was saved: what shows it reads itself again. */
  onSaved: () => unknown
}) {
  const [run, busy] = useAsyncAction(getIgResearchErrorMessage)
  const save = (settings: Settings) =>
    run(async () => {
      await saveResearchFn(row.id, settings)
      await onSaved()
    })
  /** False puts the old number back. */
  const saveNumber = (text: string, max: number, settings: (value: number | null) => Settings, decimals = false) => {
    const value = readNumber(text, max, decimals)
    if (value === "bad") return false
    void save(settings(value))
  }
  // A project deleted since reads as none.
  const linked = row.contentProjectId && projects.some((each) => each.id === row.contentProjectId) ? row.contentProjectId : null
  const spend = row.spendLimitCents === null ? "" : (row.spendLimitCents / 100).toFixed(2)

  return (
    <RecordFrame
      avatar={<SocialIcon social="instagram" />}
      title={row.name}
      onRename={async (name) => {
        if (!(await save({ name: name.slice(0, 200) }))) throw new Error("Not saved")
      }}
      status={
        row.sample
          ? { label: "Sample, its posts are made up", dot: STATUS_DOT.quiet }
          : row.searching
            ? { label: "Reading Instagram now", dot: STATUS_DOT.waiting }
            : row.paused
              ? { label: "Daily re-check paused", dot: STATUS_DOT.quiet }
              : { label: "Re-checked every day", dot: STATUS_DOT.live }
      }
      hideLabel="Hide the project"
      body={
        <>
          <RecordDetails
            storageId="ig-research-summary-finds"
            tabs={[
              {
                key: "general",
                name: "General",
                lines: (
                  <>
                    <PropertyRows>
                      <PropertyFact icon={<FilmIcon />} label="Found" value={row.found.toLocaleString("en-US")} />
                      <PropertyFact icon={<SparklesIcon />} label="New" value={row.fresh.toLocaleString("en-US")} />
                      <PropertyFact icon={<HashIcon />} label="Keywords" value={row.keywords.toLocaleString("en-US")} />
                      <PropertyFact
                        icon={<ClockIcon />}
                        label="Last search"
                        value={row.searching ? "Reading now" : row.lastSearch ? <PropertyDate value={row.lastSearch} /> : "Never"}
                        tone={row.searching || row.lastSearch ? "plain" : "empty"}
                      />
                      {row.sample ? null : (
                        <PropertyMenuRow
                          icon={<FolderOpenIcon />}
                          label="Linked project"
                          value={linked ? (row.contentProjectName ?? "None") : "None"}
                          tone={linked ? "plain" : "empty"}
                          busy={busy}
                          options={[{ value: NO_PROJECT_PICK, label: "No project" }, ...projects.map((each) => ({ value: each.id, label: each.name }))]}
                          selected={linked ?? NO_PROJECT_PICK}
                          onPick={(next) => void save({ contentProjectId: next === NO_PROJECT_PICK ? null : next })}
                        />
                      )}
                    </PropertyRows>
                    {row.sample ? null : <DetailNote>Saved ideas, drafts and carousels go to the linked project, and scripts are written for its description.</DetailNote>}
                  </>
                ),
              },
              row.sample
                ? null
                : {
                    key: "looks-for",
                    name: "Looks for",
                    lines: (
                      <PropertyRows>
                        {row.contentProjectId ? null : (
                          <PropertyTextRow
                            icon={<TargetIcon />}
                            label="Your topic"
                            value={row.topic}
                            multiline
                            maxLength={400}
                            placeholder="What you make, and for whom"
                            busy={busy}
                            onCommit={(topic) => void save({ topic })}
                          />
                        )}
                        <PropertyMenuRow
                          icon={<CalendarDaysIcon />}
                          label="Posted within"
                          value={viralDayLabels[row.days]}
                          busy={busy}
                          options={VIRAL_DAY_CHOICES.map((days) => ({ value: String(days), label: viralDayLabels[days] }))}
                          selected={String(row.days)}
                          onPick={(next) => void save({ days: Number(next) as (typeof VIRAL_DAY_CHOICES)[number] })}
                        />
                        <PropertyTextRow
                          icon={<EyeIcon />}
                          label="Minimum views"
                          value={row.minViews ? String(row.minViews) : ""}
                          shown={row.minViews ? formatCount(row.minViews) : "Any"}
                          tone={row.minViews ? "plain" : "empty"}
                          placeholder="Fewest views a reel may have"
                          inputMode="numeric"
                          busy={busy}
                          onCommit={(text) => saveNumber(text, 1_000_000_000, (value) => ({ minViews: value ?? 0 }))}
                        />
                        <PropertyTextRow
                          icon={<GaugeIcon />}
                          label="Minimum score"
                          value={row.minScore ? String(row.minScore) : ""}
                          shown={row.minScore ? String(row.minScore) : "Any"}
                          tone={row.minScore ? "plain" : "empty"}
                          placeholder="Lowest score, 0 to 100"
                          inputMode="numeric"
                          busy={busy}
                          onCommit={(text) => saveNumber(text, 100, (value) => ({ minScore: value ?? 0 }))}
                        />
                        <PropertyTextRow
                          icon={<DollarSignIcon />}
                          label="AI spend limit"
                          value={spend}
                          shown={spend ? `$${spend}` : "None"}
                          tone={spend ? "plain" : "empty"}
                          before="$"
                          placeholder="Empty for no limit"
                          inputMode="decimal"
                          busy={busy}
                          onCommit={(text) => saveNumber(text, 100_000, (dollars) => ({ spendLimitCents: dollars === null ? null : Math.round(dollars * 100) }), true)}
                        />
                        <PropertyMenuRow
                          icon={<RefreshCwIcon />}
                          label="Daily re-check"
                          value={row.paused ? "Paused" : "On"}
                          busy={busy}
                          options={[
                            { value: "on", label: "On" },
                            { value: "paused", label: "Paused" },
                          ]}
                          selected={row.paused ? "paused" : "on"}
                          onPick={(next) => void save({ paused: next === "paused" })}
                        />
                      </PropertyRows>
                    ),
                  },
              {
                key: "readers",
                name: "Readers",
                lines: (
                  <PropertyRows>
                    <PropertyFact icon={<EyeIcon />} label="Today" value={readingWords(reading)} tone={reading.readers ? "plain" : "empty"} />
                    <DetailNote>
                      {reading.readers ? (
                        "Every read counts the posts it showed a reading account. At the day's number it rests until midnight UTC."
                      ) : (
                        // A link, as the same words are inside a research project (polish batch 11).
                        <>
                          Instagram shows its search to nobody signed out. Add a reading account in{" "}
                          <SettingLink setting="behaviour">
                            the ⋮ of Projects, under Behaviour
                          </SettingLink>
                          , then Instagram.
                        </>
                      )}
                    </DetailNote>
                  </PropertyRows>
                ),
              },
            ]}
          />
          {row.hidden.length ? (
            <PanelCard storageId="ig-research-hidden" icon={<EyeOffIcon />} title="Hidden creators">
              <ul className="grid gap-1 text-sm">
                {row.hidden.map((channel) => (
                  <li key={channel.channelId} className="flex min-w-0 items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{channel.channelName || channel.channelId}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      aria-label={`Show ${channel.channelName || channel.channelId} again`}
                      onClick={() =>
                        void run(async () => {
                          await unhideViralChannelFn(row.id, { platform: "instagram", channelId: channel.channelId })
                          await onSaved()
                        })
                      }
                    >
                      Show again
                    </Button>
                  </li>
                ))}
              </ul>
            </PanelCard>
          ) : null}
        </>
      }
      footer={<RecordFooter kind="content-ig-research" defaults={["open", "pin"]} label="More for this project" actions={actions} />}
    />
  )
}
