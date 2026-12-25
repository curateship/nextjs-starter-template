import { useNavigate } from "@tanstack/react-router"
import { ImagesIcon, ListVideoIcon, TvMinimalPlayIcon, UserRoundSearchIcon } from "lucide-react"

import { BackToList } from "@/components/content-app/channel-tracker/tally-screen"
import { IconChoiceMenu } from "@/components/content-app/content-kind-menu"
import { ProjectTabs } from "@/components/content-app/project-tabs"
import { followedWords, isAccountTool, type ProjectFeed, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"

/**
 * A tracker project's heading: the way back, then its two tabs, Channels and
 * New videos (Tyler, 24 Dec 2026: "Add 2 tabs here"), or Accounts and New
 * posts on the account trackers. The project's name was between them until he
 * asked for it to go the same day ("remove label"). In a narrow header the
 * tabs are one dropdown, as a tally's are.
 */
export function ProjectHeading({ search }: { search: ToolSearch }) {
  const navigate = useNavigate()
  const words = followedWords(search.tool)
  const accounts = isAccountTool(search.tool)
  const feeds = [
    { value: "channels" as const, label: accounts ? "Accounts" : "Channels", icon: accounts ? UserRoundSearchIcon : TvMinimalPlayIcon },
    { value: "new" as const, label: `New ${words.posts}`, icon: words.posts === "posts" ? ImagesIcon : ListVideoIcon },
  ]
  const feed: ProjectFeed = search.feed ?? "channels"
  // Each tab has its own rows and its own search, so neither's comes along.
  const pick = (next: string) =>
    void navigate({ to: "/admin/projects", search: { tool: search.tool, project: search.project, ...(next === "new" ? { feed: "new" as const } : {}) } })
  return (
    <span className="flex min-w-0 items-center gap-3 self-stretch">
      <BackToList search={search} open={search.project} />
      <span className="hidden shrink-0 self-stretch @2xl:flex">
        <ProjectTabs value={feed} onValueChange={pick} choices={feeds.map(({ value, label }) => ({ value, label }))} />
      </span>
      <span className="flex min-w-0 shrink-0 @2xl:hidden">
        <IconChoiceMenu wordsAlone label="Which tab" value={feed} onPick={pick} choices={feeds} />
      </span>
    </span>
  )
}
