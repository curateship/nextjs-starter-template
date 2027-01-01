import { FormDropdown, FormSection } from "@/components/shared/clicked-dropdown"
import { Button } from "@/components/ui/button"
import type { ReplaceOutcome } from "@/lib/api/browser/proxies"

/**
 * What Replace it, or Replace every Bad proxy, did: each profile moved and
 * the proxy it moved to, and each gap where no Good spare was left (parts 40
 * and 41 of `workspace/tasks/Features/10-proxy-quality.md`).
 */
export function ProxyReplaceReport({ outcomes, onClose }: { outcomes: ReplaceOutcome[] | null; onClose: () => void }) {
  const moved = (outcomes ?? []).reduce((total, outcome) => total + outcome.moved.length, 0)
  // With nothing to report there is one thing to say, and it says only that (Polish/13 Part 17).
  const none = (outcomes ?? []).length === 0
  return (
    <FormDropdown
      open={outcomes !== null}
      title={none ? "No Bad proxy carries a profile" : moved ? `${moved} ${moved === 1 ? "profile" : "profiles"} moved` : "Nothing moved"}
      onClose={onClose}
      footer={
        <Button type="button" size="sm" onClick={onClose}>
          Done
        </Button>
      }
    >
      <p className="text-sm text-muted-foreground">
        {none
          ? "Nothing needed moving."
          : moved
            ? "An open browser picks up its new proxy the next time it starts."
            : "No profile had a Good spare proxy to move to. Each one below says what to add."}
      </p>
      {(outcomes ?? []).map((outcome) => (
        <FormSection key={outcome.proxy} title={outcome.proxy}>
          <div className="grid gap-1 text-sm">
            {outcome.moved.map((move) => (
              <p key={move.profile}>
                {move.profile} now goes out through {move.to}.
              </p>
            ))}
            {outcome.gap ? <p className="text-muted-foreground">{outcome.gap}</p> : null}
          </div>
        </FormSection>
      ))}
    </FormDropdown>
  )
}
