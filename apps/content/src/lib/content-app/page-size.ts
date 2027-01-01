import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"

/** `?size=`, one of the rows per page a list offers. Left out, the list has the setting's. */
export function readPageSize(value: unknown): number | undefined {
  return DASHBOARD_ROWS_PER_PAGE_OPTIONS.find((size) => size === Number(value))
}
