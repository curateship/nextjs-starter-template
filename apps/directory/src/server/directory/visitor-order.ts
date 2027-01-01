import { asc, desc, sql, type SQLWrapper } from "drizzle-orm"

import { type VisitorSort, visitorSortDirection } from "@/lib/directory/visitor-sort"

/** A stage's place in its own order, New first, rather than A to Z. */
export const stageOrder = (stage: SQLWrapper, stages: readonly string[]) =>
  sql`array_position(array[${sql.join(
    stages.map((each) => sql`${each}`),
    sql`, `
  )}]::text[], ${stage}::text)`

/** A list of messages from visitors in order. The id breaks ties, so a page boundary never repeats or skips one. */
export function visitorOrder(
  { sort = "when", direction = visitorSortDirection(sort) }: VisitorSort,
  row: { person: SQLWrapper; about: SQLWrapper; place?: SQLWrapper; stage?: SQLWrapper; when: SQLWrapper; booked?: SQLWrapper; id: SQLWrapper }
) {
  const turned = direction === "asc" ? asc : desc
  const by = { ...row, person: sql`lower(${row.person})`, about: sql`lower(${row.about})`, place: row.place && sql`lower(${row.place})` }[sort] ?? row.when
  return [turned(by), asc(row.id)]
}
