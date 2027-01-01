import type { CrmFrame } from "@/components/crm/crm-frame"
import { loadCategories, type Category } from "@/lib/api/directory/categories"
import { type CustomSection, loadCustomSectionRows, loadCustomSections, type CustomSectionSummary } from "@/lib/api/directory/custom-sections"
import { loadPostsPage, type PostsPage } from "@/lib/api/posts/posts"
import { loadPostKinds, loadPostTemplates, loadSeriesPage, type SeriesPage } from "@/lib/api/posts/setup"
import { readOneOf } from "@/lib/nav/list-search"
import type { PostKind } from "@/lib/posts/post-kinds"
import type { PostTemplate } from "@/lib/posts/post-templates"
import { SERIES_SORT_COLUMNS } from "@/lib/posts/post-series"
import { POST_SORT_COLUMNS } from "@/lib/posts/post-sort"
import { postsSectionOf, type PostsSearch } from "@/lib/posts/posts-dashboard-search"

/** What the Posts row's Filter and Select pick from. */
export type PostChoices = { categories: Category[]; kinds: PostKind[]; series: { id: string; title: string }[] }

/**
 * What the route reads for the Posts dashboard's row showing. Each row reads
 * only its own records.
 */
export type PostsLoaded =
  | { section: "overview" }
  | ({ section: "posts"; page: PostsPage; sections: CustomSection[] } & PostChoices)
  | { section: "series"; page: SeriesPage }
  | { section: "kinds"; kinds: PostKind[] }
  | { section: "templates"; templates: PostTemplate[] }
  | { section: "fields"; sections: CustomSectionSummary[] }

/** What every row of the dashboard is handed by the frame. */
export type PostsSectionProps<Data> = {
  data: Data
  search: PostsSearch
  frame: CrmFrame
  /** Something changed: the counts on the left and the list read again. */
  onChanged: () => Promise<unknown>
}

/** The most series Filter offers. A site with more finds one in the Series row. */
const SERIES_CHOICES = 200

async function loadChoices(): Promise<PostChoices> {
  const [categories, kinds, series] = await Promise.all([
    loadCategories(),
    loadPostKinds(),
    loadSeriesPage({ sort: "title", limit: SERIES_CHOICES }),
  ])
  return { categories, kinds, series: series.series.map(({ id, title }) => ({ id, title })) }
}

export async function loadPostsSection(search: PostsSearch): Promise<PostsLoaded> {
  const section = postsSectionOf(search)
  switch (section) {
    case "overview":
      return { section }
    case "fields":
      return { section, sections: await loadCustomSectionRows("post") }
    case "kinds":
      return { section, kinds: await loadPostKinds() }
    case "templates":
      return { section, templates: await loadPostTemplates() }
    case "series": {
      const page = await loadSeriesPage({
        search: search.q,
        sort: readOneOf(search.sort, SERIES_SORT_COLUMNS),
        direction: search.direction,
        page: search.page,
        limit: search.size,
      })
      return { section, page }
    }
    case "posts": {
      const [page, choices, sections] = await Promise.all([
        loadPostsPage({
          search: search.q,
          categoryId: search.category,
          kindId: search.kind,
          seriesId: search.series,
          show: search.show,
          filled: search.filled,
          tab: search.tab ?? "published",
          sort: readOneOf(search.sort, POST_SORT_COLUMNS),
          direction: search.direction,
          days: search.days,
          page: search.page,
          limit: search.size,
        }),
        loadChoices(),
        loadCustomSections("post"),
      ])
      return { section, page, sections, ...choices }
    }
  }
}
