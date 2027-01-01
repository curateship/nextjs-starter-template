import * as React from "react"
import { CalendarPlusIcon, HistoryIcon, LightbulbIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react"

import { RecordFrame } from "@/components/crm/record-frame"
import { BodyPartIcon } from "@/components/fitness/body-part-icon"
import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import { OwnCover } from "@/components/fitness/own-cover"
import { MoveToDayView, painfulAction } from "@/components/fitness/program/exercise-actions"
import { PlanRows } from "@/components/fitness/program/plan-rows"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import { ActionQuestion } from "@/components/shared/action-question"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { changeBoard, type Idea } from "@/lib/api/fitness/programs"
import { measureOf } from "@/lib/fitness/calisthenics"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { bodyPartOf } from "@/lib/fitness/exercise-catalog"
import { NONE, setWords } from "@/lib/fitness/words"

type Props = Pick<ProgramViewProps, "page" | "go">

/** What can be done to an idea: its card's right-click and its footer on the right have the same. */
export function useIdeaActions({ page, go }: Props) {
  const [act] = useProgramAction()
  return (idea: Idea): RecordAction[] => {
    if (page.program.archived) return []
    const exercise = page.exercises.find((entry) => entry.id === idea.exerciseId)
    const name = exercise?.name ?? "this exercise"
    return [
      {
        tick: "move",
        label: "Move to a day",
        short: "Move",
        icon: CalendarPlusIcon,
        view: (dropdown) => (
          <MoveToDayView
            {...dropdown}
            title={`Move ${name}`}
            page={page}
            act={act}
            onMove={async (weekday) => {
              const { ids } = await changeBoard({ action: "moveIdeas", ids: [idea.id], weekday })
              go({ open: ids?.[0] }, { replace: true })
            }}
          />
        ),
      },
      ...(exercise && page.program.mine ? [painfulAction(exercise, act)] : []),
      {
        tick: "remove",
        label: "Remove from Ideas",
        short: "Remove",
        icon: Trash2Icon,
        destructive: true,
        view: (dropdown) => (
          <ActionQuestion
            {...dropdown}
            title={`Remove ${name} from Ideas?`}
            description="Its sets, reps and rest go with it. The exercise itself stays."
            confirmLabel="Remove"
            destructive
            describeError={getFitnessErrorMessage}
            work={() => act(() => changeBoard({ action: "removeIdeas", ids: [idea.id] }))}
          />
        ),
      },
    ]
  }
}

/** An idea open on the right: the numbers it goes to a day with, changing with a click. */
export function IdeaPanel({ page, go, idea: saved }: Props & { idea: Idea }) {
  const [act] = useProgramAction()
  const actionsOf = useIdeaActions({ page, go })
  const [draft, setDraft] = React.useState<Partial<Idea>>({})
  const [from, setFrom] = React.useState(saved)
  if (from !== saved) {
    setFrom(saved)
    setDraft({})
  }
  const exercise = page.exercises.find((entry) => entry.id === saved.exerciseId)
  const name = exercise?.name ?? "Exercise"
  const last = page.lastTimes[saved.exerciseId]
  return (
    <OwnCover url={exercise?.builtIn ? null : exercise?.pictureUrl}>
      <RecordFrame
        avatar={<BodyPartIcon part={bodyPartOf(exercise?.muscles ?? [])} />}
        title={name}
        line="An idea, not on a day yet"
        hideLabel="Hide the exercise"
        body={
          <RecordDetails storageId="fitness-exercise-details">
            <PropertyRows>
              <PlanRows
                row={{ ...saved, ...draft }}
                exercise={exercise}
                page={page}
                readOnly={page.program.archived}
                onChange={(change) => {
                  setDraft((was) => ({ ...was, ...change }))
                  void act(() => changeBoard({ action: "changeIdea", ideaId: saved.id, change })).then((done) => done || setDraft({}))
                }}
              />
              <PropertyFact
                icon={<HistoryIcon />}
                label="Last time"
                value={last ? setWords(last, page.preferences.unit, exercise?.isBodyweight, measureOf(exercise)) : NONE}
                tone={last ? "plain" : "empty"}
              />
              {exercise?.avoided ? (
                <PropertyFact icon={<TriangleAlertIcon />} label="Painful" value={exercise.avoidNote || "Yes"} tone="missing" />
              ) : null}
              <PropertyFact icon={<LightbulbIcon />} label="On" value="Ideas" />
            </PropertyRows>
          </RecordDetails>
        }
        footer={
          <RecordFooter kind="fitness-idea" defaults={["move"]} label={`More for ${name}`} actions={actionsOf(saved)} />
        }
      />
    </OwnCover>
  )
}
