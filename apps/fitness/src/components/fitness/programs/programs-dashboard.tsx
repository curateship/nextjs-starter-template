import * as React from "react"
import { getRouteApi, useNavigate } from "@tanstack/react-router"

import { ArrangedFitness } from "@/components/fitness/arranged-fitness"
import { CheckInsSection } from "@/components/fitness/coaching/check-ins-section"
import { ClientsSection } from "@/components/fitness/coaching/clients-section"
import { InviteClient } from "@/components/fitness/coaching/invite-client"
import { ExercisesSection } from "@/components/fitness/exercises/exercises-section"
import { NewExercise } from "@/components/fitness/exercises/new-exercise-record"
import { BinSection } from "@/components/fitness/programs/bin-section"
import { NeedsSection } from "@/components/fitness/programs/needs-section"
import { NewProgram } from "@/components/fitness/programs/new-program"
import { PROGRAMS_BLOCKS } from "@/components/fitness/programs/programs-blocks"
import { ProgramsSettingsRows } from "@/components/fitness/programs/programs-menu"
import { ProgramsOverview } from "@/components/fitness/programs/programs-overview"
import { ProgramsListSection, type ProgramsPage } from "@/components/fitness/programs/programs-section"
import { SectionTabs } from "@/components/shared/section-tabs"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { Button } from "@/components/ui/button"
import type { Exercise } from "@/lib/api/fitness/exercises"
import { changeProgramsPage, loadProgramsLeftPage, saveProgramsWidgets } from "@/lib/api/fitness/pages"
import { saveMyTimeZone } from "@/lib/api/fitness/profile"
import { getFitnessErrorMessage } from "@/lib/fitness/errors"
import { needsYou } from "@/lib/fitness/needs-you"
import { PROGRAMS_PLACE_KEY } from "@/lib/fitness/panel-keys"
import {
  PROGRAMS_KEPT_FILTERS,
  PROGRAMS_SECTION_LABELS,
  programsSectionOf,
  type ProgramsSearch,
  type ProgramsSection,
  type ProgramsShow,
} from "@/lib/fitness/programs-search"
import { programsWidgetOffer } from "@/lib/fitness/programs-widgets"

const authenticatedRoute = getRouteApi("/_authenticated")

type LeftPage = Awaited<ReturnType<typeof loadProgramsLeftPage>>

const API: DashboardApi<LeftPage> = {
  remember: "fitness-programs-page",
  load: loadProgramsLeftPage,
  // The lists come with the route, and their counts with them.
  counts: async () => ({}),
  saveSections: ({ hidden = [], order = [] }) =>
    changeProgramsPage({ action: "sections", hidden: hidden as ProgramsSection[], order: order as ProgramsSection[] }),
  page: {
    save: (body) => changeProgramsPage({ action: "save", body }),
    lock: (locked) => changeProgramsPage({ action: "lock", locked }),
    setCover: ({ coverUrl, coverImages }) => changeProgramsPage({ action: "cover", coverUrl, coverImages }),
    message: getFitnessErrorMessage,
  },
  // Overview's layout is each person's own, kept with their page.
  widgets: { load: async () => (await loadProgramsLeftPage()).widgets, save: saveProgramsWidgets, message: getFitnessErrorMessage },
}

/**
 * The Programs dashboard (Tyler, 1 Jan 2027, pick 21), in the shell's frame:
 * Overview, Programs, Exercises and, for a coach, Clients, in place of three
 * dashboards of their own. A client's programs are the Programs list with
 * `?person=`, under the Clients row.
 */
