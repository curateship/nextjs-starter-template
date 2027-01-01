import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { FilterChoice } from "@/components/shared/filter-choice"
import { Switch } from "@/components/ui/switch"
import { LEAD_SCORE_FLOORS, LEAD_STATUS_WORDS, LEAD_STATUSES, onNeedsYou, type LeadView } from "@/lib/dating/leads"
import { appName, CHAT_APPS, type DatingApp } from "@/lib/dating/options"

type Change = (patch: Record<string, string | number | boolean | undefined>) => void

/** Every row of Filter let go, for its Clear and for opening a saved view. Needs you is a tab, so it stays. */
export const clearedFilters = (view: LeadView) => ({
  ...(onNeedsYou(view) ? { app: undefined } : { group: undefined }),
  by: undefined,
  score: undefined,
  chatApp: undefined,
  matches: undefined,
  starred: undefined,
  quiet: undefined,
  over: undefined,
  real: undefined,
})

const SWITCHES = [
  { key: "matches", label: "Matches", about: "Leads with a chat" },
  { key: "starred", label: "Starred" },
  { key: "quiet", label: "Gone quiet", about: "No message for 7 days" },
  { key: "over", label: "Show over" },
  { key: "real", label: "No samples" },
] as const

/** Filter's rows, also Edit view's. Needs you holds every app, so there the app is a row in place of the status. */
export function LeadFilterRows({ idPrefix, view, apps, onChange }: { idPrefix: string; view: LeadView; /** The apps set up. */ apps: DatingApp[]; onChange: Change }) {
  const needsYou = onNeedsYou(view)
  return (
    <>
      {needsYou ? (
        apps.length > 1 ? (
          <FilterChoice id={`${idPrefix}-app`} label="App" value={view.app} all="Any" options={apps.map((app) => ({ value: app, label: appName(app) }))} onPick={(app) => onChange({ app })} />
        ) : null
      ) : (
        <FilterChoice
          id={`${idPrefix}-group`}
          label="Status"
          value={view.group}
          all="Any"
          options={LEAD_STATUSES.map((status) => ({ value: status, label: LEAD_STATUS_WORDS[status] }))}
          onPick={(group) => onChange({ group })}
        />
      )}
      <FilterChoice
        id={`${idPrefix}-by`}
        label="Swiped by"
        value={view.by}
        all="Any"
        options={[
          { value: "member", label: "You" },
          { value: "ai", label: "The AI" },
        ]}
        onPick={(by) => onChange({ by })}
      />
      <FilterChoice
        id={`${idPrefix}-score`}
        label="Score"
        value={view.score === undefined ? undefined : String(view.score)}
        all="Any"
        options={LEAD_SCORE_FLOORS.map((floor) => ({ value: String(floor), label: `${floor} or more` }))}
        onPick={(score) => onChange({ score: score && Number(score) })}
      />
      <FilterChoice
        id={`${idPrefix}-chat-app`}
        label="Chat app"
        value={view.chatApp}
        all="Any"
        options={CHAT_APPS.map((app) => ({ value: app, label: appName(app) }))}
        onPick={(chatApp) => onChange({ chatApp })}
      />
      {SWITCHES.map(({ key, label, ...row }) => (
        <FilterRow key={key} id={`${idPrefix}-${key}`} label={label}>
          <div className="flex items-center gap-2">
            <Switch id={`${idPrefix}-${key}`} checked={Boolean(view[key])} onCheckedChange={(on) => onChange({ [key]: on || undefined })} />
            {"about" in row ? <span className="text-xs text-muted-foreground">{row.about}</span> : null}
          </div>
        </FilterRow>
      ))}
    </>
  )
}
