import {
  duplicatePhoneKey,
  duplicateWebsiteKey,
  namesAreClose,
  type DuplicateMatchKind,
} from "@/lib/directory/submission-duplicates"

/**
 * Whether two people look like the same person (task people/01, Part 13): the
 * same phone, the same website, or a very close name, other names included.
 * The phone and website rules are the listings' own.
 */

export type SamePersonInput = { names: string[]; phone?: string; website?: string }

export type SamePersonKeys = { names: string[]; phone: string; website: string }

/** "José  O'Brien" and "jose obrien" are one key. Letters of every alphabet count, since a name is all there may be. */
function personNameKey(name: string): string {
  return name
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "")
}

export function samePersonKeys(person: SamePersonInput): SamePersonKeys {
  return {
    // One word alone says too little: every Anna would be the same Anna.
    names: person.names.filter((name) => name.trim().split(/\s+/).length > 1).map(personNameKey).filter(Boolean),
    phone: duplicatePhoneKey(person.phone ?? ""),
    website: duplicateWebsiteKey(person.website ?? ""),
  }
}

export function personMatchKinds(a: SamePersonKeys, b: SamePersonKeys): DuplicateMatchKind[] {
  const kinds: DuplicateMatchKind[] = []
  if (a.phone && a.phone === b.phone) kinds.push("phone")
  if (a.website && a.website === b.website) kinds.push("website")
  if (a.names.some((name) => b.names.some((other) => namesAreClose(name, other)))) kinds.push("name")
  return kinds
}
