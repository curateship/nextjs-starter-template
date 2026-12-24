import { Link } from "@tanstack/react-router"
import { HouseIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDate } from "@/lib/format/format-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { ENQUIRY_KEEP_DAYS, type MyEnquiry } from "@/lib/real-estate/enquiry-fields"

/**
 * My enquiries (task real-estate/01, Part 33): the properties a signed-in
 * visitor asked about while signed in, and whether each is still up. It never
 * shows a stage: what a poster does with an enquiry is theirs to say.
 */
export function MyEnquiries({
  enquiries,
  propertiesOn,
}: {
  enquiries: MyEnquiry[]
  /** The Real estate page is there for this visitor, so an empty list can link to it. */
  propertiesOn: boolean
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{enquiries.length ? "My enquiries" : "No enquiries yet"}</CardTitle>
        <CardDescription>
          {enquiries.length
            ? `The properties you asked about while signed in. Each one goes ${ENQUIRY_KEEP_DAYS} days after its property comes off the site, when the enquiry is deleted.`
            : "Ask about a property while you are signed in, and it is listed here."}
        </CardDescription>
      </CardHeader>
      {!enquiries.length && propertiesOn ? (
        <CardContent>
          <Button asChild variant="outline" size="sm">
            <Link to="/real-estate" search={{}}>
              <HouseIcon />
              See properties
            </Link>
          </Button>
        </CardContent>
      ) : null}
      {enquiries.length ? (
        <CardContent>
          <ul className="-mx-4 divide-y border-t">
            {enquiries.map((enquiry) => (
              <li key={enquiry.id} className="grid gap-1 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to="/real-estate/$slug"
                    params={{ slug: enquiry.propertySlug }}
                    className={`min-w-0 rounded-sm text-sm wrap-anywhere font-medium underline-offset-4 hover:underline ${focusRing}`}
                  >
                    {enquiry.propertyTitle}
                  </Link>
                  <Badge variant={enquiry.up ? "secondary" : "outline"}>{enquiry.up ? "Still up" : enquiry.endedWords}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">Asked {formatDate(enquiry.askedAt)}.</p>
              </li>
            ))}
          </ul>
        </CardContent>
      ) : null}
    </Card>
  )
}
