import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { LayersIcon, ScaleIcon } from "lucide-react"

import { NumberLine, WeightBox } from "@/components/fitness/number-box"
import { calendarChanged } from "@/components/fitness/program/calendar-version"
import { useAutoSave, type ProgramPageData } from "@/components/fitness/program/program-data"
import { MenuBand } from "@/components/shared/notes/menu-views"
import { FieldLabel } from "@/components/ui/field-label"
import { Switch } from "@/components/ui/switch"
import { saveStrengthRules, type StrengthSettings as Program } from "@/lib/api/fitness/programs"
import { formatWeight } from "@/lib/fitness/weights"

type StrengthSettingsChange = Parameters<typeof saveStrengthRules>[0]["change"]

/**
 * The program's own rules, as two headings in the program's ⋮: how the weights
 * move after each session, and the training blocks with their lighter weeks.
 * Which weekdays are workouts is the week itself, on the left.
 * Everything saves as it changes; a save that fails says so in a toast.
 */
export function StrengthSettings({
  data,
  openWhen,
}: {
  data: ProgramPageData
  /** Opens Weight rules, for a message that sends someone there. */
  openWhen?: boolean
}) {
  const router = useRouter()
  const autoSave = useAutoSave()
  const unit = data.preferences.unit
  const [strength, setStrength] = React.useState<Program>(data.strength)
  const [shownStrength, setShownStrength] = React.useState(data.strength)
  if (shownStrength !== data.strength) {
    // Another program, or a reload, replaces what was edited here.
    setShownStrength(data.strength)
    setStrength(data.strength)
  }

  function save(key: string, change: StrengthSettingsChange, at: "soon" | "now", relay = false) {
    setStrength((current) => ({ ...current, ...change }))
    autoSave[at](`strength-${key}`, async () => {
      await saveStrengthRules({ programId: data.program.id, change })
      if (relay) {
        calendarChanged()
        await router.invalidate()
      }
    })
  }

  const dropExample = Math.round(100 * (1 - strength.dropPercent / 100) * 10) / 10
  const base = `strength-${data.program.id}`

  return (
    <>
      <MenuBand form storageId="fitness-program-weight-rules" icon={<ScaleIcon />} title="Weight rules" openWhen={openWhen}>
        <fieldset disabled={data.program.archived} className="contents">
        <div className="flex items-center gap-3">
          <Switch
            id={`${base}-auto`}
            checked={strength.autoIncrease}
            onCheckedChange={(checked) => save("auto", { autoIncrease: checked }, "now")}
          />
          <FieldLabel
            htmlFor={`${base}-auto`}
            hint="After each workout the next session's weight is set for you. You can always type a different weight."
          >
            Change weights automatically
          </FieldLabel>
        </div>
        {strength.autoIncrease ? (
          <>
            <div className="grid gap-2">
              <FieldLabel
                htmlFor={`${base}-increase`}
                hint={`Hit every rep of every set and the next session adds this. A 100 kg squat becomes ${formatWeight(100 + strength.increaseKg, unit)}.`}
              >
                Add after a good session
              </FieldLabel>
              <WeightBox
                label="Add after a good session"
                labelled
                optional={false}
                id={`${base}-increase`}
                valueKg={strength.increaseKg}
                unit={unit}
                stepKg={data.preferences.stepKg}
                onCommit={(kg) => save("increase", { increaseKg: kg ?? 0 }, "now")}
              />
            </div>
            <NumberLine
              id={`${base}-misses`}
              label="Missed sessions before a drop"
              hint="Sessions in a row where reps were missed before the weight comes down."
              value={strength.missesBeforeDrop}
              min={1}
              max={10}
              onCommit={(value) => save("misses", { missesBeforeDrop: value }, "soon")}
            />
            <NumberLine
              id={`${base}-drop`}
              label="Drop, out of 100"
              hint={`How much a drop takes off. At ${strength.dropPercent}, a 100 kg squat missed ${strength.missesBeforeDrop} times in a row drops to ${dropExample} kg, rounded to your plates.`}
              value={strength.dropPercent}
              min={0}
              max={50}
              onCommit={(value) => save("drop", { dropPercent: value }, "soon")}
            />
          </>
        ) : null}
      </fieldset>
      </MenuBand>

      <MenuBand form storageId="fitness-program-training-blocks" icon={<LayersIcon />} title="Training blocks">
        <fieldset disabled={data.program.archived} className="contents">
        <NumberLine
          id={`${base}-block`}
          label="Weeks in a block, 0 for none"
          hint="With 4, every fourth week is lighter so your body recovers, then the next block carries on from where the weights were. Weights don't go up in a light week."
          value={strength.blockWeeks}
          min={0}
          max={12}
          onCommit={(value) => save("block", { blockWeeks: value }, "soon", true)}
        />
        {strength.blockWeeks >= 2 ? (
          <NumberLine
            id={`${base}-light`}
            label="Light week, out of 100"
            hint={`The light week lifts this share of the usual weight. At ${strength.lightWeekPercent}, a 100 kg squat is ${strength.lightWeekPercent} kg that week.`}
            value={strength.lightWeekPercent}
            min={30}
            max={100}
            onCommit={(value) => save("light", { lightWeekPercent: value }, "soon")}
          />
        ) : null}
      </fieldset>
      </MenuBand>
    </>
  )
}
