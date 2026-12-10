import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { ReplaceOutcome } from "@/lib/api/browser/proxies"

/**
 * What Replace it, or Replace every Bad proxy, did: each profile moved and
 * the proxy it moved to, and each gap where no Good spare was left (parts 40
 * and 41 of `workspace/tasks/Features/10-proxy-quality.md`).
 */
export function ProxyReplaceReport({ outcomes, onClose }: { outcomes: ReplaceOutcome[] | null; onClose: () => void }) {
  const moved = (outcomes ?? []).reduce((total, outcome) => total + outcome.moved.length, 0)
  return (
    <Dialog open={outcomes !== null} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent variant="admin">
        <DialogHeader>
          <DialogTitle>{moved ? `${moved} ${moved === 1 ? "profile" : "profiles"} moved` : "Nothing moved"}</DialogTitle>
          <DialogDescription>
            {moved
              ? "An open browser picks up its new proxy the next time it starts."
              : "No profile had a Good spare proxy to move to. Each one below says what to add."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-4">
            {(outcomes ?? []).length ? null : <p className="text-sm text-muted-foreground">No Bad proxy carries a profile.</p>}
            {(outcomes ?? []).map((outcome) => (
              <Card size="sm" key={outcome.proxy}>
                <CardHeader>
                  <CardTitle>{outcome.proxy}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-1 text-sm">
                  {outcome.moved.map((move) => (
                    <p key={move.profile}>
                      {move.profile} now goes out through {move.to}.
                    </p>
                  ))}
                  {outcome.gap ? <p className="text-muted-foreground">{outcome.gap}</p> : null}
                </CardContent>
              </Card>
            ))}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
