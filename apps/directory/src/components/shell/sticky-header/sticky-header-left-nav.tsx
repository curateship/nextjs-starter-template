"use client"

import * as React from "react"
import { ChevronDownIcon, EllipsisVerticalIcon } from "lucide-react"
import { Link } from "@tanstack/react-router"

import { SpacerMark } from "@/components/shell/sidebar/spacer-mark"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useIsMobile } from "@/hooks/use-mobile"
import type { ShellSpacerStyle } from "@/lib/custom-shell"
import { isExternalHref, toLinkProps } from "@/lib/nav/nav-href"
import { dotsMenuLook } from "@/lib/layout/dots-menu-look"
import { cn } from "@/lib/utils"

export type StickyHeaderLeftNavLink = {
  label: string
  active?: boolean
  href?: string
  icon?: React.ReactNode
  external?: boolean
  onClick?: React.MouseEventHandler<HTMLElement>
  /** Set on a spacer, which is drawn as its mark and is not a link. */
  spacer?: ShellSpacerStyle
}

type StickyHeaderLeftNavProps = {
  navLinks: StickyHeaderLeftNavLink[]
  /**
   * Most links to draw in the row before the rest fold into a "more" menu.
   * Zero — the default — draws every one of them, as the bar always did.
   * Spacers are not links and do not count.
   */
  limit?: number
}

const navLinkClassName =
  "inline-flex h-8 items-center gap-1.5 rounded-md text-sm font-medium transition-all"

function NavLinkBody({ link }: { link: StickyHeaderLeftNavLink }) {
  return (
    <>
      {link.icon ? (
        <span className="flex h-3.5 w-3.5 items-center justify-center">
          {link.icon}
        </span>
      ) : null}
      {link.label}
    </>
  )
}

/**
 * One top-bar link.
 *
 * An in-app destination uses the router's own `Link`, which builds a real
 * `href` and navigates itself — so the page is fetched ahead of the click, and
 * middle-click and open-in-new-tab work like they do anywhere else on the web.
 * They did not before, when every link was a bare `<a>` whose click was
 * cancelled in favour of a manual navigate.
 *
 * Whether a link is the page you are on is decided once, by the shell
 * (`isActiveShellHref`), and handed down as `active`. The router could work
 * that out itself through `activeProps`, but then the top bar and the sidebar
 * would answer the same question two different ways, so it stays where it is.
 */
function NavLink({
  link,
  className,
}: {
  link: StickyHeaderLeftNavLink
  className?: string
}) {
  const classes = cn(
    navLinkClassName,
    // The light grey at half, as the left menu's selected link (Tyler, 8 Nov
    // 2026: "make sidebar and topnav selected to light gray").
    link.active ? "bg-muted/50 text-foreground" : "hover:bg-muted/50",
    className
  )

  if (!link.href) {
    return (
      <button
        type="button"
        onClick={
          link.onClick as React.MouseEventHandler<HTMLButtonElement> | undefined
        }
        className={classes}
      >
        <NavLinkBody link={link} />
      </button>
    )
  }

  if (link.external || isExternalHref(link.href)) {
    return (
      <a
        href={link.href}
        target="_blank"
        rel="noreferrer"
        onClick={link.onClick}
        className={classes}
        aria-current={link.active ? "page" : undefined}
      >
        <NavLinkBody link={link} />
      </a>
    )
  }

  return (
    <Link
      {...toLinkProps(link.href)}
      onClick={link.onClick}
      className={classes}
      aria-current={link.active ? "page" : undefined}
    >
      <NavLinkBody link={link} />
    </Link>
  )
}

/**
 * The same link as a menu row.
 *
 * It has to hand `...rest` down to the anchor it renders. This sits under a
 * `DropdownMenuItem asChild`, which passes the row's styling, its `menuitem`
 * role and the handler that closes the menu in as props — and a component that
 * quietly drops them renders a bare, unstyled `<a>` that screen readers do not
 * read as a menu row. It used to do exactly that.
 */
