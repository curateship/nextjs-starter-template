import * as React from "react"
import { createPortal } from "react-dom"

import { ProjectSubChoice } from "@/components/content-app/project-top"
import { CrmListHeader } from "@/components/crm/crm-row"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ErrorRow } from "@/components/ui/error-row"
import { LoadingRow } from "@/components/ui/loading-row"

type CrmListHeaderProps = React.ComponentProps<typeof CrmListHeader>

/**
 * The header of a list that is not drawn by the shared `RecordsList`: the
 * shell's `CrmListHeader` in the 31 Dec 2026 shape (Tyler: "31 Dec shape"),
 * which reads tabs or name, "N selected", the search box, Select, Filter, the
 * list's own dropdowns, then New.
 *
 * A list's own dropdown can be handed in as `choices`, or drawn anywhere inside
 * the header wrapped in `HeaderChoice`, which moves it to the same spot. That
 * lets a network module hand its "Which list" dropdown down with its tabs. On
 * a project's page the project's own dropdown (`ProjectSubChoice`) is first of them.
 */
export function ListHeader({
  choices,
  view,
  ...rest
}: CrmListHeaderProps & {
  /** The list's own dropdowns: which list or which kind shows. */
  choices?: React.ReactNode
}) {
  // The spot after Filter that `HeaderChoice` draws into.
  const [spot, setSpot] = React.useState<HTMLSpanElement | null>(null)
  return (
    <ChoiceSpot.Provider value={spot}>
      <CrmListHeader
        {...rest}
        view={
          <>
            <ProjectSubChoice />
            {choices}
            <span ref={setSpot} className="contents" />
            {view}
          </>
        }
      />
    </ChoiceSpot.Provider>
  )
}

/**
 * A middle that is not a list: the header with the list's tabs, and under it
 * whatever is handed in, such as a rack's Shelf or a list still being read.
 * `reopen` names the right panel, whose arrow shows here once it is hidden.
 */
export function PlainMiddle({
  heading,
  tabs,
  reopen,
  menuLabel = "More",
  menuItems,
  children,
}: {
  /** An icon and a name, for a list with no tabs. */
  heading?: React.ComponentProps<typeof MiddleHeading>
  tabs?: React.ReactNode
  reopen: string
  menuLabel?: string
  menuItems?: CrmListHeaderProps["menuItems"]
  children: React.ReactNode
}) {
  return (
    <div className="@container flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-card">
      <ListHeader
        tabs={
          heading ? (
            <MiddleHeading {...heading} />
          ) : (
            <>
              <PanelReopenButton side="left" label="Show the menu" />
              {tabs}
            </>
          )
        }
        end={<PanelReopenButton side="right" label={reopen} />}
        menuLabel={menuLabel}
        menuItems={menuItems}
        search={null}
        massSelect={null}
      />
      {children}
    </div>
  )
}

/** The middle while its rows are read, or what went wrong, under the list's own tabs. */
export function WaitingMiddle({
  label,
  error,
  onRetry,
  ...header
}: {
  heading?: React.ComponentProps<typeof MiddleHeading>
  tabs?: React.ReactNode
  reopen: string
  /** "Reading your voices". */
  label: string
  error: string | null
  onRetry: () => void
}) {
  return <PlainMiddle {...header}>{error ? <ErrorRow message={error} onRetry={onRetry} className="p-4" /> : <LoadingRow label={label} />}</PlainMiddle>
}

/**
 * The outline look the shell's list header gives every ghost button, for a
 * toolbar drawn outside it, so every button in Content looks the same (Tyler,
 * 27 Nov 2026: "All buttons should look like this"). Copied from
 * `CrmListHeader`, a shell file that does not export it.
 */
export const OUTLINED_TOOLBAR =
  "[&_[data-variant=ghost]]:bg-background [&_[data-variant=ghost]:hover]:bg-muted [&_[data-variant=ghost]]:border-zinc-200/60 [&_[data-variant=outline]]:border-zinc-200/60 [&_input]:border-zinc-200/60 dark:[&_[data-variant=ghost]]:border-zinc-700/60 dark:[&_[data-variant=outline]]:border-zinc-700/60 dark:[&_input]:border-zinc-700/60"

/** The spot in a `ListHeader` after Filter; undefined outside one. */
export const ChoiceSpot = React.createContext<HTMLSpanElement | null | undefined>(undefined)

/**
 * A list's own dropdown, drawn after Filter in the `ListHeader` it sits
 * in, wherever in that header it is written. Outside a `ListHeader`, as
 * in a shell table's toolbar, it draws where it stands.
 */
export function HeaderChoice({ children }: { children: React.ReactNode }) {
  const spot = React.useContext(ChoiceSpot)
  if (spot === undefined) return <>{children}</>
  // The spot is set as the header first draws, before the browser paints.
  return spot ? createPortal(children, spot) : null
}
