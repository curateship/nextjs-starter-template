/**
 * Whether this is the database refusing a second row under one unique index.
 *
 * It walks the chain of causes, because the query builder wraps the driver's
 * error in its own "Failed query". The code and the index's name both have to
 * match: `23505` is any unique clash, and one on another index is a different
 * problem that must not be told as this one.
 */
export function isUniqueClash(error: unknown, index: string): boolean {
  for (let step: unknown = error, depth = 0; step && depth < 5; depth += 1) {
    if (typeof step !== "object") return false
    const detail = step as { code?: unknown; constraint?: unknown; constraint_name?: unknown; message?: unknown; cause?: unknown }
    const named = String(detail.constraint ?? detail.constraint_name ?? detail.message ?? "")
    if (detail.code === "23505" && named.includes(index)) return true
    step = detail.cause
  }
  return false
}