export function ProgramsDashboard({
  page,
  exercises,
  section: loadedSection,
  clientName,
  search,
}: {
  page: ProgramsPage
  /** Read for the Exercises list alone. */
  exercises: readonly Exercise[] | null
  /** The list the route has read. */
  section: ProgramsSection
  clientName: string | null
  search: ProgramsSearch
}) {
  const navigate = useNavigate()
  const isAdmin = authenticatedRoute.useLoaderData().user.role === "admin"
  const goTo = (next: ProgramsSearch) => void navigate({ to: "/programs", search: next })
  const asked = programsSectionOf(search)
  // Only a coach has clients, so a link to them opens Overview for anybody else.
  const section = asked === "clients" && !page.isCoach ? "overview" : asked
  const mine = clientName === null
  const loaded = React.useMemo(
    () => ({ section: loadedSection === "clients" && !page.isCoach ? "overview" : loadedSection, page }),
    [loadedSection, page]
  )
  const dash = useDashboard(API, { section, loaded, search, filters: PROGRAMS_KEPT_FILTERS, filterName: "fitness-programs-filter" })

  // "Today" and the evening reminder follow the person's own clock, so the
  // server needs the zone their browser is in.
  React.useEffect(() => {
    if (!mine) return
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (zone && zone !== page.preferences.timeZone) void saveMyTimeZone(zone).catch(() => undefined)
  }, [page.preferences.timeZone, mine])

  const offer = React.useMemo(() => programsWidgetOffer(page.isCoach), [page.isCoach])
  const needs = mine ? needsYou(page) : []
  const show = search.show === "needs" && !mine ? undefined : search.show
  const hasCheckIns = !mine || page.checkIns.length > 0 || page.coaches.some((coach) => coach.accepted)
  const tabs = (
    <SectionTabs
      label="Which list"
      wideAt="3xl"
      value={show ?? "programs"}
      onValueChange={(next) => goTo({ section: "programs", person: search.person, show: next === "programs" ? undefined : (next as ProgramsShow) })}
      tabs={[
        { value: "programs", label: "Programs", count: page.programs.filter((program) => !program.archived).length },
        ...(mine ? [{ value: "needs", label: "Needs you", count: needs.length }] : []),
        ...(hasCheckIns || show === "checkins" ? [{ value: "checkins", label: "Check-ins", count: page.checkIns.length }] : []),
        { value: "bin", label: "Bin", count: page.bin.length },
      ]}
    />
  )
  const list = { page, search, frame: dash.frame, tabs, onChanged: dash.onChanged }
  const onExercises = section === "exercises"
  const onClients = section === "clients"
  const addLabel = onExercises ? "New exercise" : onClients ? "Invite a client" : "New program"

  return (
    <ArrangedFitness>
      <ThreePanelDashboard
        dash={dash}
        title="Programs"
        placeKey={PROGRAMS_PLACE_KEY}
        sectionLabel={PROGRAMS_SECTION_LABELS[section]}
        current={mine ? section : "clients"}
        rows={[
          { key: "programs", label: "Programs", count: mine ? page.programs.filter((program) => !program.archived).length : undefined },
          { key: "exercises", label: "Exercises" },
          ...(page.isCoach ? [{ key: "clients", label: "Clients", count: page.clients?.length }] : []),
        ]}
        // Its widgets counted beside "Programs 3" would read as programs.
        countOverview={false}
        onPick={(key, filters) => goTo({ ...filters, section: key === "overview" ? undefined : (key as ProgramsSection) })}
        // Under the Clients row while a client's programs show, so a click on it goes back to the list.
        onRepick={mine ? undefined : () => goTo({ section: "clients" })}
        listKey={`${search.person ?? ""}|${show ?? ""}`}
        add={
          onExercises ? (
            <NewExercise left routineType={search.type ?? "strength"} />
          ) : onClients ? (
            <InviteClient left />
          ) : (
            <NewProgram left page={page} mine={mine} />
          )
        }
        addLabel={addLabel}
        settings={<ProgramsSettingsRows coaches={page.coaches} isAdmin={isAdmin} onChanged={dash.onChanged} />}
        offer={offer}
        appBlocks={PROGRAMS_BLOCKS}
        overview={(layout, onChange) => <ProgramsOverview page={page} layout={layout} onChange={onChange} />}
        recordLabel={onExercises ? "Exercise" : onClients ? "Client" : "Program"}
        notice={
          mine ? undefined : (
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
              You're looking at {clientName}'s programs.
              <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => goTo({ section: "clients" })}>
                Back to clients
              </Button>
            </span>
          )
        }
      >
        {onExercises ? (
          exercises && (
            <ExercisesSection
              key="exercises"
              exercises={exercises}
              programs={page.programs}
              unit={page.preferences.unit}
              search={search}
              frame={dash.frame}
              onChanged={dash.onChanged}
            />
          )
        ) : onClients ? (
          <ClientsSection key="clients" clients={page.clients ?? []} today={page.today} search={search} frame={dash.frame} onChanged={dash.onChanged} />
        ) : show === "needs" ? (
          <NeedsSection key="needs" {...list} />
        ) : show === "checkins" ? (
          <CheckInsSection key="checkins" {...list} clientName={clientName} />
        ) : show === "bin" ? (
          <BinSection key="bin" {...list} mine={mine} />
        ) : (
          <ProgramsListSection key={`programs-${page.personId}`} {...list} mine={mine} />
        )}
      </ThreePanelDashboard>
    </ArrangedFitness>
  )
}
