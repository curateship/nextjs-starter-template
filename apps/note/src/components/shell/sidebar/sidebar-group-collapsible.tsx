"use client"

import * as React from "react"
import { ChevronRight } from "lucide-react"

import { SpacerMark } from "@/components/shell/sidebar/spacer-mark"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar"
import {
  UNTITLED_SECTION_LABEL,
  type ShellSpacerStyle,
} from "@/lib/custom-shell"
import { cn } from "@/lib/utils"
import {
  collapseStorageKey,
  useRememberedCollapse,
} from "@/lib/remembered-choice"

type SidebarGroupChild = {
  id: string
  label: string
  href: string
  /** Set on a spacer, which is drawn as its mark and is not a link. */
  spacer?: ShellSpacerStyle
  icon?: React.ReactNode
  active?: boolean
}

export type SidebarGroupEntry =
  | {
      type: "divider"
      id: string
      label: string
    }
  | {
      type: "item"
      id: string
      label: string
      href: string
      icon?: React.ReactNode
      active?: boolean
      children?: SidebarGroupChild[]
    }

type SidebarGroupProps = {
  id: string
  title: string
  entries: SidebarGroupEntry[]
  onNavigate?: (href: string) => void
}

function getNavLinkProps(
  href: string,
  onClick: () => void,
  onNavigate?: (href: string) => void
) {
  const isExternal =
    href.startsWith("http://") ||
    href.startsWith("https://") ||
    href.startsWith("mailto:")

  return {
    href,
    target: isExternal ? "_blank" : undefined,
    rel: isExternal ? "noreferrer" : undefined,
    onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (!isExternal) {
        event.preventDefault()
        onNavigate?.(href)
      }

      onClick()
    },
  }
}

/**
 * One nav link, with its children folded underneath.
 *
 * Whether it is folded open is remembered per browser, the same way the section
 * headings are. Without that the row forgets the moment it is drawn again — a
 * reload, a fresh sign-in, or the section above it being closed and reopened —
 * and springs back open on every page that sits inside it.
 */
function SidebarCollapsibleItem({
  entry,
  onNavClick,
  onNavigate,
}: {
  entry: Extract<SidebarGroupEntry, { type: "item" }>
  onNavClick: () => void
  onNavigate?: (href: string) => void
}) {
  const { state } = useSidebar()
  const hasChildren = Boolean(entry.children?.length)
  const hasActiveChild = Boolean(entry.children?.some((child) => child.active))
  const [open, setOpen, noFlashKey] = useRememberedCollapse(
    collapseStorageKey.sidebarItem(entry.id),
    entry.active || hasActiveChild
  )

  return (
    <Collapsible
      asChild
      open={open}
      onOpenChange={setOpen}
      className="group/collapsible"
    >
      <SidebarMenuItem>
        <div
          data-active={entry.active}
          className="relative flex w-full items-center rounded-md transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground data-active:bg-sidebar-accent/50 data-active:text-sidebar-accent-foreground"
        >
          <SidebarMenuButton
            asChild
            tooltip={entry.label}
            isActive={entry.active}
            isCurrent={
              entry.active &&
              (!hasActiveChild || !open || state === "collapsed")
            }
            // The name has the whole row; it gives the arrow room only while
            // the arrow shows (Tyler, 9 Nov 2026: "theres still too much
            // space here for the text to truncate").
            className={cn(
              "flex-1 hover:bg-transparent active:bg-transparent data-active:bg-transparent data-open:hover:bg-transparent",
              state === "expanded" && hasChildren && "group-hover/collapsible:pr-8 has-[~button:focus-visible]:pr-8"
            )}
          >
            <a {...getNavLinkProps(entry.href, onNavClick, onNavigate)}>
              {entry.icon}
              <span>{entry.label}</span>
            </a>
          </SidebarMenuButton>
          {state === "expanded" && hasChildren ? (
            <CollapsibleTrigger asChild>
              <button
                type="button"
                // Over the row's end rather than beside the name, so an
                // arrow nobody sees takes no room.
                className="absolute top-1/2 right-0 -translate-y-1/2 rounded-md p-2 opacity-0 transition-[opacity,color] hover:bg-transparent group-hover/collapsible:opacity-100 focus-visible:opacity-100"
                onClick={(event) => event.stopPropagation()}
              >
                <ChevronRight className="h-4 w-4 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                <span className="sr-only">Toggle {entry.label}</span>
              </button>
            </CollapsibleTrigger>
          ) : null}
        </div>
        {hasChildren ? (
          <CollapsibleContent data-collapse-key={noFlashKey}>
            {/* No gap on the right: a sub-link's name runs to the same edge
                as the links above it before it is cut short (Tyler, 18 Nov
                2026: "this sub-link has more room should it shouldnt
                truncate so early"). */}
            <SidebarMenuSub className="mr-0 pr-0">
              {entry.children?.map((child) => child.spacer ? (
                <li
                  key={child.id}
                  aria-hidden
                  className="flex h-3 items-center px-2"
                >
                  <SpacerMark style={child.spacer} across />
                </li>
              ) : (
                <SidebarMenuSubItem key={child.id}>
                  <SidebarMenuSubButton
                    asChild
                    isActive={child.active}
                    isCurrent={open && state === "expanded" && child.active}
                  >
                    <a {...getNavLinkProps(child.href, onNavClick, onNavigate)}>
                      {child.icon}
                      <span>{child.label}</span>
                    </a>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ))}
            </SidebarMenuSub>
          </CollapsibleContent>
        ) : null}
      </SidebarMenuItem>
    </Collapsible>
  )
}

export function SidebarCollapsible({
  id,
  title,
  entries,
  onNavigate,
}: SidebarGroupProps) {
  const { setOpenMobile } = useSidebar()
  const [open, setOpen, noFlashKey] = useRememberedCollapse(
    collapseStorageKey.sidebarSection(id)
  )
  const handleNavClick = React.useCallback(() => {
    setOpenMobile(false)
  }, [setOpenMobile])

  if (!entries.length) {
    return null
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <SidebarGroup className="px-2 py-0">
        <SidebarGroupLabel
          asChild
          className="group/section-label cursor-pointer justify-between pr-1"
        >
          <CollapsibleTrigger>
            <span className="truncate">{title || UNTITLED_SECTION_LABEL}</span>
            <ChevronRight className="opacity-0 transition-[opacity,transform] duration-200 group-hover/section-label:opacity-100 group-focus-visible/section-label:opacity-100 group-data-[state=open]/section-label:rotate-90" />
          </CollapsibleTrigger>
        </SidebarGroupLabel>
        <CollapsibleContent className="pb-2" data-collapse-key={noFlashKey}>
          <SidebarMenu>
            {entries.map((entry) => {
              if (entry.type === "divider") {
                return (
                  <li
                    key={entry.id}
                    className="px-2 py-2 group-data-[collapsible=icon]:hidden"
                  >
                    <div className="flex items-center gap-2 text-sidebar-foreground/45">
                      <div className="h-px flex-1 bg-sidebar-border" />
                      <span className="text-[10px] font-semibold uppercase tracking-[0.18em]">
                        {entry.label || "Divider"}
                      </span>
                      <div className="h-px flex-1 bg-sidebar-border" />
                    </div>
                  </li>
                )
              }

              return (
                <SidebarCollapsibleItem
                  key={entry.id}
                  entry={entry}
                  onNavClick={handleNavClick}
                  onNavigate={onNavigate}
                />
              )
            })}
          </SidebarMenu>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  )
}
