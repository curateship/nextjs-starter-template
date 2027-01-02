import { useNavigate } from "@tanstack/react-router"
import { CalendarIcon, CalendarRangeIcon, CheckIcon, ClipboardListIcon, DumbbellIcon, HandIcon, PlayIcon, SendIcon, TagIcon, UserIcon, UserPlusIcon, XIcon, type LucideIcon } from "lucide-react"

import { Dot } from "@/components/crm/crm-table"
import { EmptyRecord, RecordFrame } from "@/components/crm/record-frame"
import { CheckInView, checkInWeekWords } from "@/components/fitness/coaching/check-in"
import { useProgramAction } from "@/components/fitness/program/use-program-action"
import type { ProgramsPage, ProgramsSectionProps } from "@/components/fitness/programs/programs-section"
import { WIDE_DROPDOWN } from "@/components/shared/clicked-dropdown"
import { PropertyFact, PropertyRows } from "@/components/shared/property-rows"
import { RecordDetails } from "@/components/shared/record-details"
import { RecordFooter, type RecordAction } from "@/components/shared/record-footer"
import { STATUS_DOT } from "@/components/shared/status-label"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { changeMyCoach } from "@/lib/api/fitness/coaching"
import { formatDay } from "@/lib/fitness/dates"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { needsYou, type Need } from "@/lib/fitness/needs-you"

const KINDS: Record<Need["kind"], { label: string; icon: LucideIcon }> = {
  workout: { label: "Workout", icon: DumbbellIcon },
  coach: { label: "Coach", icon: UserPlusIcon },
  "check-in": { label: "Check-in", icon: ClipboardListIcon },
}

/** What a need is called, and its line. The line under a coach's request says what they will see (Tyler's rule). */
export function needWords(need: Need): { title: string; line: string } {
  if (need.kind === "workout") return { title: `${need.name} isn't finished`, line: `Started ${formatDay(need.day)}. Pick it up where you left it.` }
  if (need.kind === "coach") {
    return {
      title: `${need.name} wants to coach you`,
      line: "A coach can change your programs and read your workouts. Photos stay hidden unless you switch them on.",
    }
  }
  return { title: "Your weekly check-in", line: `Tell your coach how ${checkInWeekWords(need.week)} went. Every answer can stay empty.` }
}

/** What answers each need, the same on the Needs you tab and on Overview's card. */
export function useNeedActions(page: Pick<ProgramsPage, "preferences">) {
  const navigate = useNavigate()
  const [act, busy] = useProgramAction()
  return (need: Need): RecordAction[] => {
    if (need.kind === "workout") {
      return [
        {
          tick: "answer",
          label: "Pick it up",
          icon: PlayIcon,
          primary: true,
          act: () => void navigate({ to: "/programs/$programId", params: { programId: need.programId }, search: { workout: need.id } }),
        },
      ]
    }
    if (need.kind === "coach") {
      const answer = (accept: boolean) => () => void act(() => changeMyCoach({ action: "answer", coachId: need.id, accept }))
      return [
        // An answer somebody waits for is always a button, so nobody can hide it.
        { tick: "decline", label: "Decline", icon: XIcon, pinned: true, busy, act: answer(false) },
        { tick: "answer", label: "Accept", icon: CheckIcon, primary: true, pinned: true, busy, act: answer(true) },
      ]
    }
    return [
      {
        tick: "answer",
        label: "Send your check-in",
        short: "Send",
        icon: SendIcon,
        primary: true,
        pinned: true,
        width: WIDE_DROPDOWN,
        view: (dropdown) => <CheckInView {...dropdown} week={need.week} unit={page.preferences.unit} />,
      },
    ]
  }
}

/** The Needs you tab: what waits for an answer. On the right, Details says what it is, with its line, and the buttons are in the footer. */
export function NeedsSection({ page, search, frame, tabs, onChanged }: ProgramsSectionProps) {
  const needs = needsYou(page)
  const actionsOf = useNeedActions(page)
  const work = useRecordWork({ describeError: getFitnessErrorMessage, refresh: onChanged })
  const list = useRecordsList({
    noun: { one: "thing", many: "things" },
    rows: needs.map((need) => ({ id: need.id, name: needWords(need).title })),
    openId: search.open,
    filterKey: "needs",
    listKey: "needs",
    work,
    describeError: getFitnessErrorMessage,
  })
  const open = needs.find((need) => need.id === search.open)
  const OpenIcon = open ? KINDS[open.kind].icon : HandIcon
  return frame({
    ids: needs.map((need) => need.id),
    showMiddleFor: "needs",
    showRightFor: list.showRightFor,
    middle: (
      <RecordsList<Need, "what" | "kind">
        name="fitness-needs"
        list={list}
        rows={needs}
        tabs={tabs}
        search={null}
        main={{
          label: "What",
          key: "what",
          sortable: false,
          cell: (need) => ({ name: needWords(need).title, line: needWords(need).line, lead: <Dot className={STATUS_DOT.waiting} /> }),
        }}
        columns={[{ key: "kind", label: "Type", sortable: false, className: "hidden md:hidden @xl:table-cell", cell: (need) => KINDS[need.kind].label }]}
        sort="what"
        direction="asc"
        onSort={() => undefined}
        actions={actionsOf}
        rowButtons={false}
        bulk={null}
        empty="Nothing needs you right now."
      />
    ),
    right: {
      label: "Needs you",
      showLabel: "Show what needs you",
      content: open ? (
        <RecordFrame
          key={open.id}
          avatar={<OpenIcon aria-hidden />}
          title={needWords(open).title}
          status={{ label: "Needs you", dot: STATUS_DOT.waiting }}
          hideLabel="Hide what needs you"
          body={
            <RecordDetails storageId="fitness-need-details">
              <PropertyRows>
                <PropertyFact icon={<TagIcon />} label="Type" value={KINDS[open.kind].label} />
                {open.kind === "workout" ? <PropertyFact icon={<CalendarIcon />} label="Started" value={formatDay(open.day)} /> : null}
                {open.kind === "coach" ? <PropertyFact icon={<UserIcon />} label="Coach" value={open.name} /> : null}
                {open.kind === "check-in" ? <PropertyFact icon={<CalendarRangeIcon />} label="Week" value={checkInWeekWords(open.week)} /> : null}
              </PropertyRows>
              <p className="pt-2 text-sm text-muted-foreground">{needWords(open).line}</p>
            </RecordDetails>
          }
          footer={<RecordFooter kind={`fitness-need-${open.kind}`} defaults={["answer", "decline"]} label="More" actions={actionsOf(open)} />}
        />
      ) : (
        <EmptyRecord title="Needs you" icon={<HandIcon aria-hidden />} line="Nothing needs you right now." hideLabel="Hide what needs you" />
      ),
    },
  })
}