function MenuNavLink({
  link,
  className,
  onClick,
  ...rest
}: {
  link: StickyHeaderLeftNavLink & { href: string }
} & Omit<React.ComponentProps<"a">, "href">) {
  const classes = cn(className, link.active && "bg-accent text-accent-foreground")

  // Both handlers matter: the menu's own (close on pick) and the link's.
  const handleClick: React.MouseEventHandler<HTMLAnchorElement> = (event) => {
    onClick?.(event)
    link.onClick?.(event)
  }

  if (link.external || isExternalHref(link.href)) {
    return (
      <a
        {...rest}
        href={link.href}
        target="_blank"
        rel="noreferrer"
        onClick={handleClick}
        className={classes}
        aria-current={link.active ? "page" : undefined}
      >
        <NavLinkBody link={link} />
      </a>
    )
  }

  return (
    <Link
      {...rest}
      {...toLinkProps(link.href)}
      onClick={handleClick}
      className={classes}
      aria-current={link.active ? "page" : undefined}
    >
      <NavLinkBody link={link} />
    </Link>
  )
}

/**
 * The links as menu rows. Shared by the phone menu, which folds the whole row
 * away, and by the overflow menu that holds whatever ran past the limit.
 */
function NavMenuItems({ links }: { links: StickyHeaderLeftNavLink[] }) {
  return (
    <>
      {links.map((link, index) =>
        link.spacer ? (
          <div
            key={`spacer-${index}`}
            aria-hidden
            className="flex h-3 items-center px-1.5"
          >
            <SpacerMark style={link.spacer} across />
          </div>
        ) : link.href ? (
          <DropdownMenuItem key={`${link.href}-${link.label}`} asChild>
            <MenuNavLink link={{ ...link, href: link.href }} />
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            key={`${link.href}-${link.label}`}
            className={cn(link.active && "bg-accent text-accent-foreground")}
            onClick={
              link.onClick as
                | React.MouseEventHandler<HTMLDivElement>
                | undefined
            }
          >
            <NavLinkBody link={link} />
          </DropdownMenuItem>
        )
      )}
    </>
  )
}

export function StickyHeaderLeftNav({
  navLinks,
  limit = 0,
}: StickyHeaderLeftNavProps) {
  const isMobile = useIsMobile()

  if (!navLinks.length) {
    return null
  }

  if (isMobile) {
    if (navLinks.length === 1) {
      return <NavLink link={navLinks[0]} className="px-2.5" />
    }

    const activeLink = navLinks.find((link) => link.active) ?? navLinks[0]

    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {/* No width cap. The button takes the room its name needs and gives
              way only when the row genuinely runs out, which `min-w-0 shrink`
              and the truncate below already handle. A fixed cap cut "Hyper
              Liquid" down to "Hyper Li…" on a header with room to spare. */}
          <Button variant="ghost" className="min-w-0 shrink gap-1.5">
            {activeLink.icon ? (
              <span className="flex h-3.5 w-3.5 items-center justify-center">
                {activeLink.icon}
              </span>
            ) : null}
            <span className="min-w-0 truncate">{activeLink.label}</span>
            <ChevronDownIcon className="size-3" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <NavMenuItems links={navLinks} />
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  // Anything past the limit folds away, one link included: the row shows the
  // number that was asked for, rather than quietly allowing an extra. The row
  // ends on the last link it may show, so a spacer never ends up against the
  // three dots, and the menu starts on a link.
  const links = navLinks.filter((link) => !link.spacer)
  const overflowing = limit > 0 && links.length > limit
  const shownLinks = overflowing
    ? navLinks.slice(0, navLinks.indexOf(links[limit - 1]) + 1)
    : navLinks
  const overflowLinks = overflowing
    ? navLinks.slice(navLinks.indexOf(links[limit]))
    : []
  const overflowCount = links.length - limit

  return (
    <div className="inline-flex h-8 items-center gap-1 rounded-md">
      {shownLinks.map((link, index) =>
        link.spacer ? (
          <span
            key={`spacer-${index}`}
            aria-hidden
            className="flex w-3 shrink-0 items-center justify-center"
          >
            <SpacerMark style={link.spacer} />
          </span>
        ) : (
          <NavLink
            key={`${link.href}-${link.label}`}
            link={link}
            className="px-3"
          />
        )
      )}

      {/* Whatever ran past the limit. The page you are on can end up in here,
          in which case nothing in the row is highlighted — the row shows the
          first few links, full stop, rather than shuffling to keep the current
          page visible. */}
      {overflowLinks.length > 0 ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="bg-muted/60"
              aria-label={
                overflowCount === 1
                  ? "1 more link"
                  : `${overflowCount} more links`
              }
            >
              <EllipsisVerticalIcon className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          {/* Sized to its own labels. A menu matches its button's width by
              default, and this button is a 32px square, so the names inside
              were being cut off mid-word. */}
          <DropdownMenuContent align="start" className={cn(dotsMenuLook, "w-auto min-w-40")}>
            <NavMenuItems links={overflowLinks} />
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  )
}
