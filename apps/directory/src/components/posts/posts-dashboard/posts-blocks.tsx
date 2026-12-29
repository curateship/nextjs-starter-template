import * as React from "react"
import { EyeIcon, EyeOffIcon, LayoutDashboardIcon, TagIcon } from "lucide-react"

import { blockView, useBlockCount, useBlockMenu } from "@/components/shared/notes/block-card"
import { DashboardsRows } from "@/components/shared/notes/dashboards-rows"
import { blockNode, keepOnPage, type AppBlock } from "@/components/shared/notes/note-block-nodes"
import { SideRows } from "@/components/shared/notes/side-rows"
import { POSTS_CATEGORIES_NODE, POSTS_SECTIONS_NODE } from "@/lib/posts/posts-dashboard-page"
import {
  POSTS_LIST_SECTIONS,
  POSTS_SECTION_LABELS,
  POSTS_SECTIONS,
  type PostsListSection,
  type PostsSection,
} from "@/lib/posts/posts-dashboard-search"
import { orderSections } from "@/lib/layout/styling-values"

/**
 * The Posts dashboard's own "/" blocks on its left page (task posts/01, Part
 * 1), drawn the way the Events dashboard's are:
 *
 * - **Dashboards**, fixed: the rows, the one showing picked, each with its
 *   count. Its ⋮ shows and hides every row but Overview and drags them into
 *   order.
 * - **Categories**: the categories with posts in them. A click narrows Posts to
 *   one; clicking it again lets it go.
 */

export type PostsBlocks = {
  section: PostsSection
  onPickSection: (section: PostsSection) => void
  hiddenSections: readonly PostsListSection[]
  sectionOrder: readonly PostsListSection[]
  onSectionsChange: (sections: { hidden: PostsListSection[]; order: PostsListSection[] }) => void
  /** Each row's count. Null while it is read. */
  counts: Record<PostsSection, number | null>
  categories: { id: string; name: string; count: number }[]
  /** The category Posts is narrowed to, or "". */
  activeCategory: string
  onCategory: (categoryId: string) => void
}

const Context = React.createContext<PostsBlocks | null>(null)

export function PostsBlocksProvider({ value, children }: { value: PostsBlocks; children: React.ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

const listOnly = (sections: readonly string[]): PostsListSection[] =>
  sections.filter((section): section is PostsListSection => (POSTS_LIST_SECTIONS as readonly string[]).includes(section))

function NotHere() {
  return <p className="p-3 text-xs text-muted-foreground">This block shows on the Posts dashboard.</p>
}

export function PostsSectionsBlock() {
  const blocks = React.useContext(Context)
  const hidden: readonly PostsSection[] = blocks?.hiddenSections ?? []
  const ordered = orderSections(POSTS_SECTIONS, blocks?.sectionOrder ?? [])
  const change = blocks?.onSectionsChange
  useBlockMenu(
    change
      ? ordered
          .filter((section) => (POSTS_LIST_SECTIONS as readonly string[]).includes(section))
          .map((section) => {
            const isHidden = hidden.includes(section)
            return {
              label: POSTS_SECTION_LABELS[section],
              ariaLabel: `${isHidden ? "Show" : "Hide"} ${POSTS_SECTION_LABELS[section]}`,
              muted: isHidden,
              keepOpen: true,
              end: isHidden ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />,
              sortKey: section,
              onSelect: () =>
                change({
                  hidden: listOnly(isHidden ? hidden.filter((other) => other !== section) : [...hidden, section]),
                  order: listOnly(ordered),
                }),
            }
          })
      : undefined,
    change ? (keys) => change({ hidden: listOnly(hidden), order: listOnly(keys) }) : undefined
  )
  if (!blocks) return <NotHere />
  return (
    <DashboardsRows
      current={blocks.section}
      onPick={blocks.onPickSection}
      sections={ordered
        .filter((section) => section === blocks.section || !hidden.includes(section))
        .map((section) => ({
          key: section,
          label: POSTS_SECTION_LABELS[section],
          value: blocks.counts[section]?.toLocaleString(),
        }))}
    />
  )
}

function CategoriesBlock() {
  const blocks = React.useContext(Context)
  useBlockCount(blocks?.categories.length || undefined)
  if (!blocks) return <NotHere />
  return (
    <SideRows
      empty="No post is in a category yet."
      rows={blocks.categories.map((category) => ({
        key: category.id,
        name: category.name,
        value: category.count.toLocaleString(),
        picked: blocks.activeCategory === category.id,
        onPress: () => blocks.onCategory(blocks.activeCategory === category.id ? "" : category.id),
      }))}
    />
  )
}

const SectionsView = blockView({
  kind: "directory-posts-sections",
  title: "Dashboards",
  icon: <LayoutDashboardIcon />,
  Draw: PostsSectionsBlock,
  fixed: true,
})

const CategoriesView = blockView({
  kind: "directory-posts-categories",
  title: "Categories",
  icon: <TagIcon />,
  Draw: CategoriesBlock,
})

/** Dashboards (fixed, never in the "/" list), then Categories under Advanced blocks. */
export const POSTS_APP_BLOCKS: readonly AppBlock[] = [
  {
    key: "postsSections",
    label: "Dashboards",
    icon: LayoutDashboardIcon,
    node: POSTS_SECTIONS_NODE,
    extension: keepOnPage(blockNode(POSTS_SECTIONS_NODE, {}, SectionsView)),
    offered: false,
  },
  {
    key: "postsCategories",
    label: "Categories",
    icon: TagIcon,
    node: POSTS_CATEGORIES_NODE,
    extension: blockNode(POSTS_CATEGORIES_NODE, {}, CategoriesView),
  },
]
