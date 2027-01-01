import { z } from "zod"

import { CUSTOM_FIELD_KEY_MAX } from "@/lib/directory/custom-fields"

/**
 * What a count opens (Tyler's polish pick, 1 Jan 2027: "Counts open their
 * list"). A count such as a festival's Events adds up every tab, so its list
 * opens on a tab of its own, All, which shows exactly that many. All is in the
 * header only while it is the one showing.
 */
export const ALL_TAB = "all"
export type OrAll<Tab extends string> = Tab | typeof ALL_TAB

/** The tab as the server takes it, where none is every one. */
export const oneTab = <Tab extends string>(tab: Tab) => (tab === ALL_TAB ? undefined : (tab as Exclude<Tab, typeof ALL_TAB>))

const SECTION_SLUG = new RegExp(`^[a-z0-9_]{1,${CUSTOM_FIELD_KEY_MAX + 4}}$`)

/** `filled=` in an address: only the records with something filled in under this section of custom fields. */
export const readFilled = (value: unknown) => (typeof value === "string" && SECTION_SLUG.test(value) ? value : undefined)
/** The same as a door takes it. */
export const filledInput = z.string().regex(SECTION_SLUG).optional()
