import { Link } from "@tanstack/react-router"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { AI_MODEL_OPTIONS, AI_PROVIDER_NAMES, AI_TEXT_PROVIDERS } from "@/lib/ai/ai-models"
import { loadAiKeyStatuses } from "@/lib/api/ai"
import { useLoad } from "@/lib/hooks/use-load"
import { modelLabel, readModel } from "@/lib/newsletters/settings"

/** A Select item can't hold "", so "the one in Settings" travels as this. */
const SETTINGS_MODEL = "settings"

/** Which AI model writes, in Settings and on a block (task newsletters/01, Parts 35 and 37). */
export function ModelSelect({
  id,
  value,
  settingsModel,
  onChange,
}: {
  id: string
  /** "anthropic/claude-sonnet-5", or "" for the one in Settings. */
  value: string
  /** The model in Settings, for a block that can follow it. */
  settingsModel?: string
  onChange: (model: string) => void
}) {
  // Only advice: with no answer the note stays away and the pick still works.
  const keys = useLoad(loadAiKeyStatuses, () => "", { remember: "ai-key-statuses" })
  const provider = readModel(value || settingsModel)?.provider
  const missing = provider && keys.data && !keys.data.some((key) => key.provider === provider && key.configured)
  const options = AI_TEXT_PROVIDERS.flatMap((each) => AI_MODEL_OPTIONS[each].map((model) => ({ value: `${each}/${model.id}`, label: model.label })))
  return (
    <div className="grid gap-1.5">
      <Select value={value || SETTINGS_MODEL} onValueChange={(next) => onChange(next === SETTINGS_MODEL ? "" : next)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {settingsModel === undefined ? null : (
            <SelectItem value={SETTINGS_MODEL}>
              The one in Settings{settingsModel ? `, ${modelLabel(settingsModel)}` : ""}
            </SelectItem>
          )}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
          {value && !options.some((option) => option.value === value) ? <SelectItem value={value}>{modelLabel(value)}</SelectItem> : null}
        </SelectContent>
      </Select>
      {missing ? (
        <p className="text-xs text-muted-foreground">
          No {AI_PROVIDER_NAMES[provider]} key is saved.{" "}
          <Link to="/admin/settings/$tab" params={{ tab: "ai" }} className="underline underline-offset-2 hover:text-foreground">
            Add a key in Settings → AI
          </Link>{" "}
          first. Until then drafts use the site&apos;s own words.
        </p>
      ) : null}
    </div>
  )
}
