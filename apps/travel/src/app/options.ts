import { MapPinnedIcon } from "lucide-react"

import { defineAdminAddition } from "@/lib/admin-dashboard/admin-additions"
import type { AppOptions } from "@/lib/app-options"

/**
 * What this app changes about the shell.
 *
 * Open `src/lib/app-options.ts` for the full list of what can go in here and
 * what each one does. Anything not offered there is a compile error, on
 * purpose: the shell always knows every way an app can deviate from it.
 *
 * This file belongs to the app, not the shell. **In custom-shell itself it
 * stays empty forever.** The moment the shell puts a value here, every app ever
 * copied from it conflicts on this file on every future merge — which is the
 * exact problem the file exists to avoid.
 *
 * The type is written as an annotation rather than `satisfies` so that an empty
 * object still reads as the full shape. Both catch a misspelled option.
 */
export const appOptions: AppOptions = {
  admin: {
    widgets: [
      // Google lookups today and this month, and who used the most (Travel features 4, part 4).
      defineAdminAddition({
        key: "google-use",
        label: "Google use",
        icon: MapPinnedIcon,
        load: () => import("@/components/travel/google-use-widget"),
      }),
    ],
  },
  settings: {
    // Travel has no Settings pages of its own any more (Tyler, 1 Jan 2027: "move this to trips 3 dot dropdown").
    // These are the two it had, and where each went, so an old link still lands.
    moved: {
      "activity-types": { to: "/trips", search: { setting: "activity-types" } },
      "google-use": { to: "/admin/dashboard" },
    },
  },
}
