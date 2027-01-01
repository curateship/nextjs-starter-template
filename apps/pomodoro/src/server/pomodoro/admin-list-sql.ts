import { eq, sql, type SQL } from "drizzle-orm"
import type { AnyPgColumn } from "drizzle-orm/pg-core"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The one row an open record asks for by its id, whatever page, search or
 * filter its list is on. An id from a link typed by hand that is no uuid
 * matches nothing, where Postgres would refuse the whole read.
 */
export function onlyRow(column: AnyPgColumn, id: string): SQL {
  return column.columnType === "PgUUID" && !UUID.test(id) ? sql`false` : eq(column, id)
}

/** A sort whose empty values come last both ways, where Postgres puts them first on the way down. */
export function emptiesLast(column: SQL | AnyPgColumn, direction: "asc" | "desc"): SQL {
  return direction === "asc" ? sql`${column} asc nulls last` : sql`${column} desc nulls last`
}
