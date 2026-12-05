import { FilterPick } from "@/components/dashboard-page/filter-pick"
import { FilterPopover } from "@/components/shared/filter-popover"

/**
 * A commenting block's Filter (`workspace/docs/commenting.md`): Project, to
 * show one project's posts in place of every project's (Part 18), and
 * Keyword, to show one keyword's posts (Part 31). Clear shows every
 * project's posts again. Keywords belong to a project, so with a project
 * picked only its keywords are offered, and each one names its project
 * otherwise. On Reddit's Sent, Account shows one account's comments
 * (Features task Part 5).
 */
export function CommentingFilter({
  network,
  projects,
  project,
  keywords,
  keyword,
  accounts = null,
  account,
  onChange,
}: {
  /** The network's name, for the rows' ids. */
  network: string
  projects: { id: string; name: string }[]
  project: string | undefined
  /** The keywords to narrow to; null leaves the Keyword row out, as on the Keywords row itself. */
  keywords: { id: string; label: string; projectName: string }[] | null
  keyword: string | undefined
  /** The accounts Sent's comments came from, for its Account row; null leaves the row out. */
  accounts?: { id: string; label: string }[] | null
  account?: string
  onChange: (patch: { project?: string; keyword?: string; account?: string }) => void
}) {
  const count = (project ? 1 : 0) + (keyword ? 1 : 0) + (account ? 1 : 0)
  return (
    <FilterPopover count={count} onClear={() => onChange({ project: undefined, keyword: undefined, account: undefined })} save={null} contentClassName="w-64">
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
      {accounts ? (
        <FilterPick
          id={`${network}-commenting-account`}
          label="Account"
          value={account}
          any="Every account"
          options={accounts.map((each): [string, string] => [each.id, each.label])}
          onChange={(next) => onChange({ account: next })}
        />
      ) : null}
    </FilterPopover>
  )
}
