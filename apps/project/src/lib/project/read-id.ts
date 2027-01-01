const ID = /^[\w-]{1,36}$/

/** A record id from the address, or undefined when it isn't one. */
export function readId(value: unknown) {
  return typeof value === "string" && ID.test(value) ? value : undefined
}
