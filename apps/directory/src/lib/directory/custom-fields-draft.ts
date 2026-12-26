import type { CustomField, CustomFieldOption, CustomSimpleField } from "@/lib/directory/custom-fields"

/**
 * A section's fields while they are being edited, in a record that saves
 * itself (task polish/38, Part 21).
 *
 * The server files every field and choice under a stored name, which is what
 * a listing's answers are kept by. The panel takes those names and nothing
 * else from a save, matched by id. It used to take the server's whole list,
 * which threw away a choice still being typed.
 */

/** The stored names given so far, by the id of the field, or of the field and what is inside it. */
export type StoredNames = ReadonlyMap<string, string>

const inside = (field: { id: string }, part: { id: string }) => `${field.id}/${part.id}`

export function storedNames(fields: CustomField[], known: StoredNames = new Map()): StoredNames {
  const names = new Map(known)
  for (const field of fields) {
    if (field.key) names.set(field.id, field.key)
    if (field.type === "repeater") {
      for (const row of field.fields) if (row.key) names.set(inside(field, row), row.key)
    } else {
      for (const option of field.options) if (option.value) names.set(inside(field, option), option.value)
    }
  }
  return names
}

/** The same list with its stored names filled in. The very same list when there is nothing to fill in. */
export function withStoredNames(fields: CustomField[], names: StoredNames): CustomField[] {
  let changed = false
  const next = fields.map((field) => {
    let now = field
    const key = names.get(field.id)
    if (key && key !== field.key) now = { ...now, key }
    if (now.type === "repeater") {
      const rows = now.fields.map((row) => {
        const rowKey = names.get(inside(field, row))
        return rowKey && rowKey !== row.key ? { ...row, key: rowKey } : row
      })
      if (rows.some((row, index) => row !== (now as typeof field & { fields: CustomSimpleField[] }).fields[index])) now = { ...now, fields: rows }
    } else {
      const was = now.options
      const options = was.map((option) => {
        const value = names.get(inside(field, option))
        return value && value !== option.value ? { ...option, value } : option
      })
      if (options.some((option, index) => option !== was[index])) now = { ...now, options }
    }
    if (now !== field) changed = true
    return now
  })
  return changed ? next : fields
}

const blank = (words: string) => words.trim() === ""

/**
 * What the section saves. A new choice or row field nobody has named yet
 * stays on screen and out of the save. The stored names are left out too,
 * because taking them from the server is not an edit; `withStoredNames` puts
 * them back as the save goes.
 */
export function fieldsToSave(fields: CustomField[]): CustomField[] {
  return fields.map((field) =>
    field.type === "repeater"
      ? { ...field, key: "", fields: field.fields.filter((row) => row.key || !blank(row.label)).map((row) => ({ ...row, key: "" })) }
      : {
          ...field,
          key: "",
          options: field.options.filter((option) => option.value || !blank(option.label)).map((option) => ({ ...option, value: "" })),
        }
  )
}

/** What is wrong with each of a field's choices, by the choice's id. */
export function choiceProblems(options: CustomFieldOption[]): Map<string, string> {
  const problems = new Map<string, string>()
  const said = new Set<string>()
  for (const option of options) {
    const words = option.label.trim().toLowerCase()
    if (!words) {
      if (option.value) problems.set(option.id, "Give this choice a name.")
    } else if (said.has(words)) {
      problems.set(option.id, "Another choice already says this.")
    } else {
      said.add(words)
    }
  }
  return problems
}

/** The first thing that stops a section's fields from saving, in the footer's words, or null. */
export function fieldsProblem(fields: CustomField[]): string | null {
  if (fields.some((field) => blank(field.label))) return "Name every field to save"
  for (const field of fields) {
    if (field.type === "repeater") {
      if (field.fields.some((row) => row.key && blank(row.label))) return "Name every row field to save"
    } else if (field.type === "select") {
      const [first] = choiceProblems(field.options).keys()
      if (!first) continue
      return blank(field.options.find((option) => option.id === first)!.label)
        ? "Give every choice a name to save"
        : "Reword the choice that is there twice to save"
    }
  }
  return null
}
