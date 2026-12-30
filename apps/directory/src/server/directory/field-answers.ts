import { sql, type SQL } from "drizzle-orm"

import { fieldIsFor, type CustomSection } from "@/lib/directory/custom-fields"
import {
  countedFieldFilters,
  fieldFilterBoxes,
  fieldFilterToken,
  type DirectoryFieldFilter,
  type FieldFilterCondition,
} from "@/lib/directory/field-filters"
import type { CustomShellDb } from "@/server/db"

/**
 * Filtering on the site's own fields where a field can be for some records
 * only: a person's by role, a place's by kind (tasks people/01 and
 * city-tracker/01). An answer kept from a role or a kind somebody no longer
 * has shows nowhere, so it matches nothing and counts for nothing either.
 */

export type AnswerFilter = FieldFilterCondition & {
  /** The roles or kinds the field is for. Undefined is every one of them. */
  only?: string[]
}

/** The table whose rows hold the answers, and when a row has one of a list of roles or kinds. */
export type AnsweringTable = {
  /** The table's own name. Its `custom_values` holds the answers. */
  name: string
  /** `ids` is a list in SQL. */
  isOneOf: (ids: SQL) => SQL
}

const fieldOf = (sections: CustomSection[], wanted: { section: string; key: string }) =>
  sections.find((section) => section.slug === wanted.section)?.fields.find((field) => field.key === wanted.key)

/** Each condition with the roles or kinds its field is for, looked up in the site's own fields. */
export function withFieldOwners(sections: CustomSection[], conditions: FieldFilterCondition[]): AnswerFilter[] {
  return conditions.map((condition) => {
    const field = fieldOf(sections, condition)
    return { ...condition, only: field && fieldIsFor(field) }
  })
}

const valuesOf = (table: AnsweringTable) => sql.raw(`"${table.name}"."custom_values"`)

export function answerWhere(table: AnsweringTable, condition: AnswerFilter): SQL {
  const has = (answer: unknown) =>
    sql`${valuesOf(table)} @> ${JSON.stringify({ [condition.section]: { [condition.key]: answer } })}::jsonb`
  const answered = condition.kind === "toggle" ? has(true) : sql`(${sql.join(condition.answers.map(has), sql` or `)})`
  return condition.only ? sql`(${answered} and ${table.isOneOf(sql`string_to_array(${condition.only.join(",")}::text, ',')`)})` : answered
}

/**
 * The filter panel's fields with their counts. A field's own boxes are counted
 * without that field, so ticking one answer never empties the number beside
 * another. `where` is the list's own rule for the conditions it is given.
 */
export async function countAnswers(
  table: AnsweringTable,
  sections: CustomSection[],
  conditions: AnswerFilter[],
  ticked: readonly string[],
  where: (conditions: AnswerFilter[]) => SQL,
  database: CustomShellDb
): Promise<DirectoryFieldFilter[]> {
  const fields = fieldFilterBoxes(sections)
  if (!fields.length) return []
  const isOwn = (field: (typeof fields)[number], condition: AnswerFilter) =>
    condition.section === field.section && condition.key === field.key
  const free = fields.filter((field) => !conditions.some((condition) => isOwn(field, condition)))
  const batches = [free, ...fields.filter((field) => !free.includes(field)).map((field) => [field])].filter((batch) => batch.length)
  const ownersOf = (wanted: (typeof fields)[number]) => {
    const field = fieldOf(sections, wanted)
    return (field && fieldIsFor(field)?.join(",")) ?? null
  }
  const values = valuesOf(table)
  const counts = new Map<string, number>()
  await Promise.all(
    batches.map(async (batch) => {
      const others = conditions.filter((condition) => !batch.some((field) => isOwn(field, condition)))
      const result = await database.execute(sql`
        select
          wanted.section as "section",
          wanted.key as "key",
          jsonb_typeof(${values} -> wanted.section -> wanted.key) as "kind",
          ${values} -> wanted.section ->> wanted.key as "answer",
          count(*)::int as "count"
        from ${sql.raw(`"${table.name}"`)}
        cross join (values ${sql.join(
          batch.map((field) => sql`(${field.section}::text, ${field.key}::text, ${ownersOf(field)}::text)`),
          sql`, `
        )}) as wanted(section, key, owners)
        where ${where(others)}
          and ${values} -> wanted.section ->> wanted.key is not null
          and (wanted.owners is null or ${table.isOneOf(sql`string_to_array(wanted.owners, ',')`)})
        group by 1, 2, 3, 4`)
      for (const row of result.rows as { section: string; key: string; kind: string; answer: string; count: number }[]) {
        if (row.kind === "boolean" && row.answer === "true") counts.set(fieldFilterToken(row.section, row.key), row.count)
        else if (row.kind === "string") counts.set(fieldFilterToken(row.section, row.key, row.answer), row.count)
      }
    })
  )
  return countedFieldFilters(fields, (token) => counts.get(token) ?? 0, ticked)
}
