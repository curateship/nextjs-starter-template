import { useNavigate } from "@tanstack/react-router"

import { SectionTabs } from "@/components/content-app/project-tabs"
import { dashboardCardHeadingClassName } from "@/components/shared/dashboard-card-header"
import { HeaderBack } from "@/components/shared/header-back"
import { cn } from "@/lib/utils"
import { followedWords, isAccountTool, type ProjectFeed, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"

/**
 * The way back, then a title when there is one. A tally has none: the right panel names the channel (Misc 3,
 * 29 Nov 2026: "Remove the title"). The way back is the tracker's Projects table, or with `project` the project's
 * tallies (Tyler, 2 Dec 2026: "a project table instead of all the channels", then of IG Account Tracker, "do the
 * same feature"). `open` is the row picked on arrival: the tally just left, or the project.
 *
 * The arrow is the shell's `HeaderBack`, so it starts where the words of the table under it start (Tyler,
 * 1 Jan 2027: "The padding is wrong here for the content app"). What stands after it is 4px away (`gap-1`).
 */
export function BackToList({
  search,
  title,
  open,
  project,
}: {
  search: ToolSearch
  title?: string
  open?: string
  /** The project whose channels Back opens: its id, or `NO_PROJECT`, and its name. */
  project?: { id: string; name: string }
}) {
  const navigate = useNavigate()
  const label = project ? `Back to ${project.name}` : "Back to projects"
  const back = { tool: search.tool, ...(project ? { project: project.id } : {}), ...(open ? { open } : {}) }
  return (
    <span className="flex min-w-0 items-center gap-1">
      <HeaderBack label={label} onClick={() => void navigate({ to: "/admin/projects", search: back })} />
      {title ? <h2 className={cn("min-w-0 truncate", dashboardCardHeadingClassName)}>{title}</h2> : null}
    </span>
  )
}

/**
 * A tracker project's heading: the way back, then its two tabs, Channels and
 * New videos (Tyler, 24 Dec 2026: "Add 2 tabs here"), or Accounts and New
 * posts on the account trackers. The project's name was between them until he
 * asked for it to go the same day ("remove label").
 */
export function ProjectHeading({ search }: { search: ToolSearch }) {
  const navigate = useNavigate()
  const words = followedWords(search.tool)
  const feed: ProjectFeed = search.feed ?? "channels"
  // Each tab has its own rows and its own search, so neither's comes along.
  const pick = (next: string) =>
    void navigate({ to: "/admin/projects", search: { tool: search.tool, project: search.project, ...(next === "new" ? { feed: "new" as const } : {}) } })
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1 self-stretch">
      <BackToList search={search} open={search.project} />
      <SectionTabs
        label="Which tab"
        value={feed}
        onValueChange={pick}
        choices={[
          { value: "channels", label: isAccountTool(search.tool) ? "Accounts" : "Channels" },
          { value: "new", label: `New ${words.posts}` },
        ]}
      />
    </span>
  )
}
