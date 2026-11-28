import { FilterPick } from "@/components/dashboard-page/filter-pick"
import { FilterPopover } from "@/components/shared/filter-popover"

/**
 * A commenting block's Filter (`workspace/docs/commenting.md`): Project, to
 * show one project's posts in place of every project's (Part 18), and
 * Keyword, to show one keyword's posts (Part 31). Clear shows every
 * project's posts again. Keywords belong to a project, so with a project
 * picked only its keywords are offered, and each one names its project
 * otherwise.
 */
export function CommentingFilter({
  network,
  projects,
  project,
  keywords,
  keyword,
  onChange,
}: {
  /** The network's name, for the rows' ids. */
  network: string
  projects: { id: string; name: string }[]
  project: string | undefined
  /** The keywords to narrow to; null leaves the Keyword row out, as on the Keywords row itself. */
  keywords: { id: string; label: string; projectName: string }[] | null
  keyword: string | undefined
  onChange: (patch: { project?: string; keyword?: string }) => void
}) {
  const count = (project ? 1 : 0) + (keyword ? 1 : 0)
  return (
    <FilterPopover count={count} onClear={() => onChange({ project: undefined, keyword: undefined })} save={null} contentClassName="w-64">
      <FilterPick
        id={`${network}-commenting-project`}
        label="Project"
        value={project}
        any="Every project"
        options={projects.map((each): [string, string] => [each.id, each.name])}
        // A keyword is its project's, so another project lets it go.
        onChange={(next) => onChange({ project: next, keyword: undefined })}
      />
      {keywords ? (
      <FilterPick
        id={`${network}-commenting-keyword`}
        label="Keyword"
        value={keyword}
        any="Every keyword"
        options={keywords.map((each): [string, string] => [each.id, project ? each.label : `${each.label} · ${each.projectName}`])}
        onChange={(next) => onChange({ keyword: next })}
      />
      ) : null}
    </FilterPopover>
  )
}
