import { Link } from "@tanstack/react-router"

import { Card, CardContent } from "@/components/ui/card"
import type { RolesRowData } from "@/lib/directory/front-page-row-data"
import { LISTING_TYPE_COLOR_CHIPS } from "@/lib/directory/listing-types"
import { photoFocusStyle } from "@/lib/directory-people/person-photo"
import { plural } from "@/lib/format/plural"
import { publicCardHover } from "@/lib/layout/card-hover"
import { focusRing } from "@/lib/layout/focus-ring"
import { publicGridColumnsClassName } from "@/lib/layout/grid-columns"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { cn } from "@/lib/utils"

/** A card per role, drawn as the category cards beside it are (task people/01, Part 48). */
export function RoleCards({ roles, columns }: { roles: RolesRowData["roles"]; columns?: number }) {
  return (
    <ul
      className={cn("grid w-full", publicGridColumnsClassName(columns, "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"))}
      style={{ gap: pageGutter }}
    >
      {roles.map((role) => (
        <li key={role.id} className="flex">
          <Card className={`group/card relative w-full pt-0 ${publicCardHover}`}>
            {role.photo ? (
              <div className="overflow-hidden">
                <img
                  src={role.photo}
                  srcSet={mediaImageSrcSet(role.photo)}
                  sizes="(min-width: 1280px) 288px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  alt=""
                  loading="lazy"
                  className="aspect-[3/2] w-full bg-muted object-cover transition-opacity duration-200 group-hover/card:opacity-75"
                  style={photoFocusStyle(role.photoFocus)}
                />
              </div>
            ) : (
              <div
                aria-hidden
                className={cn(
                  "flex aspect-[3/2] items-center justify-center text-5xl font-medium select-none",
                  LISTING_TYPE_COLOR_CHIPS[role.color]
                )}
              >
                {role.pluralName.charAt(0)}
              </div>
            )}
            <CardContent className="grid gap-1">
              <h3 className="text-base leading-snug font-medium wrap-break-word">
                <Link to="/people/role/$slug" params={{ slug: role.slug }} className={`rounded-sm after:absolute after:inset-0 ${focusRing}`}>
                  {role.pluralName}
                </Link>
              </h3>
              <p className="text-xs text-muted-foreground">
                {role.people.toLocaleString()} {plural(role.people, "person", "people")}
              </p>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  )
}
