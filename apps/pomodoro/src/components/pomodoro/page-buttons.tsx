import * as React from "react"
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { pageNumbers } from "@/lib/pomodoro/page-numbers"

/**
 * Previous, the page numbers and Next, the same under every paged list on the
 * member pages. Pages count from 0. Give `onPage` for a list that pages in
 * place, or `link` for pages with an address of their own. At either end the
 * button is a real disabled one, because a link has no disabled state.
 */
export function PageButtons({
  page,
  pages,
  label,
  busy = false,
  onPage,
  link,
}: {
  page: number
  pages: number
  /** "Pages of sounds", for a screen reader. */
  label: string
  /** A page is on its way, so the buttons wait for it. */
  busy?: boolean
} & (
  | { onPage: (page: number) => void; link?: undefined }
  /** One link element to that page, holding what it is given. */
  | { link: (page: number, children: React.ReactNode) => React.ReactElement; onPage?: undefined }
)) {
  if (pages <= 1) return null
  const button = (
    to: number,
    children: React.ReactNode,
    props: Pick<React.ComponentProps<typeof Button>, "variant" | "size" | "disabled" | "aria-label" | "aria-current">
  ) =>
    link && !props.disabled ? (
      <Button asChild {...props}>
        {link(to, children)}
      </Button>
    ) : (
      <Button {...props} disabled={props.disabled || busy} onClick={() => onPage?.(to)}>
        {children}
      </Button>
    )
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-center gap-1 sm:gap-2">
      {button(
        page - 1,
        <>
          <ArrowLeftIcon aria-hidden="true" />
          <span className="max-sm:sr-only">Previous</span>
        </>,
        { variant: "outline", disabled: page <= 0 }
      )}
      {pageNumbers(page, pages).map((number, index) =>
        number === null ? (
          <span key={`gap-${index}`} aria-hidden="true" className="px-1 text-sm text-muted-foreground">
            …
          </span>
        ) : (
          <React.Fragment key={number}>
            {button(number, number + 1, {
              variant: number === page ? "default" : "outline",
              size: "icon",
              "aria-label": `Page ${number + 1}`,
              "aria-current": number === page ? "page" : undefined,
            })}
          </React.Fragment>
        )
      )}
      {button(
        page + 1,
        <>
          <span className="max-sm:sr-only">Next</span>
          <ArrowRightIcon aria-hidden="true" />
        </>,
        { variant: "outline", disabled: page + 1 >= pages }
      )}
    </nav>
  )
}
