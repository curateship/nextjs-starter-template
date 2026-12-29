import { Link, type NotFoundRouteProps } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BareAuthPage } from "@/components/shell/auth-shell"
import { PublicNotFound } from "@/components/shell/not-found-page"
import { missingWords } from "@/lib/directory/missing-record"

/**
 * What an address with no event, job, deal, property or listing behind it
 * shows: what is missing, and the list to look in. The answer is still a 404.
 *
 * The app's own page-not-found shows instead when the list itself is switched
 * off, so a hidden page looks the same as one that never existed. It has the
 * same bare card in the middle, with no menu and no footer.
 */
export function MissingRecord({ data }: NotFoundRouteProps) {
  const words = missingWords(data)
  if (!words) return <PublicNotFound />
  return (
    <BareAuthPage>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle as="h1">{words.title}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p className="text-sm text-muted-foreground">It may have been taken down, or the address may be wrong.</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to={words.list}>{words.link}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/">Go to the front page</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </BareAuthPage>
  )
}
