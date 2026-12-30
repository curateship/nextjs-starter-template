/** "Upcoming events" on a person's page (task people/01, Part 43). */
export type PersonEvents = {
  /** The next few, soonest first. */
  upcoming: { id: string; slug: string; title: string; day: string; time: string }[]
  /** How many more are to come after those. */
  more: number
  past: number
}
