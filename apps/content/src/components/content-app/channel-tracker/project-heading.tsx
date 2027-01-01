import { useNavigate } from "@tanstack/react-router"
import { ArrowLeftIcon } from "lucide-react"

import { SectionTabs } from "@/components/content-app/project-tabs"
import { Hint } from "@/components/social/hint"
import { Button } from "@/components/ui/button"
import { followedWords, isAccountTool, type ProjectFeed, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"

/**
 * The way back, then a title when there is one. A tally has none: the right panel names the channel (Misc 3,
 * 29 Nov 2026: "Remove the title"). The way back is the tracker's Projects table, or with `project` the project's
 * tallies (Tyler, 2 Dec 2026: "a project table instead of all the channels", then of IG Account Tracker, "do the
 * same feature"). `open` is the row picked on arrival: the tally just left, or the project.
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
      <Hint label={label}>
        <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={() => void navigate({ to: "/admin/projects", search: back })}>
          <ArrowLeftIcon className="size-4" />
        </Button>
      </Hint>
      {title ? <h2 className="min-w-0 truncate text-[0.891rem] font-medium">{title}</h2> : null}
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
    <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch">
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
