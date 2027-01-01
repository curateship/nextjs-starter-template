import { createFileRoute, redirect } from "@tanstack/react-router"

import { readProgramsSearch } from "@/lib/fitness/programs-search"

/**
 * Exercises had a dashboard of its own until 1 Jan 2027. It is a list on the
 * Programs dashboard now, and an old link or bookmark lands on it there, on
 * the same routine type and the same exercise.
 */
export const Route = createFileRoute("/_authenticated/exercises")({
  validateSearch: readProgramsSearch,
  beforeLoad: ({ search: { type, open } }) => {
    throw redirect({ to: "/programs", search: { section: "exercises", type, open }, replace: true })
  },
})
