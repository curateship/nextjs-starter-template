import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  BuildingIcon,
  CalendarIcon,
  GaugeIcon,
  PaletteIcon,
  PinIcon,
  PinOffIcon,
  TagIcon,
  Trash2Icon,
  TypeIcon,
  UserCheckIcon,
  UsersIcon,
} from "lucide-react"

import { BinView } from "@/components/project/bin-view"
import { ClientChoices } from "@/components/project/client-select"
import { ProjectMembersView } from "@/components/project/project-members"
import { AvatarRow } from "@/components/project/project-avatar"
import { SavedField, SettingsBoxRow, SettingsDayRow, SettingsRows, wholeNumber } from "@/components/project/settings-rows"
import { ProjectDot } from "@/components/project/task-bits"
import { useCoverEverywhere } from "@/components/project/use-cover-everywhere"
import { useArchiveProject, useSaveProject } from "@/components/project/use-save-project"
import { MenuChoiceRow, MenuRow, MenuViewRow } from "@/components/shared/notes/menu-views"
import { CoverViewRow } from "@/components/shared/notes/page-rows"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { InfoTip } from "@/components/ui/field-label"
import { saveProjectClient, saveWholeTeam, type ProjectPage } from "@/lib/api/project/projects"
import { starProject } from "@/lib/api/project/sorting"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { dayLabel } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { LIMITS, PROJECT_COLOR_LABEL, PROJECT_COLORS, type ProjectColor } from "@/lib/project/rules"

/**
 * Everything about a project the site admin can change, as flat rows: the
 * Settings tab of the ⋮ in its page's left panel, and the dropdown a row of
 * the Projects table opens, so a setting is never in one and missing from the
 * other (Shell look, parts 5 and 11). See `workspace/docs/settings-menus.md`.
 *
 * A pick saves at once. What is typed saves itself (`SavedField`).
 */
