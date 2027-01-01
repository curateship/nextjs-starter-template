import * as React from "react"
import { Loader2Icon, SparklesIcon } from "lucide-react"

import { AiDropdown, AiReading, AiRefused, kept } from "@/components/travel/ai-dropdown"
import { IdeaRows, ideaRows } from "@/components/travel/idea-rows"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useAiAnswer } from "@/components/travel/use-ai-answer"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { saveSuggested, suggestInCity, type SuggestedPlace } from "@/lib/api/travel/trip-draft"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import type { ActivityType } from "@/lib/travel/activity-types"
import type { City } from "@/lib/travel/city"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { cityKey } from "@/lib/travel/place-lists"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * Suggest more with AI, from the ⋮ of one type's list (Travel features 11,
 * part 38): up to five places of that type in one city, each with a reason and
 * a tick. The ticked ones are saved to Places, and nothing goes on a day. It
 * asks as it opens, once it is known which city: the one picked in Filter, or
 * the trip's only one. With several it asks which first.
 */
export const SuggestPlaces = kept(Places)

function Places({
  open,
  tripId,
  type,
  words,
  city: picked,
  cities,
  onClose,
  onDone,
  onSaved,
}: {
  open: boolean
  tripId: string
  type: ActivityType
  /** "cafes", as the list is called in a sentence. */
  words: string
  /** The city picked in Filter. */
  city: City | null
  cities: readonly City[]
  onClose: () => void
  onDone: () => void
  /** They are in Places; the trip reloads, then this closes. */
  onSaved: () => Promise<void>
}) {
  const [cityId, setCityId] = React.useState(() => {
    const start = picked ?? (cities.length === 1 ? cities[0] : null)
    return start ? cityKey(start) : ""
  })
  const city = picked && cityKey(picked) === cityId ? picked : (cities.find((each) => cityKey(each) === cityId) ?? null)
  const { answer, reason, reading, ask } = useAiAnswer<{ items: SuggestedPlace[] }>()
  const [rows, setRows] = React.useState<ReturnType<typeof ideaRows<SuggestedPlace>>>([])
  const [run, busy] = useAsyncAction(getTravelErrorMessage)

  function suggest() {
    if (!city && cities.length) return showErrorToast("Pick a city first.")
    void ask(
      () => suggestInCity(tripId, type.id, city),
      ({ items }) => setRows(ideaRows(items))
    )
  }
  const opened = React.useEffectEvent(() => {
    if (!answer && !reading && !reason && (city || !cities.length)) suggest()
  })
  React.useEffect(() => {
    if (open) opened()
  }, [open])

  const shown = reading ? null : answer
  const ticked = rows.filter((row) => row.ticked)

  async function save() {
    if (!ticked.length) return showErrorToast("Tick at least one place to save.")
    if (ticked.some((row) => !row.title.trim())) return showErrorToast("Give every ticked place a name, or untick it.")
    const ok = await run(async () => {
      await saveSuggested({ typeId: type.id, city, titles: ticked.map((row) => row.title.trim()) })
      await onSaved()
    })
    if (ok) onDone()
  }

  return (
    <AiDropdown
      open={open}
      title="Suggest more with AI"
      tip={`AI names ${words}${city ? ` in ${city.name}` : ""} you don't have yet. The ticked ones are saved to Places. AI can name a place that has closed, so check before you go.`}
      answered={answer !== null}
      reading={reading}
      busy={busy}
      onAsk={suggest}
      onClose={onClose}
      onDone={onDone}
      action={
        shown ? (
          <Button type="button" size="sm" disabled={busy} onClick={() => void save()}>
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : null}
            {ticked.length ? `Save ${ticked.length} to Places` : "Save to Places"}
          </Button>
        ) : reading || reason ? null : (
          <Button type="button" size="sm" onClick={suggest}>
            <SparklesIcon className="size-4" />
            Suggest
          </Button>
        )
      }
    >
      {reading ? (
        <AiReading>{`Finding ${words}.`}</AiReading>
      ) : reason ? (
        <AiRefused reason={reason} onAsk={suggest} />
      ) : shown ? (
        <IdeaRows rows={rows} icon={() => <ActivityTypeIcon type={type} />} onChange={setRows} />
      ) : cities.length ? (
        <div className="grid gap-2">
          <Label htmlFor="suggest-places-city">City</Label>
          <Select value={cityId} onValueChange={setCityId}>
            <SelectTrigger id="suggest-places-city" className="w-full">
              <SelectValue placeholder="Pick a city" />
            </SelectTrigger>
            <SelectContent>
              {cities.map((each) => (
                <SelectItem key={cityKey(each)} value={cityKey(each)}>
                  {each.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
    </AiDropdown>
  )
}
