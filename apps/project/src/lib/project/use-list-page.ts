import * as React from "react"

import { useOptionalShellRuntime } from "@/components/shell/shell-layout"
import { DEFAULT_DASHBOARD_ROWS_PER_PAGE } from "@/lib/custom-shell"

/**
 * One page of a list that is whole in the browser, and what the shell's
 * `ListPager` draws under it: nothing until there is a second page. The page
 * and how many rows it has are in the address; without them it is the site's
 * own rows per page.
 */
export function useListPage<Row>(found: readonly Row[], { page = 1, size }: { page?: number; size?: number }) {
  const usual = useOptionalShellRuntime()?.config.dashboardRowsPerPage ?? DEFAULT_DASHBOARD_ROWS_PER_PAGE
  const pageSize = size ?? usual
  const current = Math.min(page, Math.max(1, Math.ceil(found.length / pageSize)))
  // The same rows until the list changes: a row just dropped waits on them (`RecordsList`).
  const rows = React.useMemo(() => found.slice((current - 1) * pageSize, current * pageSize), [found, current, pageSize])
  return {
    rows,
    // A size picked here keeps the pager, or there would be no way back from it.
    pager: found.length > pageSize || size ? { page: current, pageSize, total: found.length } : null,
  }
}
