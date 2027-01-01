import type { LinkProps } from "@tanstack/react-router"
import type { LucideIcon } from "lucide-react"

import type { QuestionWords } from "@/components/shared/three-panel/record-actions"
import type { ListingTypeColor } from "@/lib/directory/listing-types"

/** One of a site's own names, each with a colour. A place type and a role have more to them. */
export type SiteType = {
  id: string
  name: string
  color: ListingTypeColor
  /** The name for many, which names its own page. */
  pluralName?: string
  /** Its page's address. */
  slug?: string
  icon?: string
  intro?: string
  cardStyle?: string
}

/** What a new one is made with: a name, a colour and whatever else its list has. */
export type NewSiteType<Row extends SiteType> = Partial<Row> & Pick<Row, "name" | "color">

type Choice<Value> = { value: NonNullable<Value>; label: string }

/**
 * What makes one of these lists itself: listing types, job types, post types,
 * property types, place types and People's roles. The list, the record and the
 * New dropdown are the same for all six, and each line below is drawn only
 * where a list has it.
 */
export type SiteTypes<Row extends SiteType> = {
  /** What its columns and its record's buttons are saved under. Never renamed. */
  key: string
  /** Over the list: "Job types". */
  title: string
  /** "type" and "types", as they read in a sentence. */
  noun: { one: string; many: string }
  nameMax: number
  /** An example name in the New dropdown. */
  example: string
  many?: { example: string; tip: string }
  icons?: { options: Choice<Row["icon"]>[]; draw: (icon: Row["icon"]) => React.ReactNode }
  cards?: Choice<Row["cardStyle"]>[]
  intro?: { max: number }
  /** What has one: a type's listings, a role's people. */
  counted: { one: string; many: string; label: string; icon: LucideIcon; of: (row: Row) => number; link: (row: Row) => Pick<LinkProps, "to" | "search"> }
  /** One with a page of its own, such as a post type. */
  page?: {
    /** "/posts/kind/". */
    under: string
    isUp: (row: Row) => boolean
    /** Said when it isn't up, such as "It has a page once a post of this type is published." */
    why: string
  }
  /** What deleting these takes with it, where the counts in the list don't say it all. */
  goes?: (rows: Row[]) => QuestionWords
  api: {
    load: () => Promise<Row[]>
    create: (input: NewSiteType<Row>) => Promise<{ id: string }>
    /** Answers with the address now in use, where it has one. */
    save: (id: string, patch: Partial<Row>) => Promise<{ slug: string } | void>
    order: (ids: string[]) => Promise<unknown>
    remove: (ids: string[]) => Promise<{ done: string[]; kept: string[] }>
    message: (error: unknown) => string
  }
}

/** What an admin writes on one, without its address, which saves by itself. */
export function writtenOn<Row extends SiteType>({ name, color, pluralName, icon, intro, cardStyle }: Row): NewSiteType<Row> {
  return { name, color, pluralName, icon, intro, cardStyle } as NewSiteType<Row>
}