export function ProjectSettingsList({
  page,
  onNoteRestored,
}: {
  page: ProjectPage
  onNoteRestored?: () => void
}) {
  const { project } = page
  const router = useRouter()
  const archive = useArchiveProject(project)
  const { save, run, busy } = useSaveProject(project.id)
  const [runPin, pinBusy] = useAsyncAction(getProjectErrorMessage)
  const [askingTeam, setAskingTeam] = React.useState(false)
  const everywhere = useCoverEverywhere()
  const off = project.archived
  const again = async (work: () => Promise<unknown>) => {
    const ok = await run(work)
    if (ok) await router.invalidate()
    return ok
  }

  return (
    <>
      {off ? (
        <p className="border-b px-3 py-2.5 text-sm text-muted-foreground">
          Archived, so nothing here can change. Bring it back to work on it.
        </p>
      ) : null}
      <div className="p-1.5">
        <SettingsBoxRow icon={<TypeIcon />} label="Name" disabled={off} value={project.name}>
          <SavedField
            id="project-name"
            label="Name"
            saved={project.name}
            maxLength={LIMITS.projectName}
            wrong={(name) => (name ? null : "The project name can't be empty.")}
            onSave={(name) => save({ name })}
          />
        </SettingsBoxRow>
        {off ? null : (
          <>
            <MenuChoiceRow
              id="project-color"
              icon={<PaletteIcon />}
              label="Colour"
              value={
                <span className="inline-flex items-center gap-1.5">
                  <ProjectDot color={project.color} />
                  {PROJECT_COLOR_LABEL[project.color]}
                </span>
              }
              selected={project.color}
              onPick={(color) => void save({ color: color as ProjectColor })}
              options={PROJECT_COLORS.map((color) => ({
                value: color,
                label: (
                  <span className="flex items-center gap-2">
                    <ProjectDot color={color} />
                    {PROJECT_COLOR_LABEL[color]}
                  </span>
                ),
              }))}
            />
            <SettingsBoxRow list icon={<BuildingIcon />} label="Client" empty={!project.client} value={project.client ?? "None"}>
              {(close) => (
                <ClientChoices
                  kind="client"
                  value={project.client}
                  names={page.teamClients}
                  onPick={(client) => {
                    close()
                    if (client !== project.client) void again(() => saveProjectClient(project.id, client))
                  }}
                />
              )}
            </SettingsBoxRow>
            <SettingsBoxRow list icon={<TagIcon />} label="Category" empty={!project.category} value={project.category ?? "None"}>
              {(close) => (
                <ClientChoices
                  kind="category"
                  value={project.category}
                  names={page.siteCategories}
                  onPick={(category) => {
                    close()
                    if (category !== project.category) void save({ category })
                  }}
                />
              )}
            </SettingsBoxRow>
            {/* The page's cover, as every page in the shell's design has it (8 Nov 2026). */}
            <CoverViewRow
              cover={{
                url: project.bannerUrl,
                images: project.coverImages,
                busy,
                set: ({ url, images }) => void save({ bannerUrl: url ?? "", coverImages: images }),
              }}
              everywhere={everywhere}
            />
            {/* The picture, SVG or MP4 before the name in the header (17 Nov 2026). */}
            <AvatarRow url={project.avatarUrl} busy={busy} onSet={(avatarUrl) => void save({ avatarUrl })} />
            <SettingsDayRow
              icon={<CalendarIcon />}
              label="Due date"
              empty={!project.dueDate}
              value={project.dueDate ? dayLabel(project.dueDate) : "None"}
              day={project.dueDate}
              clearLabel="No due date"
              onPick={(dueDate) => void save({ dueDate })}
            />
            <SettingsBoxRow icon={<GaugeIcon />} label="Status" value={`Slowing ${project.slowingAt} · Behind ${project.behindAt}`}>
              <PaceFields project={project} save={save} />
            </SettingsBoxRow>
            <SettingsBoxRow
              icon={<UserCheckIcon />}
              label="Doing per person"
              empty={!project.doingLimit}
              value={project.doingLimit ? String(project.doingLimit) : "No limit"}
            >
              <SavedField
                id="project-doing-limit"
                label="Doing per person"
                hint="The Board warns when someone has more than this in Doing. It never stops anyone."
                type="number"
                inputMode="numeric"
                min={1}
                max={LIMITS.doingLimit}
                placeholder="No limit"
                saved={project.doingLimit ? String(project.doingLimit) : ""}
                wrong={wholeNumber(LIMITS.doingLimit, "leave it empty for no limit")}
                onSave={(limit) => save({ doingLimit: limit === "" ? null : Number(limit) })}
              />
            </SettingsBoxRow>
            <MenuChoiceRow
              id="project-whole-team"
              icon={<UsersIcon />}
              label="Everyone on the team"
              value={project.wholeTeam ? "On" : "Off"}
              selected={project.wholeTeam ? "on" : "off"}
              options={[
                { value: "on", label: "On, with anyone who joins later" },
                { value: "off", label: "Off" },
              ]}
              // Turning it on asks first, because everyone then sees every task, chat and file.
              onPick={(next) => (next === "on" ? setAskingTeam(true) : void again(() => saveWholeTeam(project.id, false)))}
            />
          </>
        )}
        <MenuRow
          icon={project.starred ? <PinOffIcon /> : <PinIcon />}
          label={project.starred ? "Unpin project" : "Pin project"}
          disabled={pinBusy}
          onClick={async () => {
            if (await runPin(() => starProject(project.id, !project.starred))) await router.invalidate()
          }}
        />
        <MenuRow
          icon={off ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
          label={off ? "Bring back" : "Archive project"}
          disabled={archive.busy}
          onClick={() => void archive.toggle()}
        />
        {/* An archived project's Bin can't be opened, since nothing in it can come back. */}
        {off ? null : (
          <MenuViewRow
            id="bin"
            icon={<Trash2Icon />}
            label="Bin"
            view={(leave) => <BinView projectId={project.id} onLeave={leave} onNoteRestored={onNoteRestored} />}
          />
        )}
      </div>
      <ConfirmDialog
        open={askingTeam}
        onOpenChange={setAskingTeam}
        title="Show this project to everyone on the team?"
        description="Every teammate joins it and sees all its tasks, chat and files, and so does anyone who joins the team later. Nobody can leave it or be taken off until you turn this off."
        confirmLabel="Add everyone"
        loading={busy}
        onConfirm={async () => {
          if (await again(() => saveWholeTeam(project.id, true))) setAskingTeam(false)
        }}
      />
    </>
  )
}

/** The same settings from a row of the Projects table, with the project's people a row of their own. */
export function ProjectSettingsView({ page }: { page: ProjectPage }) {
  return (
    <SettingsRows title={`${page.project.name} settings`}>
      <ProjectSettingsList page={page} />
      <div className="border-t p-1.5">
        <MenuViewRow
          id="members"
          icon={<UsersIcon />}
          label="Members"
          value={page.members.length}
          view={(leave) => <ProjectMembersView page={page} onLeave={leave} />}
        />
      </div>
    </SettingsRows>
  )
}

/**
 * How many late tasks make the project Slowing down and Behind (Tyler,
 * 19 Oct 2026: "Let me setup what constitute certain status like behind, on
 * track or slowing down"). Fewer than both is On track.
 */
function PaceFields({
  project,
  save,
}: {
  project: ProjectPage["project"]
  save: (patch: { slowingAt?: number; behindAt?: number }) => Promise<boolean>
}) {
  const field = (key: "slowingAt" | "behindAt", label: string, dot: string) => (
    <SavedField
      id={`project-${key}`}
      label={
        <>
          <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full ${dot}`} />
          {label}
        </>
      }
      type="number"
      inputMode="numeric"
      min={1}
      max={LIMITS.lateTasks}
      className="w-20"
      saved={String(project[key])}
      wrong={wholeNumber(LIMITS.lateTasks)}
      onSave={(count) => save({ [key]: Number(count) })}
      after={<span className="shrink-0 text-sm text-muted-foreground">late tasks</span>}
    />
  )
  return (
    <>
      <p className="flex items-center gap-1.5 text-sm font-medium">
        Status
        <InfoTip
          about="Status"
          tip="A task is late when it isn't Done and its due date has passed. With fewer late tasks than both numbers, the project is On track."
        />
      </p>
      {field("slowingAt", "Slowing down from", "bg-amber-500")}
      {field("behindAt", "Behind from", "bg-red-500")}
    </>
  )
}
