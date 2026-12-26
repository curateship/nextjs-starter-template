import { useRouterState } from "@tanstack/react-router"

import { useRememberProjectsPage } from "@/components/content-app/coming-back"
import { useNoteEditorMoves } from "@/components/content-app/editor-back"
import { useShellRuntime } from "@/components/shell/shell-layout"
import { StickyHeaderLeftNav } from "@/components/shell/sticky-header/sticky-header-left-nav"
import type { AppHeaderLeftContentProps } from "@/lib/app-options"
import { editorAt } from "@/lib/content-app/editor-came-from"
import {
  canSeeShellEntry,
  isActiveShellHref,
  isShellEntryNamed,
  isShellEntryVisible,
  isShellItem,
  renderShellIcon,
} from "@/lib/custom-shell"

const PROJECTS = "/admin/projects"

/**
 * Content's top left (`header.leftContent` in `src/app/options.ts`). The
 * shell's own everywhere but the video editor, the carousel editor and the
 * Thumbnail editor, which are no links of the left menu, so the shell drew
 * nothing there (Tyler, 27 Nov 2026: "why doesnt the editor have the top
 * nav"). Each editor belongs under Projects, so it draws what the Projects
 * dashboard draws: Projects, marked, then the links under it in the left menu,
 * Anti Detect among them (Tyler, 3 Dec 2026: "the editors is missing
 * anti-detect left nav").
 *
 * Only for "Left menu links", the default of Settings → Top left shows; a
 * breadcrumb or shortcuts stay the shell's.
 */
export default function ContentHeaderLeft({ role, fallback }: AppHeaderLeftContentProps) {
  // Drawn on every admin page, so it is where each editor learns the page it was opened from.
  useNoteEditorMoves()
  // And where Projects in the left menu learns the page to go back to (coming-back.md).
  useRememberProjectsPage()
  const path = useRouterState({ select: (state) => state.location.pathname })
  const { config } = useShellRuntime()
  const mode = role === "admin" ? config.topLeftMode : config.memberTopLeftMode
  if (mode !== "sidebar" || !editorAt(path)) return <>{fallback}</>
  const projects = config.sections
    .flatMap((section) => section.entries.filter(isShellItem))
    .find((item) => canSeeShellEntry(item, role) && isShellEntryNamed(item) && isActiveShellHref(item.href, PROJECTS))
  if (!projects) return <>{fallback}</>
  const under = (projects.children ?? []).filter(
    (child) => isShellEntryVisible(child) && canSeeShellEntry(child, role) && isShellEntryNamed(child)
  )
  return (
    <StickyHeaderLeftNav
      navLinks={[
        { label: projects.label, href: projects.href, icon: renderShellIcon(projects.icon, "h-3.5 w-3.5"), active: true },
        ...under.map((child) => ({
          label: child.label,
          href: child.href,
          icon: child.icon ? renderShellIcon(child.icon, "h-3.5 w-3.5") : undefined,
          active: false,
        })),
      ]}
      limit={config.topLeftNavLimit}
    />
  )
}
