import * as React from "react"
import { Link, useNavigate } from "@tanstack/react-router"

import { HeaderBack } from "@/components/shared/header-back"
import { flowRowTarget, type FlowTarget } from "@/lib/video/flow/flow-place"
import type { FlowSearch } from "@/lib/video/flow/flow-search"

/**
 * Where Flow's screens are drawn (`src/lib/video/flow/flow-place.ts`): the
 * Projects dashboard's Flow row, or a project's Flow tab. The tables, the
 * builder and a run's steps ask it where an address leads, what to read again
 * after a change, and which project a run started here belongs to.
 */
export type FlowPlace = {
  target: (search: FlowSearch) => FlowTarget
  /** Reads the lists showing again, after a flow or run was made, changed or deleted. */
  refresh: () => Promise<void>
  /** The project the screens are inside: a run started here belongs to it. */
  projectId: string | null
  /** Where a run's arrow leads: the flow's canvas on the Flow row, the project's runs inside a project. */
  runBack: (run: { flowId: string | null }) => { search: FlowSearch; label: string } | null
}

const DASHBOARD_PLACE: FlowPlace = {
  target: flowRowTarget,
  refresh: async () => undefined,
  projectId: null,
  runBack: (run) => (run.flowId ? { search: { edit: run.flowId }, label: "Back to the canvas" } : null),
}

const FlowPlaceContext = React.createContext<FlowPlace>(DASHBOARD_PLACE)

export const FlowPlaceProvider = FlowPlaceContext.Provider

export function useFlowPlace() {
  return React.useContext(FlowPlaceContext)
}

/** The Flow row's place, with the dashboard's own way to read its lists again. */
export function flowRowPlace(refresh: () => Promise<void>): FlowPlace {
  return { ...DASHBOARD_PLACE, refresh }
}

/** Goes to a Flow address in the place showing. */
export function useFlowGo() {
  const navigate = useNavigate()
  const { target } = useFlowPlace()
  return React.useCallback(
    (search: FlowSearch, options: { replace?: boolean } = {}) => {
      const to = target(search)
      if (to.projectId === null) void navigate({ to: "/admin/projects", search: to.search, replace: options.replace })
      else void navigate({ to: "/admin/projects/$projectId", params: { projectId: to.projectId }, search: to.search, replace: options.replace })
    },
    [navigate, target]
  )
}

/** A link to a Flow address in the place showing. */
export function FlowLink({
  to,
  ...anchor
}: { to: FlowSearch } & Omit<React.ComponentProps<"a">, "href" | "ref">) {
  const { target } = useFlowPlace()
  const where = target(to)
  return where.projectId === null ? (
    <Link to="/admin/projects" search={where.search} {...anchor} />
  ) : (
    <Link to="/admin/projects/$projectId" params={{ projectId: where.projectId }} search={where.search} {...anchor} />
  )
}

/** The arrow back to a Flow address, a real link, so it can open in a new tab. */
export function FlowBack({ to, label }: { to: FlowSearch; label: string }) {
  const { target } = useFlowPlace()
  const where = target(to)
  return where.projectId === null ? (
    <HeaderBack label={label} to="/admin/projects" search={where.search as never} />
  ) : (
    <HeaderBack label={label} to="/admin/projects/$projectId" params={{ projectId: where.projectId } as never} search={where.search as never} />
  )
}
